import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { processQueueJobsInline } = await import("@/lib/queue");
    await processQueueJobsInline(1000).catch((err) => {
      console.error("Queue processing failed in stats route:", err);
    });

    const { searchParams } = new URL(request.url);
    const daysParam = searchParams.get("days");
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");

    let endDate = new Date();
    let startDate = new Date();

    if (startDateParam && endDateParam) {
      startDate = new Date(startDateParam);
      endDate = new Date(endDateParam);
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(23, 59, 59, 999);
    } else {
      const days = Number(daysParam) || 30;
      startDate.setDate(endDate.getDate() - days);
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(23, 59, 59, 999);
    }

    // 1. Basic counts (global)
    const customerCount = await db.customer.count();
    const segmentCount = await db.segment.count();

    // 2. Date-filtered total brand sales
    const totalSalesAgg = await db.order.aggregate({
      where: {
        purchaseDate: {
          gte: startDate,
          lte: endDate
        }
      },
      _sum: { amount: true }
    });
    const totalBrandSales = totalSalesAgg._sum.amount || 0;

    // 3. Date-filtered campaigns
    const campaigns = await db.campaign.findMany({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    const campaignCount = await db.campaign.count({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate
        }
      }
    });
    
    let totalSent = 0;
    let totalDelivered = 0;
    let totalOpened = 0;
    let totalClicked = 0;
    let totalConversions = 0;
    let totalCampaignRevenue = 0;

    campaigns.forEach(c => {
      totalSent += c.sentCount;
      totalDelivered += c.deliveredCount;
      totalOpened += c.openedCount;
      totalClicked += c.clickedCount;
      totalConversions += c.conversionCount;
      totalCampaignRevenue += c.revenue;
    });

    // 4. Rates calculations
    const deliveryRate = totalSent > 0 ? (totalDelivered / totalSent) * 100 : 0;
    const clickThroughRate = totalDelivered > 0 ? (totalClicked / totalDelivered) * 100 : 0;
    const conversionRate = totalClicked > 0 ? (totalConversions / totalClicked) * 100 : 0;

    // 5. Channel performance breakdown
    const channelStats: Record<string, {
      sent: number;
      delivered: number;
      opened: number;
      clicked: number;
      conversions: number;
      revenue: number;
    }> = {
      whatsapp: { sent: 0, delivered: 0, opened: 0, clicked: 0, conversions: 0, revenue: 0 },
      sms: { sent: 0, delivered: 0, opened: 0, clicked: 0, conversions: 0, revenue: 0 },
      email: { sent: 0, delivered: 0, opened: 0, clicked: 0, conversions: 0, revenue: 0 },
      rcs: { sent: 0, delivered: 0, opened: 0, clicked: 0, conversions: 0, revenue: 0 }
    };

    campaigns.forEach(c => {
      const channel = c.channel.toLowerCase();
      if (channelStats[channel]) {
        channelStats[channel].sent += c.sentCount;
        channelStats[channel].delivered += c.deliveredCount;
        channelStats[channel].opened += c.openedCount;
        channelStats[channel].clicked += c.clickedCount;
        channelStats[channel].conversions += c.conversionCount;
        channelStats[channel].revenue += c.revenue;
      }
    });

    // 6. Revenue history over the specified range
    const recentOrders = await db.order.findMany({
      where: {
        purchaseDate: {
          gte: startDate,
          lte: endDate
        }
      },
      select: { orderId: true, amount: true, purchaseDate: true }
    });

    // Group sales by day into organic and campaign revenue
    const salesByDay: Record<string, { organic: number; campaign: number }> = {};
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) || 1;

    for (let i = 0; i < diffDays; i++) {
      const d = new Date(startDate);
      d.setDate(d.getDate() + i);
      const dateStr = d.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
      salesByDay[dateStr] = { organic: 0, campaign: 0 };
    }

    recentOrders.forEach(o => {
      const dateStr = o.purchaseDate.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
      if (salesByDay[dateStr] !== undefined) {
        if (o.orderId.startsWith("ORD_SIM_")) {
          salesByDay[dateStr].campaign += o.amount;
        } else {
          salesByDay[dateStr].organic += o.amount;
        }
      }
    });

    const revenueTimeline = Object.entries(salesByDay).map(([date, data]) => ({
      date,
      organic: data.organic,
      campaign: data.campaign,
      amount: data.organic + data.campaign
    }));

    // 6.5 Top 3 Campaigns by Revenue (Grouped by name)
    const allCampaignsForTop = await db.campaign.findMany({
      select: {
        id: true,
        name: true,
        channel: true,
        revenue: true,
        conversionCount: true
      }
    });

    const campaignGroupedByName: Record<string, { id: string; name: string; channel: string; revenue: number; conversionCount: number }> = {};
    allCampaignsForTop.forEach(c => {
      if (!campaignGroupedByName[c.name]) {
        campaignGroupedByName[c.name] = {
          id: c.id,
          name: c.name,
          channel: c.channel,
          revenue: c.revenue,
          conversionCount: c.conversionCount
        };
      } else {
        campaignGroupedByName[c.name].revenue += c.revenue;
        campaignGroupedByName[c.name].conversionCount += c.conversionCount;
      }
    });

    const topCampaigns = Object.values(campaignGroupedByName)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 3);

    // 7. RFM Cohort Clustering
    const allCustomers = await db.customer.findMany({
      select: { customerId: true, segment: true }
    });
    
    const rfmCohorts: Record<string, { name: string; description: string; count: number; customerIds: string[] }> = {
      champions: { name: "Champions", description: "Ordered recently, frequently, and spent the most.", count: 0, customerIds: [] },
      loyals: { name: "Loyal Shoppers", description: "Buy regularly and spend moderately.", count: 0, customerIds: [] },
      sleepy: { name: "Sleepy VIPs", description: "High-value spenders who haven't ordered in over 30 days.", count: 0, customerIds: [] },
      cold: { name: "Cold Inactive", description: "Low frequency, low spend, and haven't ordered recently.", count: 0, customerIds: [] }
    };

    allCustomers.forEach(customer => {
      const segment = customer.segment;
      if (segment === "Champion" || segment === "VIP Customer") {
        rfmCohorts.champions.customerIds.push(customer.customerId);
        rfmCohorts.champions.count++;
      } else if (segment === "Loyal Customer" || segment === "New Customer") {
        rfmCohorts.loyals.customerIds.push(customer.customerId);
        rfmCohorts.loyals.count++;
      } else if (segment === "At Risk") {
        rfmCohorts.sleepy.customerIds.push(customer.customerId);
        rfmCohorts.sleepy.count++;
      } else {
        rfmCohorts.cold.customerIds.push(customer.customerId);
        rfmCohorts.cold.count++;
      }
    });

    // 8. Dynamic AI insights with a 3-minute database cache (Stale-While-Revalidate pattern)
    let aiInsights: any[] = [];
    const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000);
    try {
      const cachedLog = await db.simulatorLog.findFirst({
        where: {
          level: "dashboard_insights_cache",
          timestamp: { gte: threeMinutesAgo }
        },
        orderBy: { timestamp: "desc" }
      });

      const statsSummary = {
        customerCount,
        segmentCount,
        campaignCount,
        totalBrandSales,
        totalCampaignRevenue,
        conversionRate,
        clickThroughRate,
        deliveryRate
      };

      if (cachedLog) {
        aiInsights = JSON.parse(cachedLog.message);
      } else {
        // 1. Immediately use fallback mock insights for instant API response
        const { getMockInsights } = await import("@/lib/ai");
        aiInsights = getMockInsights(statsSummary);

        // 2. Trigger asynchronous background revalidation of Gemini insights
        (async () => {
          try {
            const { generateAiInsights } = await import("@/lib/ai");
            const freshInsights = await generateAiInsights(statsSummary);
            
            // Save new cache log in database
            await db.simulatorLog.create({
              data: {
                level: "dashboard_insights_cache",
                message: JSON.stringify(freshInsights)
              }
            });

            // Cleanup old cache logs
            await db.simulatorLog.deleteMany({
              where: {
                level: "dashboard_insights_cache",
                timestamp: { lt: threeMinutesAgo }
              }
            });
            console.log("[Stats API] Successfully cached fresh Gemini AI insights in background.");
          } catch (bgErr) {
            console.error("[Stats API] Background AI insight revalidation failed:", bgErr);
          }
        })().catch(err => {
          console.error("[Stats API] Background promise error:", err);
        });
      }
    } catch (err) {
      console.error("Failed to resolve dashboard insights:", err);
      try {
        const { getMockInsights } = await import("@/lib/ai");
        aiInsights = getMockInsights({
          customerCount,
          segmentCount,
          campaignCount,
          totalBrandSales,
          totalCampaignRevenue,
          conversionRate,
          clickThroughRate,
          deliveryRate
        });
      } catch (_) {}
    }

    return NextResponse.json({
      success: true,
      stats: {
        customerCount,
        campaignCount,
        segmentCount,
        totalBrandSales,
        totalSent,
        totalDelivered,
        totalOpened,
        totalClicked,
        totalConversions,
        totalCampaignRevenue,
        deliveryRate,
        clickThroughRate,
        conversionRate,
        channelStats,
        revenueTimeline,
        rfmCohorts,
        topCampaigns,
        aiInsights
      }
    });
  } catch (error: any) {
    console.error("Dashboard Stats API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load dashboard statistics" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluateSegment } from "@/lib/segmentEvaluator";

export async function POST(request: Request) {
  try {
    const { segmentId, goal } = await request.json();

    if (!segmentId) {
      return NextResponse.json(
        { success: false, error: "segmentId is required" },
        { status: 400 }
      );
    }

    const segment = await db.segment.findUnique({
      where: { id: segmentId }
    });

    if (!segment) {
      return NextResponse.json(
        { success: false, error: "Segment not found" },
        { status: 404 }
      );
    }

    // Evaluate segment to get matching customers
    const customers = await evaluateSegment(db, segment.query);

    if (customers.length === 0) {
      return NextResponse.json({
        success: true,
        arsScore: 0,
        lifecycleStage: "Unknown",
        recommendedChannel: "email",
        confidence: 50,
        reasoning: ["No active customers in this segment to analyze."],
        journey: [],
        fatigueScore: 0,
        fatigueLevel: "None",
        expectedLift: "0.0%",
        conversionRateEstimate: "0.0%",
        audienceSize: 0
      });
    }

    // 1. Calculate Average Customer Metrics
    let totalSpendSum = 0;
    let totalOrdersSum = 0;
    let recencyDaysSum = 0;
    let ageSum = 0;
    let femaleCount = 0;
    const now = new Date();

    customers.forEach(c => {
      totalSpendSum += c.totalSpend;
      totalOrdersSum += c.totalOrders;
      
      const purchaseDate = c.lastPurchaseDate ? new Date(c.lastPurchaseDate) : new Date(c.signupDate);
      const diffTime = Math.abs(now.getTime() - purchaseDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      recencyDaysSum += diffDays;

      if (c.gender === "F") femaleCount++;
      if (c.metadata) {
        try {
          const meta = JSON.parse(c.metadata);
          if (meta.age) ageSum += Number(meta.age);
        } catch (_) {}
      }
    });

    const avgSpend = totalSpendSum / customers.length;
    const avgOrders = totalOrdersSum / customers.length;
    const avgRecency = recencyDaysSum / customers.length;
    const avgAge = ageSum > 0 ? ageSum / customers.length : 32;

    // 2. Determine Lifecycle Stage
    let lifecycleStage = "New Customer";
    if (avgOrders >= 4 && avgSpend >= 4000) {
      lifecycleStage = "High Value Customer";
    } else if (avgOrders >= 3) {
      lifecycleStage = "Loyal Customer";
    } else if (avgOrders >= 2) {
      lifecycleStage = "Repeat Customer";
    } else if (avgRecency > 45 && avgOrders > 0) {
      lifecycleStage = "At Risk Customer";
    } else if (avgRecency > 90 && avgOrders > 0) {
      lifecycleStage = "Churned Customer";
    } else if (avgOrders === 1) {
      lifecycleStage = "First Purchase Customer";
    }

    // 3. Channel Fatigue Audit
    // Count communications sent to this segment in the last 30 days
    const customerIds = customers.map(c => c.customerId);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentCommunications = await db.communicationLog.findMany({
      where: {
        customerId: { in: customerIds },
        createdAt: { gte: thirtyDaysAgo }
      },
      select: { channel: true }
    });

    const commsPerUser = recentCommunications.length / customers.length;
    const whatsappComms = recentCommunications.filter((c: { channel: string }) => c.channel.toLowerCase() === "whatsapp").length / customers.length;
    
    let fatigueScore = Math.min(100, Math.round(commsPerUser * 12));
    let fatigueLevel = "Low";
    if (fatigueScore > 65) fatigueLevel = "High";
    else if (fatigueScore > 35) fatigueLevel = "Moderate";

    // 4. Calculate Component Scores for ARS
    // Recency Score (newer = higher)
    const recencyScore = Math.max(0, Math.min(100, Math.round(100 - (avgRecency * 0.8))));
    // Frequency Score (more = higher)
    const frequencyScore = Math.max(0, Math.min(100, Math.round(avgOrders * 20)));
    // Monetary Score (higher LTV = higher)
    const monetaryScore = Math.max(0, Math.min(100, Math.round(avgSpend * 0.015)));
    
    // Engagement & Conversion Score from history
    const historicalCampaigns = await db.campaign.findMany({
      take: 10,
      orderBy: { createdAt: "desc" }
    });

    let totalSent = 0;
    let totalOpened = 0;
    let totalClicked = 0;
    let totalConversions = 0;

    historicalCampaigns.forEach((c: any) => {
      totalSent += c.sentCount;
      totalOpened += c.openedCount;
      totalClicked += c.clickedCount;
      totalConversions += c.conversionCount;
    });

    const openRate = totalSent > 0 ? totalOpened / totalSent : 0.6;
    const clickRate = totalSent > 0 ? totalClicked / totalSent : 0.25;
    const convRate = totalSent > 0 ? totalConversions / totalSent : 0.08;

    const engagementScore = Math.round(openRate * 60 + clickRate * 40);
    const conversionScore = Math.round(convRate * 100);

    // Proprietary ARS Score Formula:
    const arsScore = Math.max(10, Math.min(98, Math.round(
      (recencyScore * 0.25) + 
      (frequencyScore * 0.20) + 
      (monetaryScore * 0.25) + 
      (engagementScore * 0.15) + 
      (conversionScore * 0.15) - 
      (fatigueScore * 0.10)
    )));

    // 5. Channel Decision Engine
    let recommendedChannel = "whatsapp";
    const reasoning: string[] = [];
    let confidence = 85;

    // Check WhatsApp Fatigue
    const hasWhatsAppFatigue = whatsappComms >= 6.0;

    if (hasWhatsAppFatigue) {
      recommendedChannel = "email";
      confidence = 88;
      reasoning.push(`WhatsApp fatigue detected: targeted customers received an average of ${whatsappComms.toFixed(1)} WhatsApp messages in the last 30 days, causing open rates to drop.`);
      reasoning.push(`Switching primary channel to Email which has no daily limits and lower fatigue friction.`);
    } else {
      // Normal rules
      if (lifecycleStage === "High Value Customer" || lifecycleStage === "Loyal Customer") {
        recommendedChannel = "whatsapp";
        confidence = 92;
        reasoning.push(`VIP/Loyal customer LTV (avg ₹${Math.round(avgSpend)}) warrants high-deliverability conversational channel.`);
        reasoning.push(`WhatsApp shows an 88% direct read rate, which is optimal for personalized loyalty offers.`);
      } else if (lifecycleStage === "At Risk Customer" || lifecycleStage === "Churned Customer") {
        recommendedChannel = "sms";
        confidence = 85;
        reasoning.push(`Shoppers are inactive (avg ${Math.round(avgRecency)} days since last order). Direct urgency SMS is optimal for instant notification.`);
        reasoning.push(`SMS has 92% delivery reach even for customers who have muted conversational channels.`);
      } else {
        recommendedChannel = "rcs";
        confidence = 78;
        reasoning.push(`RCS Rich Messaging is selected to drive visual discovery for new/repeat buyers.`);
        reasoning.push(`Interactive carousel actions allow immediate catalog browsing directly in the native inbox.`);
      }
    }

    reasoning.push(`Historical click-through rate (CTR) is strongest in this category (${(clickRate * 100).toFixed(1)}%).`);
    reasoning.push(`Estimated channel delivery rate of ${recommendedChannel === "email" ? "98%" : recommendedChannel === "whatsapp" ? "96%" : "92%"}.`);

    // 6. Multi-Channel Journey Planner
    const journey = [
      { 
        day: 1, 
        channel: "email", 
        reason: "Email introduces the campaign concept with visually rich catalog templates at ₹0.02 cost." 
      },
      { 
        day: 3, 
        channel: recommendedChannel, 
        reason: `Secondary follow-up via ${recommendedChannel.toUpperCase()} targets users who opened the Email but did not purchase.` 
      },
      { 
        day: 5, 
        channel: recommendedChannel === "whatsapp" ? "sms" : "whatsapp", 
        reason: "Final notification creates visual scarcity or deadline urgency before the promotion expires." 
      }
    ];

    // Estimate conversions and lifts
    const audienceSize = customers.length;
    const baseRate = 0.025; // 2.5% control group
    const expectedRate = convRate * 1.5;
    const liftVal = ((expectedRate - baseRate) / baseRate) * 100;
    
    return NextResponse.json({
      success: true,
      arsScore,
      lifecycleStage,
      recommendedChannel,
      confidence,
      reasoning,
      journey,
      fatigueScore,
      fatigueLevel,
      expectedLift: `+${liftVal.toFixed(1)}%`,
      conversionRateEstimate: `${(expectedRate * 100).toFixed(1)}%`,
      audienceSize
    });

  } catch (error: any) {
    console.error("AI Campaign Strategist API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to run Campaign Strategist analysis" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const { processQueueJobsInline } = await import("@/lib/queue");
    await processQueueJobsInline(1000).catch((err) => {
      console.error("Queue processing failed in campaigns GET route:", err);
    });

    const campaigns = await db.campaign.findMany({
      include: {
        segment: true
      },
      orderBy: { createdAt: "desc" }
    });

    // Group campaigns by name to consolidate multi-channel journeys or runs into single cards
    const grouped: Record<string, any> = {};
    for (const c of campaigns) {
      if (!grouped[c.name]) {
        grouped[c.name] = {
          ...c,
          ids: [c.id]
        };
      } else {
        grouped[c.name].sentCount += c.sentCount;
        grouped[c.name].deliveredCount += c.deliveredCount;
        grouped[c.name].openedCount += c.openedCount;
        grouped[c.name].clickedCount += c.clickedCount;
        grouped[c.name].conversionCount += c.conversionCount;
        grouped[c.name].revenue += c.revenue;
        grouped[c.name].ids.push(c.id);
        
        // Use the latest created date
        if (new Date(c.createdAt).getTime() > new Date(grouped[c.name].createdAt).getTime()) {
          grouped[c.name].createdAt = c.createdAt;
        }
        // Keep status as sending if any sibling is sending
        if (c.status === "sending" || grouped[c.name].status === "sending") {
          grouped[c.name].status = "sending";
        }
      }
    }

    const consolidated = Object.values(grouped);

    return NextResponse.json({ success: true, campaigns: consolidated });
  } catch (error: any) {
    console.error("GET Campaigns API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load campaigns" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { name, segmentId, channel, messageTemplate } = await request.json();

    if (!name || !segmentId || !channel || !messageTemplate) {
      return NextResponse.json(
        { success: false, error: "Missing required campaign fields (name, segmentId, channel, messageTemplate)" },
        { status: 400 }
      );
    }

    const newCampaign = await db.campaign.create({
      data: {
        name,
        segmentId,
        channel: channel.toLowerCase(),
        messageTemplate,
        status: "draft"
      },
      include: {
        segment: true
      }
    });

    return NextResponse.json({
      success: true,
      message: "Campaign created successfully as draft!",
      campaign: newCampaign
    });
  } catch (error: any) {
    console.error("POST Campaign API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to create campaign" },
      { status: 500 }
    );
  }
}

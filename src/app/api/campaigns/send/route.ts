import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { addJob } from "@/lib/queue";

export async function POST(request: Request) {
  try {
    const { campaignId } = await request.json();

    if (!campaignId) {
      return NextResponse.json({ success: false, error: "campaignId is required" }, { status: 400 });
    }

    // 1. Fetch Campaign
    const campaign = await db.campaign.findUnique({
      where: { id: campaignId }
    });

    if (!campaign) {
      return NextResponse.json({ success: false, error: "Campaign not found" }, { status: 404 });
    }

    if (campaign.status === "sending" || campaign.status === "completed") {
      return NextResponse.json({ success: false, error: `Campaign is already in "${campaign.status}" state.` }, { status: 400 });
    }

    // 2. Update status immediately to "sending" so UI displays sending state
    await db.campaign.update({
      where: { id: campaignId },
      data: {
        status: "sending",
        sentCount: 0,
        deliveredCount: 0,
        openedCount: 0,
        clickedCount: 0,
        conversionCount: 0,
        revenue: 0.0
      }
    });

    // 3. Resolve host URL for the Channel Simulator Gateway
    const host = request.headers.get("host") || "localhost:3000";
    const protocol = request.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
    const hostUrl = `${protocol}://${host}`;

    // 4. Enqueue campaign send job
    await addJob("campaign-send", { campaignId, hostUrl }, 0, false);

    await db.simulatorLog.create({
      data: {
        level: "info",
        message: `CRM API: Enqueued send job for campaign "${campaign.name}" to background queue worker.`
      }
    });

    return NextResponse.json({
      success: true,
      message: `Campaign send task successfully enqueued.`
    });
  } catch (error: any) {
    console.error("Campaign Send API Route Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Unknown error occurred" },
      { status: 500 }
    );
  }
}

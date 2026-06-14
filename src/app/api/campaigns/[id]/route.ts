import { NextResponse } from "next/server";
import { db } from "@/lib/db";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { processQueueJobsInline } = await import("@/lib/queue");
    await processQueueJobsInline(1000).catch((err) => {
      console.error("Queue processing failed in campaign detail GET route:", err);
    });

    const { id } = await params;

    const targetCampaign = await db.campaign.findUnique({
      where: { id },
      include: {
        segment: true
      }
    });

    if (!targetCampaign) {
      return NextResponse.json(
        { success: false, error: "Campaign not found" },
        { status: 404 }
      );
    }

    // Find all sibling campaigns with the same name (e.g. from parallel journey executions)
    const siblings = await db.campaign.findMany({
      where: { name: targetCampaign.name },
      include: {
        segment: true,
        communications: {
          include: {
            customer: true
          },
          orderBy: {
            updatedAt: "desc"
          }
        }
      }
    });

    // Consolidate metrics and communications
    const consolidatedCampaign = {
      ...targetCampaign,
      sentCount: 0,
      deliveredCount: 0,
      openedCount: 0,
      clickedCount: 0,
      conversionCount: 0,
      revenue: 0,
      communications: [] as any[]
    };

    const seenCommIds = new Set<string>();

    for (const sib of siblings) {
      consolidatedCampaign.sentCount += sib.sentCount;
      consolidatedCampaign.deliveredCount += sib.deliveredCount;
      consolidatedCampaign.openedCount += sib.openedCount;
      consolidatedCampaign.clickedCount += sib.clickedCount;
      consolidatedCampaign.conversionCount += sib.conversionCount;
      consolidatedCampaign.revenue += sib.revenue;

      if (sib.communications) {
        for (const comm of sib.communications) {
          if (!seenCommIds.has(comm.id)) {
            seenCommIds.add(comm.id);
            consolidatedCampaign.communications.push(comm);
          }
        }
      }

      // Latest status
      if (sib.status === "sending") {
        consolidatedCampaign.status = "sending";
      }
    }

    // Sort combined communications by updatedAt desc
    consolidatedCampaign.communications.sort(
      (a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    return NextResponse.json({
      success: true,
      campaign: consolidatedCampaign
    });
  } catch (error: any) {
    console.error("GET Single Campaign API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to load campaign details" },
      { status: 500 }
    );
  }
}

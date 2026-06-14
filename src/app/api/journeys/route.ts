import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluateSegment } from "@/lib/segmentEvaluator";
import { bulkStartJourneyEnrollment } from "@/lib/journeyEngine";

export async function GET() {
  try {
    const journeys = await db.journey.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        enrollments: true
      }
    });

    const processedJourneys = journeys.map(j => {
      const activeCount = j.enrollments.filter(e => e.status === "active").length;
      const completedCount = j.enrollments.filter(e => e.status === "completed").length;
      const failedCount = j.enrollments.filter(e => e.status === "failed").length;

      return {
        id: j.id,
        name: j.name,
        trigger: j.trigger,
        steps: j.steps,
        status: j.status,
        createdAt: j.createdAt,
        totalEnrolled: j.enrollments.length,
        stats: {
          active: activeCount,
          completed: completedCount,
          failed: failedCount
        }
      };
    });

    return NextResponse.json({ success: true, journeys: processedJourneys });
  } catch (error: any) {
    console.error("GET Journeys API Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { name, trigger, steps } = await request.json();

    if (!name || !trigger || !steps) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (name, trigger, steps)" },
        { status: 400 }
      );
    }

    // Verify steps parses as JSON array
    try {
      const parsed = JSON.parse(steps);
      if (!Array.isArray(parsed)) throw new Error("Steps must be a JSON array");
    } catch (e: any) {
      return NextResponse.json(
        { success: false, error: `Invalid steps format: ${e.message}` },
        { status: 400 }
      );
    }

    const journey = await db.journey.create({
      data: {
        name,
        trigger,
        steps,
        status: "draft"
      }
    });

    return NextResponse.json({ success: true, journey });
  } catch (error: any) {
    console.error("POST Journey API Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const { journeyId, segmentId } = await request.json();

    if (!journeyId) {
      return NextResponse.json({ success: false, error: "journeyId is required" }, { status: 400 });
    }

    const journey = await db.journey.findUnique({
      where: { id: journeyId }
    });

    if (!journey) {
      return NextResponse.json({ success: false, error: "Journey not found" }, { status: 404 });
    }

    if (journey.status !== "draft") {
      return NextResponse.json({ success: false, error: "Only draft journeys can be activated" }, { status: 400 });
    }

    // Resolve enrolled customers
    let targetCustomers: any[] = [];
    if (segmentId) {
      const segment = await db.segment.findUnique({ where: { id: segmentId } });
      if (segment) {
        targetCustomers = await evaluateSegment(db, segment.query);
      }
    } else {
      // Enroll all customers by default if no segment is specified
      targetCustomers = await db.customer.findMany();
    }

    if (targetCustomers.length === 0) {
      return NextResponse.json({ success: false, error: "No target shoppers found to enroll in this journey" }, { status: 400 });
    }

    // Pre-create the single campaign associated with this journey to prevent race conditions
    let campaign = await db.campaign.findFirst({
      where: { name: `Journey: ${journey.name}` }
    });

    if (!campaign) {
      const segmentIdToLink = segmentId || (await db.segment.findFirst())?.id || (await db.segment.create({
        data: { name: "Internal", query: "{}" }
      })).id;

      let journeyChannel = "whatsapp";
      try {
        const parsedSteps = JSON.parse(journey.steps);
        if (Array.isArray(parsedSteps)) {
          const firstMessageStep = parsedSteps.find(s => s.type === "message");
          if (firstMessageStep && firstMessageStep.channel) {
            journeyChannel = firstMessageStep.channel.toLowerCase();
          }
        }
      } catch (_) {}

      await db.campaign.create({
        data: {
          name: `Journey: ${journey.name}`,
          segmentId: segmentIdToLink,
          channel: journeyChannel,
          messageTemplate: "Multi-step automated journey message.",
          status: "completed"
        }
      });
    }

    // Update journey status to active
    const activeJourney = await db.journey.update({
      where: { id: journeyId },
      data: { status: "active" }
    });

    const customerIds = targetCustomers.map((customer) => customer.customerId);
    await bulkStartJourneyEnrollment(journeyId, customerIds);

    const { processQueueJobsInline } = await import("@/lib/queue");
    // Execute the first steps and callbacks of the journey inline
    await processQueueJobsInline(targetCustomers.length * 2).catch((err) => {
      console.error("Failed to process journey steps inline:", err);
    });

    // Log to simulator console
    await db.simulatorLog.create({
      data: {
        level: "success",
        message: `CRM: Activated Journey "${journey.name}". Enrolled ${targetCustomers.length} shoppers in the multi-step workflow.`
      }
    });

    return NextResponse.json({ 
      success: true, 
      message: `Activated journey and enrolled ${targetCustomers.length} shoppers successfully.`,
      journey: activeJourney
    });
  } catch (error: any) {
    console.error("Activate Journey API Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

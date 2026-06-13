import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const isServerless = process.env.VERCEL === "1";
    if (isServerless) {
      const { processQueueJobsInline } = await import("@/lib/queue");
      await processQueueJobsInline(30).catch((err) => {
        console.error("Queue processing failed in simulator logs route:", err);
      });
    }

    const logs = await db.simulatorLog.findMany({
      orderBy: { timestamp: "desc" },
      take: 60
    });
    return NextResponse.json({ success: true, logs });
  } catch (error: any) {
    console.error("Fetch Simulator Logs Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    await db.simulatorLog.deleteMany();
    // Re-seed a start entry
    await db.simulatorLog.create({
      data: {
        level: "info",
        message: "Simulation console log cleared."
      }
    });
    return NextResponse.json({ success: true, message: "Logs cleared successfully." });
  } catch (error: any) {
    console.error("Clear Simulator Logs Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

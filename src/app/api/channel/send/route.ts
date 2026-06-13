import { NextResponse } from "next/server";
import { runSimulation } from "@/lib/simulator";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { communications } = body;

    if (!Array.isArray(communications)) {
      return NextResponse.json(
        { success: false, error: "Communications must be an array" },
        { status: 400 }
      );
    }

    // Capture the host dynamically (e.g. localhost:3000 or production deployment domain)
    // to build the correct callback endpoint
    const host = request.headers.get("host") || "localhost:3000";
    const protocol = request.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
    const hostUrl = `${protocol}://${host}`;

    const isServerless = process.env.VERCEL === "1";

    // Launch simulations in parallel to prevent Vercel Serverless timeout
    if (isServerless) {
      await Promise.all(
        communications.map((comm) => {
          if (comm.id && comm.channel && comm.recipient) {
            return runSimulation(hostUrl, comm.id, comm.channel, comm.recipient).catch((err) => {
              console.error(`Simulation failed for log ${comm.id}:`, err);
            });
          }
          return Promise.resolve();
        })
      );
    } else {
      for (const comm of communications) {
        if (comm.id && comm.channel && comm.recipient) {
          // Do not await - trigger background thread/event loop execution
          runSimulation(hostUrl, comm.id, comm.channel, comm.recipient).catch((err) => {
            console.error(`Simulation failed for log ${comm.id}:`, err);
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: `Simulated channel gateway accepted ${communications.length} messages.`,
      enqueuedCount: communications.length
    });
  } catch (error: any) {
    console.error("Channel Send API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Unknown error occurred" },
      { status: 500 }
    );
  }
}

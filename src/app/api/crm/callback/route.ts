import { NextResponse } from "next/server";
import { addJob } from "@/lib/queue";

export async function POST(request: Request) {
  try {
    const { communicationId, status, errorDetail } = await request.json();

    if (!communicationId || !status) {
      return NextResponse.json(
        { success: false, error: "Missing communicationId or status" },
        { status: 400 }
      );
    }

    // Enqueue webhook callback for background processing
    await addJob("webhook-callbacks", { communicationId, status, errorDetail });

    return NextResponse.json({
      success: true,
      message: `Callback event enqueued successfully.`
    });
  } catch (error: any) {
    console.error("CRM Callback API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Unknown error occurred" },
      { status: 500 }
    );
  }
}

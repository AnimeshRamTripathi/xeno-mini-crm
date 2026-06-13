import { NextResponse } from "next/server";
import { executeStep } from "@/lib/journeyEngine";

export async function POST(request: Request) {
  try {
    const { enrollmentId } = await request.json();

    if (!enrollmentId) {
      return NextResponse.json(
        { success: false, error: "enrollmentId is required" },
        { status: 400 }
      );
    }

    // Trigger step execution synchronously for this call (runs background tasks asynchronously)
    await executeStep(enrollmentId);

    return NextResponse.json({
      success: true,
      message: `Step execution cycle triggered for enrollment: ${enrollmentId}`
    });
  } catch (error: any) {
    console.error("Run Step API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to trigger step execution" },
      { status: 500 }
    );
  }
}

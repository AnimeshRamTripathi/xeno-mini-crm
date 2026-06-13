import { NextResponse } from "next/server";
import { generateSegmentFromPrompt } from "@/lib/ai";

export async function POST(request: Request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return NextResponse.json(
        { success: false, error: "Prompt is required" },
        { status: 400 }
      );
    }

    const result = await generateSegmentFromPrompt(prompt);
    return NextResponse.json({ success: true, result });
  } catch (error: any) {
    console.error("AI Segment API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to generate segment" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { generateMessageDrafts } from "@/lib/ai";

export async function POST(request: Request) {
  try {
    const { prompt, channel } = await request.json();

    if (!prompt || !channel) {
      return NextResponse.json(
        { success: false, error: "Prompt and channel are required" },
        { status: 400 }
      );
    }

    const drafts = await generateMessageDrafts(prompt, channel);
    return NextResponse.json({ success: true, drafts });
  } catch (error: any) {
    console.error("AI Draft API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to generate message drafts" },
      { status: 500 }
    );
  }
}

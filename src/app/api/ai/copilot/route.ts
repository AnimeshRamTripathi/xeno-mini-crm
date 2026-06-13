import { NextResponse } from "next/server";
import { answerCopilotQuery } from "@/lib/ai";

export async function POST(request: Request) {
  try {
    const { history, prompt } = await request.json();

    if (!prompt) {
      return NextResponse.json(
        { success: false, error: "Prompt is required" },
        { status: 400 }
      );
    }

    const reply = await answerCopilotQuery(history || [], prompt);
    return NextResponse.json({ success: true, reply });
  } catch (error: any) {
    console.error("AI Copilot API Error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to generate copilot response" },
      { status: 500 }
    );
  }
}

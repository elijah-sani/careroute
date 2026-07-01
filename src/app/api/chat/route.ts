import { NextResponse } from "next/server";

import { HEALTH_TRIAGE_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { callGemma, extractGoogleText } from "@/lib/ai/google";
import {
  aiChatResponseSchema,
  chatRequestSchema,
  type ChatMessage,
} from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";

function parseJsonResponse(rawText: string) {
  const trimmed = rawText.trim();
  const withoutFences = trimmed.replace(/^```json\s*|```$/gim, "").trim();
  return JSON.parse(withoutFences);
}

function buildModelPrompt(messages: ChatMessage[]) {
  return `${HEALTH_TRIAGE_SYSTEM_PROMPT}

Conversation:
${JSON.stringify(messages, null, 2)}

Return only valid JSON.`;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "You must be logged in to use the AI health chat." },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsedBody = chatRequestSchema.safeParse(body);

  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Please send at least one message." },
      { status: 400 },
    );
  }

  try {
    const modelResponse = await callGemma(buildModelPrompt(parsedBody.data.messages));
    const rawText = extractGoogleText(modelResponse);
    const parsedJson = parseJsonResponse(rawText);
    const validatedResponse = aiChatResponseSchema.parse(parsedJson);

    if (validatedResponse.type === "follow_up") {
      return NextResponse.json(validatedResponse);
    }

    const fullConversation = [
      ...parsedBody.data.messages,
      {
        role: "assistant" as const,
        content: validatedResponse.message,
      },
    ];

    const { data: session, error: sessionError } = await supabase
      .from("chat_sessions")
      .insert({
        user_id: user.id,
        messages: fullConversation,
        complaint_summary: validatedResponse.complaint_summary,
        urgency_level: validatedResponse.urgency_level,
        suggested_service_tags: validatedResponse.suggested_service_tags,
        status: "active",
      })
      .select("id")
      .single();

    if (sessionError || !session) {
      return NextResponse.json(
        { error: "I had trouble saving your chat session. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      ...validatedResponse,
      session_id: session.id,
    });
  } catch {
    return NextResponse.json(
      { error: "I had trouble processing that. Please try again." },
      { status: 500 },
    );
  }
}

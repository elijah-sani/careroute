import { NextResponse } from "next/server";

import { TITLE_GENERATION_PROMPT } from "@/lib/ai/prompts";
import { callGemmaText } from "@/lib/ai/google";
import { generateTitleRequestSchema } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = generateTitleRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Missing session_id." }, { status: 400 });
  }

  const { session_id } = parsed.data;

  try {
    // Verify ownership
    const { data: session } = await supabase
      .from("chat_sessions")
      .select("id, title")
      .eq("id", session_id)
      .eq("user_id", user.id)
      .single();

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    // Only generate if still untitled
    if (session.title !== "Untitled Triage Session") {
      return NextResponse.json({ title: session.title, skipped: true });
    }

    // Fetch first user message and first conversational assistant message
    const { data: messages } = await supabase
      .from("chat_messages")
      .select("role, content, tool_calls")
      .eq("session_id", session_id)
      .order("created_at", { ascending: true })
      .limit(20);

    if (!messages || messages.length === 0) {
      return NextResponse.json({ error: "No messages found." }, { status: 400 });
    }

    const userMsg = messages.find((m) => m.role === "user");

    if (!userMsg) {
      return NextResponse.json(
        { error: "No user message found to generate title." },
        { status: 400 }
      );
    }

    const context = `Patient: ${userMsg.content}`;
    const prompt = `${TITLE_GENERATION_PROMPT}\n\n${context}`;
    const rawTitle = await callGemmaText(prompt);

    // Sanitize: take first line, cap at 50 chars
    const title = rawTitle.split("\n")[0].trim().slice(0, 50) || "Triage Session";

    const adminSupabase = createAdminClient();
    await adminSupabase
      .from("chat_sessions")
      .update({ title })
      .eq("id", session_id);

    return NextResponse.json({ title });
  } catch (error) {
    console.error("Title generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate title." },
      { status: 500 }
    );
  }
}

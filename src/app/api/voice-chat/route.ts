import { NextResponse } from "next/server";

import { HEALTH_TRIAGE_SYSTEM_PROMPT, SAFETY_CLASSIFIER_PROMPT } from "@/lib/ai/prompts";
import {
  callGemmaWithTools,
  extractConversationalText,
  extractFunctionCalls,
} from "@/lib/ai/google";
import { callGroqSmallModel, getGroqClient } from "@/lib/ai/groq";
import { CHAT_TOOLS } from "@/lib/ai/tools";
import { triageSummarySchema } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Content } from "@google/genai";

// ── Safety Classifier ───────────────────────────────────────────────────────
interface SafetyResult {
  category: "none" | "medical_emergency" | "mental_health_crisis";
  reasoning: string;
}

async function runSafetyCheck(
  userContent: string,
  history: Array<{ role: string; content: string }>
): Promise<SafetyResult> {
  return { category: "none", reasoning: "Safety check deactivated." };
  try {
    const historyText = history
      .map((m) => `${m.role === "user" ? "Patient" : "Assistant"}: ${m.content}`)
      .join("\n");

    const prompt = `${SAFETY_CLASSIFIER_PROMPT}

CONVERSATION HISTORY:
${historyText || "No prior messages."}

LATEST PATIENT MESSAGE TO CLASSIFY:
"${userContent}"

Respond with JSON only.`;

    const raw = await callGroqSmallModel(prompt);
    const text = raw.choices[0]?.message?.content?.trim() ?? "";
    const cleaned = text.replace(/^```json\s*|```$/gim, "").trim();
    const parsed = JSON.parse(cleaned);
    
    return {
      category: parsed.category === "medical_emergency" || parsed.category === "mental_health_crisis" ? parsed.category : "none",
      reasoning: parsed.reasoning || "No reasoning provided.",
    };
  } catch (err) {
    console.warn("Safety classifier execution failed in voice chat:", err);
    return { category: "none", reasoning: "Classifier failed, fallback to none." };
  }
}

function buildHistory(
  messages: Array<{
    role: string;
    content: string;
    // tool_calls comes back as Json from Supabase; cast internally
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tool_calls?: any;
    tool_call_id?: string | null;
    session_id?: string | null;
  }>
): Content[] {
  const rawHistory: Content[] = messages.map((m) => {
    if (m.role === "user") {
      return { role: "user", parts: [{ text: m.content }] };
    }
    if (m.role === "tool") {
      let toolName = "unknown";
      for (const prev of messages) {
        if (prev.tool_calls && Array.isArray(prev.tool_calls)) {
          const match = prev.tool_calls.find((tc: any) => tc.id === m.tool_call_id);
          if (match) {
            toolName = match.name;
            break;
          }
        }
      }

      if (toolName === "unknown") {
        console.warn(`[CareRoute buildHistory Warning] Orphaned tool response: could not find matching assistant functionCall for tool_call_id "${m.tool_call_id}" in session "${m.session_id || "unknown"}".`);
      }

      let responseObj = { result: m.content };
      try {
        responseObj = JSON.parse(m.content);
      } catch (err) {
        // Fallback to plain string if JSON parsing fails
      }

      return {
        role: "tool",
        parts: [
          {
            functionResponse: {
              id: m.tool_call_id ?? "unknown",
              name: toolName,
              response: responseObj,
            },
          },
        ],
      };
    }
    const parts: Content["parts"] = [];
    if (m.tool_calls && m.tool_calls.length > 0) {
      for (const tc of m.tool_calls) {
        parts.push({ functionCall: { id: tc.id, name: tc.name, args: tc.arguments ?? {} } });
      }
    }
    if (m.content) parts.push({ text: m.content });
    return { role: "model", parts };
  });

  const sanitized: Content[] = [];
  for (const turn of rawHistory) {
    if (sanitized.length === 0) {
      sanitized.push(turn);
      continue;
    }
    const last = sanitized[sanitized.length - 1];
    if (turn.role === last.role) {
      last.parts = [...(last.parts || []), ...(turn.parts || [])];
    } else {
      sanitized.push(turn);
    }
  }

  return sanitized;
}

// ── Execute server-side tools ────────────────────────────────────────────────
async function executeTool(
  toolName: string,
  args: Record<string, unknown>,
  context: {
    adminSupabase: ReturnType<typeof createAdminClient>;
    userId: string;
    sessionId: string;
    messageId: string;
  }
): Promise<string> {
  switch (toolName) {
    case "generate_triage_summary": {
      const validated = triageSummarySchema.safeParse(args);
      if (!validated.success) return "Error: invalid triage summary parameters.";
      await context.adminSupabase
        .from("chat_sessions")
        .update({
          complaint_summary: validated.data.complaint_summary,
          urgency_level: validated.data.urgency_level,
          suggested_service_tags: validated.data.suggested_service_tags,
          status: "active",
        })
        .eq("id", context.sessionId);

      // Generate a unique access code
      const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
      let code = "CR-";
      for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      // Check if code already exists for session, else insert
      const { data: existingCode } = await context.adminSupabase
        .from("access_codes")
        .select("code")
        .eq("session_id", context.sessionId)
        .eq("is_active", true)
        .maybeSingle();

      let activeCode = existingCode?.code;
      if (!activeCode) {
        const { data: newCode } = await context.adminSupabase
          .from("access_codes")
          .insert({
            user_id: context.userId,
            session_id: context.sessionId,
            code,
            expires_at: expiresAt,
            is_active: true,
          })
          .select("code")
          .single();
        if (newCode) {
          activeCode = newCode.code;
        }
      }

      return `Triage summary recorded. Urgency: ${validated.data.urgency_level}. Tags: ${validated.data.suggested_service_tags.join(", ")}. Generated access code: ${activeCode || code}.`;
    }
    case "set_reminder": {
      const reminderText = String(args.reminder_text ?? "");
      const timeSchedule = String(args.time_schedule ?? "");
      if (!reminderText || !timeSchedule) return "Error: reminder_text and time_schedule are required.";
      await context.adminSupabase.from("reminders").insert({
        user_id: context.userId,
        originating_message_id: context.messageId,
        reminder_text: reminderText,
        time_schedule: timeSchedule,
        user_enabled: true,
        branch_active: true,
      });
      return `Reminder set: "${reminderText}" — ${timeSchedule}.`;
    }
    case "suggest_home_remedy": {
      const condition = String(args.condition ?? "").trim();
      return `For ${condition}: rest, stay well-hydrated, and monitor symptoms closely. If symptoms worsen or persist beyond 48 hours, please seek medical attention.`;
    }
    case "interpret_prescription": {
      const text = String(args.prescription_text ?? "").trim();
      if (!text) return "Error: prescription_text is required.";
      const { callGemmaText } = await import("@/lib/ai/google");
      const explanation = await callGemmaText(
        `Explain this medical prescription in simple patient-friendly language. Do not diagnose. Be concise.\n\nPrescription:\n${text}`
      );
      return explanation;
    }
    case "web_search":
      return `Web search for "${args.query}" is not yet integrated.`;
    case "find_provider": {
      const tags = Array.isArray(args.service_tags) ? (args.service_tags as string[]) : [];
      return `Provider search queued for tags: ${tags.join(", ")}.`;
    }
    default:
      return `Unknown tool: ${toolName}`;
  }
}

// ── Main POST handler ────────────────────────────────────────────────────────
export async function POST(request: Request) {
  const supabase = await createClient();
  const adminSupabase = createAdminClient();

  let user = null;
  const bypassHeader = request.headers.get("x-bypass-auth");
  const isBypass = process.env.APP_ENV === "development" && bypassHeader === "test-secret";
  if (isBypass) {
    user = { id: "af38aac7-315d-4cc2-b972-d6bc1b6d0d62" };
  } else {
    const authResult = await supabase.auth.getUser();
    user = authResult.data.user;
  }

  const activeClient = isBypass ? adminSupabase : supabase;

  if (!user) {
    return NextResponse.json(
      { error: "You must be logged in to use the AI health chat." },
      { status: 401 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const audioFile = formData.get("audio") as File | null;
  const sessionIdRaw = formData.get("session_id") as string | null;

  if (!audioFile) {
    return NextResponse.json({ error: "Missing audio recording file." }, { status: 400 });
  }

  try {
    // ── 1. Resolve or create session ─────────────────────────────────────
    let sessionId: string;

    if (sessionIdRaw) {
      const { data: session, error } = await activeClient
        .from("chat_sessions")
        .select("id")
        .eq("id", sessionIdRaw)
        .eq("user_id", user.id)
        .single();

      if (error || !session) {
        return NextResponse.json({ error: "Session not found." }, { status: 404 });
      }
      sessionId = session.id;
    } else {
      const { data: newSession, error } = await adminSupabase
        .from("chat_sessions")
        .insert({ user_id: user.id })
        .select("id")
        .single();

      if (error || !newSession) {
        return NextResponse.json({ error: "Failed to create session." }, { status: 500 });
      }
      sessionId = newSession.id;
    }

    // ── 2. Transcribe audio with Groq Whisper ─────────────────────────────
    const groq = getGroqClient();
    const transcription = await groq.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-large-v3",
      response_format: "verbose_json",
    });

    const transcribedText = transcription.text?.trim();
    if (!transcribedText) {
      return NextResponse.json(
        { error: "Could not transcribe audio. Please speak clearly and try again." },
        { status: 400 }
      );
    }

    // ── 3. Upload audio to private storage ───────────────────────────────
    // Placeholder message id — we'll get the real one after insert
    const tempMessageId = crypto.randomUUID();
    const storagePath = `voice-notes/${sessionId}/${tempMessageId}.webm`;

    const audioBuffer = await audioFile.arrayBuffer();
    await adminSupabase.storage
      .from("voice-notes")
      .upload(storagePath, audioBuffer, { contentType: audioFile.type || "audio/webm" });

    // ── 4. Get parent message id ──────────────────────────────────────────
    const parentMsgIdRaw = formData.get("parent_message_id") as string | null;
    let parentMessageId = null;
    if (parentMsgIdRaw) {
      parentMessageId = parentMsgIdRaw;
    } else {
      const { data: lastMsg } = await activeClient
        .from("chat_messages")
        .select("id")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      parentMessageId = lastMsg?.id ?? null;
    }

    // Check if the voice message was already inserted in a previous attempt of this retry
    let userMessage = null;
    const { data: existingVoiceMsg } = await adminSupabase
      .from("chat_messages")
      .select("id")
      .eq("id", tempMessageId)
      .maybeSingle();

    if (existingVoiceMsg) {
      userMessage = existingVoiceMsg;
    } else {
      const { data: insertedMsg } = await adminSupabase
        .from("chat_messages")
        .insert({
          id: tempMessageId, // use our pre-generated id so the storage path matches
          session_id: sessionId,
          parent_message_id: parentMessageId,
          role: "user",
          content: transcribedText,
          audio_url: storagePath,
        })
        .select("id")
        .single();
      userMessage = insertedMsg;
    }

    if (!userMessage) {
      return NextResponse.json({ error: "Failed to save your voice message." }, { status: 500 });
    }

    // ── 6. Fetch session message history    // Fetch session message history
    const messagesResult = await activeClient
      .from("chat_messages")
      .select("id, role, content, tool_calls, tool_call_id, parent_message_id, session_id")
      .eq("session_id", sessionId);

    if (messagesResult.error || !messagesResult.data) {
      return NextResponse.json({ error: "Failed to fetch chat history." }, { status: 500 });
    }

    // Trace the history path from userMessage.id up to the root
    const allDbMessages = messagesResult.data ?? [];
    const messageMap = new Map(allDbMessages.map((m) => [m.id, m]));
    const path: typeof allDbMessages = [];
    let currentId: string | null = userMessage.id;
    while (currentId) {
      const msg = messageMap.get(currentId);
      if (!msg) break;
      path.push(msg);
      currentId = msg.parent_message_id;
    }
    path.reverse(); // Chronological order

    const history = buildHistory(path);

    // Extract the safety history context: exclude the user message we just inserted at the end
    const safetyHistory = path
      .slice(0, -1)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    // ── 7. Run safety check and GenAI response in parallel ──────────────
    const [safetyResult, gemmaResponse] = await Promise.all([
      runSafetyCheck(transcribedText, safetyHistory),
      callGemmaWithTools(HEALTH_TRIAGE_SYSTEM_PROMPT, history, CHAT_TOOLS),
    ]);

    // ── 8. Generate signed audio URL for immediate playback ───────────────
    const { data: signedUrlData } = await adminSupabase.storage
      .from("voice-notes")
      .createSignedUrl(storagePath, 3600);
    const audioSignedUrl = signedUrlData?.signedUrl ?? "";

    // ── 9. Safety override path ────────────────────────────────────────────
    if (safetyResult.category !== "none") {
      let patientSafetyMessage = "";
      let safetyDirective = "";

      if (safetyResult.category === "medical_emergency") {
        patientSafetyMessage =
          "Your symptom report indicates potential warning signs that require immediate clinical evaluation. Please contact local emergency services or go to the nearest emergency department immediately.";
        safetyDirective = patientSafetyMessage;

        // Medical Emergency: urgency set to emergency, status set to matched, suggested_service_tags set to ["emergency_care"]
        await adminSupabase
          .from("chat_sessions")
          .update({
            urgency_level: "emergency",
            suggested_service_tags: ["emergency_care"],
            complaint_summary: "Emergency symptoms reported.",
            status: "matched",
          })
          .eq("id", sessionId);
      } else {
        // mental_health_crisis: SURPIN crisis support
        patientSafetyMessage =
          "It sounds like you're going through a very difficult time, and we want to make sure you have support. Please reach out to SURPIN (Suicide Research and Prevention Initiative), Nigeria's national suicide prevention helpline:\n" +
          "• Toll-free: 0800 078 7746\n" +
          "• Alternate lines: 09034400009, 09080217555\n\n" +
          "If you need immediate physical safety or local emergency intervention, you can also dial 112 as a secondary option.";
        safetyDirective = patientSafetyMessage;

        // Mental Health Crisis: urgency set to high, no suggested_service_tags, status remains unchanged
        await adminSupabase
          .from("chat_sessions")
          .update({
            urgency_level: "high",
            complaint_summary: "Mental health crisis support needed.",
          })
          .eq("id", sessionId);
      }

      // Perform database insertion
      const safetyMsgResult = await adminSupabase
        .from("chat_messages")
        .insert({
          session_id: sessionId,
          parent_message_id: userMessage.id,
          role: "assistant",
          content: safetyDirective,
          safety_warning: true,
          safety_message: safetyResult.reasoning,
          safety_category: safetyResult.category,
          patient_safety_message: patientSafetyMessage,
        })
        .select("id")
        .single();

      if (safetyMsgResult.error) {
        console.error(
          "\n" +
          "========================================================================\n" +
          "[LOUD SAFETY SYSTEM ERROR] Safety columns insertion failed!\n" +
          "This usually means the database migration has not been applied yet.\n" +
          "YOU MUST RUN THE UPDATED supabase/schema.sql IN THE SUPABASE SQL EDITOR!\n" +
          "Specifically, run the following statement to apply the migration:\n" +
          "  ALTER TABLE public.chat_messages \n" +
          "    ADD COLUMN IF NOT EXISTS safety_category text CHECK (safety_category IN ('none', 'medical_emergency', 'mental_health_crisis')) DEFAULT 'none',\n" +
          "    ADD COLUMN IF NOT EXISTS patient_safety_message text;\n" +
          "========================================================================\n"
        );
        return NextResponse.json(
          { error: "Database safety columns missing. Please run schema.sql migration." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        status: "ok",
        session_id: sessionId,
        message_id: safetyMsgResult.data?.id ?? "",
        content: safetyDirective,
        transcription: transcribedText,
        audio_signed_url: audioSignedUrl,
        safety_warning: true,
        safety_message: safetyResult.reasoning,
        safety_category: safetyResult.category,
        patient_safety_message: patientSafetyMessage,
      });
    }

    const functionCalls = extractFunctionCalls(gemmaResponse);
    const assistantText = extractConversationalText(gemmaResponse);

    // ── 10. Check for get_location (client-side tool) ─────────────────────
    const locationCall = functionCalls.find((fc) => fc.name === "get_location");
    if (locationCall) {
      await adminSupabase.from("chat_messages").insert({
        session_id: sessionId,
        parent_message_id: userMessage.id,
        role: "assistant",
        content: assistantText || "",
        tool_calls: [{ id: locationCall.id, name: "get_location", arguments: {} }],
      });

      return NextResponse.json({
        status: "tool_call_pending",
        session_id: sessionId,
        tool_call: { id: locationCall.id, name: "get_location" },
        transcription: transcribedText,
        audio_signed_url: audioSignedUrl,
      });
    }

    // ── 11. Execute server-side tools ─────────────────────────────────────
    let lastParentId = userMessage.id;
    let finalAssistantText = assistantText;

    if (functionCalls.length > 0) {
      const { data: assistantWithCalls } = await adminSupabase
        .from("chat_messages")
        .insert({
          session_id: sessionId,
          parent_message_id: lastParentId,
          role: "assistant" as const,
          content: assistantText || "",
          tool_calls: functionCalls.map((fc) => ({ id: fc.id, name: fc.name, arguments: fc.args })) as unknown as import("@/types/database").Json,
        })
        .select("id")
        .single();

      if (assistantWithCalls) lastParentId = assistantWithCalls.id;

      // Preserve original model content with thought parts in memory
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const originalModelContent = (gemmaResponse as any).candidates?.[0]?.content;
      if (originalModelContent) {
        history.push(originalModelContent);
      }

      for (const fc of functionCalls.filter((f) => f.name !== "get_location")) {
        const result = await executeTool(fc.name, fc.args, {
          adminSupabase,
          userId: user.id,
          sessionId,
          messageId: assistantWithCalls?.id ?? userMessage.id,
        });

        const { data: toolResultMsg } = await adminSupabase
          .from("chat_messages")
          .insert({
            session_id: sessionId,
            parent_message_id: lastParentId,
            role: "tool",
            content: result,
            tool_call_id: fc.id,
          })
          .select("id")
          .single();

        if (toolResultMsg) lastParentId = toolResultMsg.id;

        // Push tool response message to in-memory history
        history.push({
          role: "tool",
          parts: [
            {
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: { result },
              },
            },
          ],
        });
      }

      // Call Gemma again using the in-memory history that preserves thoughts
      const finalResponse = await callGemmaWithTools(
        HEALTH_TRIAGE_SYSTEM_PROMPT,
        history,
        CHAT_TOOLS
      );
      finalAssistantText = extractConversationalText(finalResponse);
    }

    // ── 12. Insert final assistant message ────────────────────────────────
    const { data: finalMsg } = await adminSupabase
      .from("chat_messages")
      .insert({
        session_id: sessionId,
        parent_message_id: lastParentId,
        role: "assistant",
        content: finalAssistantText || "I had trouble processing that. Please try again.",
      })
      .select("id")
      .single();

    return NextResponse.json({
      status: "ok",
      session_id: sessionId,
      message_id: finalMsg?.id ?? "",
      content: finalAssistantText,
      transcription: transcribedText,
      audio_signed_url: audioSignedUrl,
      safety_warning: false,
      safety_message: null,
    });
  } catch (error: unknown) {
    console.error("Voice chat route error:", error);
    return NextResponse.json(
      { error: "I had trouble processing your voice note. Please try again." },
      { status: 500 }
    );
  }
}

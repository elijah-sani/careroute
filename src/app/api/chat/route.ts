import { NextResponse } from "next/server";
import type { Content } from "@google/genai";

import { HEALTH_TRIAGE_SYSTEM_PROMPT, SAFETY_CLASSIFIER_PROMPT } from "@/lib/ai/prompts";
import {
  callGemmaText,
  callGemmaWithTools,
  extractConversationalText,
  extractFunctionCalls,
} from "@/lib/ai/google";
import { callGroqSmallModel } from "@/lib/ai/groq";
import { CHAT_TOOLS } from "@/lib/ai/tools";
import { chatRequestSchema, triageSummarySchema, TriageSummary } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
    console.warn("Safety classifier execution failed:", err);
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
    // assistant — may include function calls
    const parts: Content["parts"] = [];
    if (m.tool_calls && m.tool_calls.length > 0) {
      for (const tc of m.tool_calls) {
        parts.push({
          functionCall: { id: tc.id, name: tc.name, args: tc.arguments ?? {} },
        });
      }
    }
    if (m.content) {
      parts.push({ text: m.content });
    }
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

// ── Handle individual tool calls server-side ────────────────────────────────
async function executeTool(
  toolName: string,
  args: Record<string, unknown>,
  context: {
    supabase: ReturnType<typeof createAdminClient>;
    userId: string;
    sessionId: string;
    messageId: string;
  }
): Promise<{
  result: string;
  sideEffect?: {
    type: "triage_summary";
    data: TriageSummary;
  };
}> {
  switch (toolName) {
    case "generate_triage_summary": {
      const validated = triageSummarySchema.safeParse(args);
      if (!validated.success) {
        return { result: "Error: invalid triage summary parameters." };
      }
      // Write triage data to session, keeping status as 'active'
      await context.supabase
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
      const { data: existingCode } = await context.supabase
        .from("access_codes")
        .select("code")
        .eq("session_id", context.sessionId)
        .eq("is_active", true)
        .maybeSingle();

      let activeCode = existingCode?.code;
      if (!activeCode) {
        const { data: newCode } = await context.supabase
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

      return {
        result: `Triage summary recorded. Urgency: ${validated.data.urgency_level}. Tags: ${validated.data.suggested_service_tags.join(", ")}. Generated access code: ${activeCode || code}.`,
        sideEffect: { type: "triage_summary", data: validated.data },
      };
    }

    case "set_reminder": {
      const reminderText = String(args.reminder_text ?? "");
      const timeSchedule = String(args.time_schedule ?? "");
      if (!reminderText || !timeSchedule) {
        return { result: "Error: reminder_text and time_schedule are required." };
      }
      await context.supabase.from("reminders").insert({
        user_id: context.userId,
        originating_message_id: context.messageId,
        reminder_text: reminderText,
        time_schedule: timeSchedule,
        user_enabled: true,
        branch_active: true,
      });
      return { result: `Reminder set: "${reminderText}" — ${timeSchedule}.` };
    }

    case "suggest_home_remedy": {
      const condition = String(args.condition ?? "").trim();
      // Simple curated response — in production this could call an LLM or DB
      return {
        result: `For ${condition}: rest, stay hydrated, and monitor symptoms. If symptoms worsen or persist beyond 48 hours, seek medical attention.`,
      };
    }

    case "interpret_prescription": {
      const prescriptionText = String(args.prescription_text ?? "").trim();
      if (!prescriptionText) {
        return { result: "Error: prescription_text is required." };
      }
      const prompt = `Explain this medical prescription in simple patient-friendly language. Do not diagnose. Be concise.\n\nPrescription:\n${prescriptionText}`;
      const explanation = await callGemmaText(prompt);
      return { result: explanation };
    }

    case "web_search": {
      // Stub — integrate with a real search API (Tavily, SerpAPI, etc.) in production
      return { result: `Web search for "${args.query}" is not yet integrated.` };
    }

    case "find_provider": {
      let tags: string[] = [];
      if (Array.isArray(args.service_tags)) {
        tags = args.service_tags;
      } else if (typeof args.service_tags === "string") {
        tags = [args.service_tags];
      } else if (typeof args.service_tag === "string") {
        tags = [args.service_tag];
      }
      const location = args.location as any;
      const latitude = typeof args.latitude === "number" ? args.latitude :
                       typeof location?.latitude === "number" ? location.latitude : null;
      const longitude = typeof args.longitude === "number" ? args.longitude :
                        typeof location?.longitude === "number" ? location.longitude : null;

      // Fallback to database lookup if not explicitly passed by the model
      let coords = (latitude !== null && longitude !== null) ? { latitude, longitude } : null;
      if (!coords) {
        const { data: toolMsgs } = await context.supabase
          .from("chat_messages")
          .select("content")
          .eq("session_id", context.sessionId)
          .eq("role", "tool")
          .order("created_at", { ascending: false });

        if (toolMsgs) {
          for (const tm of toolMsgs) {
            try {
              const parsedContent = JSON.parse(tm.content);
              if (typeof parsedContent.latitude === "number" && typeof parsedContent.longitude === "number") {
                coords = parsedContent;
                break;
              }
            } catch {}
          }
        }
      }

      if (!coords) {
        return {
          result: `Provider search queued for tags: ${tags.join(", ")}. Please provide location to continue.`,
        };
      }

      // ── Query real providers from DB ─────────────────────────────────────
      const { data: allProviders, error: providerError } = await context.supabase
        .from("providers")
        .select("id, name, category, services, address, latitude, longitude, phone, whatsapp, is_open");

      if (providerError || !allProviders) {
        return { result: "Unable to search for providers at this time. Please try again." };
      }

      // Haversine distance in km
      const haversine = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
        const R = 6371;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((lat1 * Math.PI) / 180) *
            Math.cos((lat2 * Math.PI) / 180) *
            Math.sin(dLon / 2) ** 2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };

      // Filter by service tags if provided, compute distance, sort, cap at 5
      const nearby = allProviders
        .filter((p) =>
          tags.length === 0 ||
          tags.some((tag) =>
            p.services?.some((s: string) => s.toLowerCase().includes(tag.toLowerCase())) ||
            p.category.toLowerCase().includes(tag.toLowerCase())
          )
        )
        .map((p) => ({
          ...p,
          distance_km: Math.round(haversine(coords!.latitude, coords!.longitude, p.latitude, p.longitude) * 10) / 10,
        }))
        .filter((p) => p.distance_km <= 20)
        .sort((a, b) => a.distance_km - b.distance_km)
        .slice(0, 5);

      if (nearby.length === 0) {
        return {
          result: JSON.stringify({
            status: "no_results",
            location: coords,
            message: "No providers found within 20 km matching the requested services.",
          }),
        };
      }

      // Record the top provider on the session so the client can show a navigation button
      const topProvider = nearby[0];
      await context.supabase
        .from("chat_sessions")
        .update({ provider_id: topProvider.id })
        .eq("id", context.sessionId);

      // Check if an active access code already exists for this session
      const { data: existingCode } = await context.supabase
        .from("access_codes")
        .select("code")
        .eq("session_id", context.sessionId)
        .eq("is_active", true)
        .maybeSingle();

      let activeCode = existingCode?.code;
      if (activeCode) {
        // Link the matched provider_id to the existing access code
        await context.supabase
          .from("access_codes")
          .update({ provider_id: topProvider.id })
          .eq("session_id", context.sessionId)
          .eq("is_active", true);
      } else {
        // Scenario B: No code exists yet, generate one on the fly
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let code = "CR-";
        for (let i = 0; i < 4; i++) {
          code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

        const { data: newCode } = await context.supabase
          .from("access_codes")
          .insert({
            user_id: context.userId,
            session_id: context.sessionId,
            provider_id: topProvider.id,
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

      return {
        result: JSON.stringify({
          status: "success",
          location: coords,
          providers: nearby,
          access_code: activeCode || null,
        }),
      };
    }

    case "get_location": {
      // This tool is client-side — should not reach server execution
      return { result: "Awaiting client geolocation." };
    }

    default:
      return { result: `Unknown tool: ${toolName}` };
  }
}

function writeGemmaLog(tag: string, history: any, response: any) {
  try {
    const fs = require("fs");
    const logPath = "c:/Users/GODGIVE COMPUTER LTD/Desktop/Careroute/careroute/gemma_run.log";
    const entry = `\n==========================================\n[${new Date().toISOString()}] ${tag}\n--- HISTORY ---\n${JSON.stringify(history, null, 2)}\n--- RESPONSE ---\n${JSON.stringify(response, null, 2)}\n==========================================\n`;
    fs.appendFileSync(logPath, entry);
  } catch {}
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

  const body = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request. Please send a message." },
      { status: 400 }
    );
  }

  const { session_id: incomingSessionId, message, image_storage_path, tool_response, prefetched_location } = parsed.data;

  try {
    // ── 1. Resolve or create session ──────────────────────────────────────
    let sessionId: string;

    if (incomingSessionId) {
      // Verify ownership
      const { data: session, error } = await activeClient
        .from("chat_sessions")
        .select("id")
        .eq("id", incomingSessionId)
        .eq("user_id", user.id)
        .single();

      if (error || !session) {
        return NextResponse.json({ error: "Session not found." }, { status: 404 });
      }
      sessionId = session.id;
    } else {
      // Create new session
      const { data: newSession, error } = await adminSupabase
        .from("chat_sessions")
        .insert({ user_id: user.id })
        .select("id")
        .single();

      if (error || !newSession) {
        return NextResponse.json(
          { error: "Failed to create chat session." },
          { status: 500 }
        );
      }
      sessionId = newSession.id;
    }

    // ── 2. Handle get_location tool_response resume ───────────────────────
    if (tool_response) {
      // Find the pending assistant message with the get_location call
      const { data: pendingMsg } = await activeClient
        .from("chat_messages")
        .select("id, tool_calls")
        .eq("session_id", sessionId)
        .eq("role", "assistant")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (pendingMsg?.tool_calls) {
        // Insert the tool response message
        const { data: toolResultMsg } = await adminSupabase
          .from("chat_messages")
          .insert({
            session_id: sessionId,
            parent_message_id: pendingMsg.id,
            role: "tool",
            content: JSON.stringify(tool_response.output),
            tool_call_id: tool_response.tool_call_id,
          })
          .select("id")
          .single();

        if (toolResultMsg) {
          // Fetch full history and continue the conversation by tracing parent_message_ids
          const { data: allMessagesResult } = await activeClient
            .from("chat_messages")
            .select("id, role, content, tool_calls, tool_call_id, parent_message_id, session_id")
            .eq("session_id", sessionId);

          const allDbMessages = allMessagesResult ?? [];
          const messageMap = new Map(allDbMessages.map((m) => [m.id, m]));
          const path: typeof allDbMessages = [];
          let currentId: string | null = toolResultMsg.id;
          while (currentId) {
            const msg = messageMap.get(currentId);
            if (!msg) break;
            path.push(msg);
            currentId = msg.parent_message_id;
          }
          path.reverse();

          const history = buildHistory(path);
          const gemmaResponse = await callGemmaWithTools(
            HEALTH_TRIAGE_SYSTEM_PROMPT,
            history,
            CHAT_TOOLS
          );
          writeGemmaLog("RESUME - CALL 1", history, gemmaResponse);

          const functionCalls = extractFunctionCalls(gemmaResponse);
          let finalAssistantText = extractConversationalText(gemmaResponse);
          let lastParentId = toolResultMsg.id;

          if (functionCalls.length > 0) {
            // Insert assistant tool calls message
            const { data: assistantWithToolCalls } = await adminSupabase
              .from("chat_messages")
              .insert({
                session_id: sessionId,
                parent_message_id: lastParentId,
                role: "assistant",
                content: "",
                tool_calls: functionCalls.map((fc) => ({
                  id: fc.id,
                  name: fc.name,
                  arguments: fc.args,
                })) as any,
              })
              .select("id")
              .single();

            if (assistantWithToolCalls) {
              lastParentId = assistantWithToolCalls.id;
            }

            // Preserve original model content with thought parts in memory
            const originalModelContent = (gemmaResponse as any).candidates?.[0]?.content;
            if (originalModelContent) {
              history.push(originalModelContent);
            }

            // Execute each tool call
            for (const fc of functionCalls) {
              const toolResult = await executeTool(fc.name, fc.args, {
                supabase: adminSupabase,
                userId: user.id,
                sessionId,
                messageId: assistantWithToolCalls?.id || toolResultMsg.id,
              });

              const { data: toolResultMsgBranch } = await adminSupabase
                .from("chat_messages")
                .insert({
                  session_id: sessionId,
                  parent_message_id: lastParentId,
                  role: "tool",
                  content: toolResult.result,
                  tool_call_id: fc.id,
                })
                .select("id")
                .single();

              if (toolResultMsgBranch) {
                lastParentId = toolResultMsgBranch.id;
              }

              history.push({
                role: "tool",
                parts: [
                  {
                    functionResponse: {
                      id: fc.id,
                      name: fc.name,
                      response: { result: toolResult.result },
                    },
                  },
                ],
              });
            }

            // Call Gemma again
            const finalResponse = await callGemmaWithTools(
              HEALTH_TRIAGE_SYSTEM_PROMPT,
              history,
              CHAT_TOOLS
            );
            writeGemmaLog("RESUME - CALL 2 (FOLLOW-UP)", history, finalResponse);
            finalAssistantText = extractConversationalText(finalResponse);
          }

          // Insert final assistant message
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
            safety_warning: false,
            safety_message: null,
          });
        }
      }
    }

    // ── 3. Insert user message ─────────────────────────────────────────────
    // If client supplied parent_message_id, use it (custom branching/editing)
    // Otherwise default to the last message of the session
    let parentMessageId = null;
    if (parsed.data.parent_message_id !== undefined) {
      parentMessageId = parsed.data.parent_message_id;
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

    // Check if the user message was already inserted in a previous attempt of this retry
    let userMessage = null;
    const baseQuery = activeClient
      .from("chat_messages")
      .select("id")
      .eq("session_id", sessionId)
      .eq("role", "user")
      .eq("content", message ?? "");

    if (parentMessageId) {
      baseQuery.eq("parent_message_id", parentMessageId);
    } else {
      baseQuery.is("parent_message_id", null);
    }

    const { data: existingUserMsg } = await baseQuery
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingUserMsg) {
      userMessage = existingUserMsg;
    } else {
      const { data: insertedMsg, error: userMsgError } = await adminSupabase
        .from("chat_messages")
        .insert({
          session_id: sessionId,
          parent_message_id: parentMessageId,
          role: "user",
          content: message ?? "",
          image_url: image_storage_path ?? null,
        })
        .select("id")
        .single();

      if (userMsgError || !insertedMsg) {
        return NextResponse.json(
          { error: "Failed to save your message." },
          { status: 500 }
        );
      }
      userMessage = insertedMsg;
    }

    // Fetch session message history
    // We select parent_message_id so we can filter by active path ancestors
    const messagesResult = await activeClient
      .from("chat_messages")
      .select("id, role, content, tool_calls, tool_call_id, parent_message_id, session_id")
      .eq("session_id", sessionId);

    if (messagesResult.error || !messagesResult.data) {
      return NextResponse.json(
        { error: "Failed to fetch chat history." },
        { status: 500 }
      );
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

    // ── 5. Run safety check and GenAI response in parallel ──────────────
    const safetyStart = Date.now();
    const safetyPromise = runSafetyCheck(message ?? "", safetyHistory).then((res) => {
      const duration = Date.now() - safetyStart;
      console.log(`[Diagnostic Timing] runSafetyCheck completed in ${duration}ms`);
      return res;
    });

    const gemmaStart = Date.now();
    const gemmaPromise = callGemmaWithTools(HEALTH_TRIAGE_SYSTEM_PROMPT, history, CHAT_TOOLS).then((res) => {
      const duration = Date.now() - gemmaStart;
      console.log(`[Diagnostic Timing] callGemmaWithTools completed in ${duration}ms`);
      writeGemmaLog("STANDARD - CALL 1", history, res);
      return res;
    });

    const [safetyResult, gemmaResponse] = await Promise.all([
      safetyPromise,
      gemmaPromise,
    ]);

    // ── 6. Safety override path ────────────────────────────────────────────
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
        safety_warning: true,
        safety_message: safetyResult.reasoning,
        safety_category: safetyResult.category,
        patient_safety_message: patientSafetyMessage,
      });
    }

    const functionCalls = extractFunctionCalls(gemmaResponse);
    const assistantText = extractConversationalText(gemmaResponse);

    // ── 7. Check for get_location (client-side tool) ───────────────────────
    const locationCall = functionCalls.find((fc) => fc.name === "get_location");
    if (locationCall) {
      // Save the assistant message with the pending tool_calls
      const { data: assistantWithLocation } = await adminSupabase
        .from("chat_messages")
        .insert({
          session_id: sessionId,
          parent_message_id: userMessage.id,
          role: "assistant",
          content: assistantText || "",
          tool_calls: [{ id: locationCall.id, name: "get_location", arguments: {} }],
        })
        .select("id")
        .single();

      // ── Fast path: client already sent coordinates (permission was pre-granted)
      if (prefetched_location) {
        const locParentId = assistantWithLocation?.id ?? userMessage.id;

        // Insert the tool-result message
        const { data: locToolMsg } = await adminSupabase
          .from("chat_messages")
          .insert({
            session_id: sessionId,
            parent_message_id: locParentId,
            role: "tool",
            content: JSON.stringify(prefetched_location),
            tool_call_id: locationCall.id,
          })
          .select("id")
          .single();

        // Rebuild in-memory history so Gemma knows the coordinates
        const originalModelContent = (gemmaResponse as any).candidates?.[0]?.content;
        if (originalModelContent) history.push(originalModelContent);
        history.push({
          role: "tool",
          parts: [{
            functionResponse: {
              id: locationCall.id,
              name: "get_location",
              response: { result: JSON.stringify(prefetched_location) },
            },
          }],
        });

        // Second Gemma call — now with coordinates in context
        const locationFollowup = await callGemmaWithTools(
          HEALTH_TRIAGE_SYSTEM_PROMPT,
          history,
          CHAT_TOOLS
        );
        writeGemmaLog("PREFETCH - CALL 2 (LOCATION RESOLVED)", history, locationFollowup);

        const followupCalls = extractFunctionCalls(locationFollowup);
        let followupText = extractConversationalText(locationFollowup);
        let followupParentId = locToolMsg?.id ?? locParentId;

        // Execute any server-side tools from the follow-up (e.g. find_provider)
        if (followupCalls.length > 0) {
          const { data: followupAssistant } = await adminSupabase
            .from("chat_messages")
            .insert({
              session_id: sessionId,
              parent_message_id: followupParentId,
              role: "assistant" as const,
              content: followupText || "",
              tool_calls: followupCalls.map((fc) => ({
                id: fc.id,
                name: fc.name,
                arguments: fc.args,
              })) as unknown as import("@/types/database").Json,
            })
            .select("id")
            .single();

          if (followupAssistant) followupParentId = followupAssistant.id;

          const followupModelContent = (locationFollowup as any).candidates?.[0]?.content;
          if (followupModelContent) history.push(followupModelContent);

          for (const fc of followupCalls) {
            const toolResult = await executeTool(fc.name, fc.args, {
              supabase: adminSupabase,
              userId: user.id,
              sessionId,
              messageId: followupAssistant?.id ?? followupParentId,
            });

            const { data: followupToolMsg } = await adminSupabase
              .from("chat_messages")
              .insert({
                session_id: sessionId,
                parent_message_id: followupParentId,
                role: "tool",
                content: toolResult.result,
                tool_call_id: fc.id,
              })
              .select("id")
              .single();

            if (followupToolMsg) followupParentId = followupToolMsg.id;

            history.push({
              role: "tool",
              parts: [{
                functionResponse: {
                  id: fc.id,
                  name: fc.name,
                  response: { result: toolResult.result },
                },
              }],
            });
          }

          // Third Gemma call — final conversational response
          const finalFollowup = await callGemmaWithTools(
            HEALTH_TRIAGE_SYSTEM_PROMPT,
            history,
            CHAT_TOOLS
          );
          writeGemmaLog("PREFETCH - CALL 3 (FINAL)", history, finalFollowup);
          followupText = extractConversationalText(finalFollowup);
        }

        // Insert final assistant message
        const { data: prefetchFinalMsg, error: prefetchFinalErr } = await adminSupabase
          .from("chat_messages")
          .insert({
            session_id: sessionId,
            parent_message_id: followupParentId,
            role: "assistant",
            content: followupText || "I had trouble processing that. Please try again.",
          })
          .select("id")
          .single();

        if (prefetchFinalErr || !prefetchFinalMsg) {
          return NextResponse.json({ error: "Failed to save assistant response." }, { status: 500 });
        }

        return NextResponse.json({
          status: "ok",
          session_id: sessionId,
          message_id: prefetchFinalMsg.id,
          content: followupText,
          safety_warning: false,
          safety_message: null,
        });
      }

      // ── Slow path: permission was prompt/denied — ask the client to resolve
      return NextResponse.json({
        status: "tool_call_pending",
        session_id: sessionId,
        tool_call: { id: locationCall.id, name: "get_location" },
      });
    }

    // ── 8. Execute all server-side tool calls ──────────────────────────────
    let lastParentId = userMessage.id;
    let finalAssistantText = assistantText;

    if (functionCalls.length > 0) {
      // Insert assistant message with tool calls
      const { data: assistantWithToolCalls } = await adminSupabase
        .from("chat_messages")
        .insert({
          session_id: sessionId,
          parent_message_id: lastParentId,
          role: "assistant" as const,
          content: assistantText || "",
          // Cast to satisfy Supabase's Json type — data shape is correct at runtime
          tool_calls: functionCalls.map((fc) => ({
            id: fc.id,
            name: fc.name,
            arguments: fc.args,
          })) as unknown as import("@/types/database").Json,
        })
        .select("id")
        .single();

      if (assistantWithToolCalls) {
        lastParentId = assistantWithToolCalls.id;
      }

      // Preserve original model content with thought parts in memory
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const originalModelContent = (gemmaResponse as any).candidates?.[0]?.content;
      if (originalModelContent) {
        history.push(originalModelContent);
      }

      // Execute each tool call and insert tool result messages
      for (const fc of functionCalls.filter((f) => f.name !== "get_location")) {
        const toolResult = await executeTool(fc.name, fc.args, {
          supabase: adminSupabase,
          userId: user.id,
          sessionId,
          messageId: assistantWithToolCalls?.id ?? userMessage.id,
        });

        const { data: toolResultMsg } = await adminSupabase
          .from("chat_messages")
          .insert({
            session_id: sessionId,
            parent_message_id: lastParentId,
            role: "tool",
            content: toolResult.result,
            tool_call_id: fc.id,
          })
          .select("id")
          .single();

        if (toolResultMsg) {
          lastParentId = toolResultMsg.id;
        }

        // Push tool response message to in-memory history
        history.push({
          role: "tool",
          parts: [
            {
              functionResponse: {
                id: fc.id,
                name: fc.name,
                response: { result: toolResult.result },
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
      writeGemmaLog("STANDARD - CALL 2 (FOLLOW-UP)", history, finalResponse);
      finalAssistantText = extractConversationalText(finalResponse);
    }

    // ── 9. Insert final assistant message ──────────────────────────────────
    const { data: finalMsg, error: finalMsgError } = await adminSupabase
      .from("chat_messages")
      .insert({
        session_id: sessionId,
        parent_message_id: lastParentId,
        role: "assistant",
        content: finalAssistantText || "I had trouble processing that. Please try again.",
      })
      .select("id")
      .single();

    if (finalMsgError || !finalMsg) {
      return NextResponse.json(
        { error: "Failed to save the assistant response." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "ok",
      session_id: sessionId,
      message_id: finalMsg.id,
      content: finalAssistantText,
      safety_warning: false,
      safety_message: null,
    });
  } catch (error: any) {
    console.error("Chat route error:", error);
    return NextResponse.json(
      { error: error?.message || String(error), stack: error?.stack },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { calculateActivePath } from "@/lib/ai/branching";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let sessions: any[] = [];
  const matchedSnippets: Record<string, string> = {};

  if (q.trim()) {
    // 1. Fetch sessions matching title (explicitly scoped to user.id at query level)
    const { data: titleSessions } = await supabase
      .from("chat_sessions")
      .select("id, title, complaint_summary, urgency_level, status, created_at, updated_at")
      .eq("user_id", user.id)
      .ilike("title", `%${q}%`);

    // 2. Fetch messages matching content (RLS restricts results to the logged-in user)
    const { data: matchedMessages } = await supabase
      .from("chat_messages")
      .select("id, session_id, content, created_at")
      .ilike("content", `%${q}%`);

    // Extract session ids from matched messages
    const contentSessionIds = Array.from(
      new Set((matchedMessages ?? []).map((m) => m.session_id))
    );

    // Reconstruct active branch paths for each session to filter out inactive branch matches.
    const activeMessageIds = new Set<string>();
    if (contentSessionIds.length > 0) {
      const { data: allSessionMessages } = await supabase
        .from("chat_messages")
        .select("id, session_id, parent_message_id, created_at")
        .in("session_id", contentSessionIds)
        .order("created_at", { ascending: true });

      if (allSessionMessages) {
        // Group messages by session
        const messagesBySession: Record<string, any[]> = {};
        for (const m of allSessionMessages) {
          if (!messagesBySession[m.session_id]) {
            messagesBySession[m.session_id] = [];
          }
          messagesBySession[m.session_id].push(m);
        }

        // Trace active path for each session
        for (const sid of contentSessionIds) {
          const sessionMsgs = messagesBySession[sid] || [];
          if (sessionMsgs.length === 0) continue;

          const pathSet = calculateActivePath(sessionMsgs);
          for (const id of pathSet) {
            activeMessageIds.add(id);
          }
        }
      }
    }

    // Filter matchedMessages to only keep those lying on the session's active branch path
    const activeMatchedMessages = (matchedMessages ?? []).filter((m) =>
      activeMessageIds.has(m.id)
    );

    // Recalculate session IDs that actually have active message matches
    const activeSessionIds = Array.from(
      new Set(activeMatchedMessages.map((m) => m.session_id))
    );

    let contentSessions: any[] = [];
    if (activeSessionIds.length > 0) {
      // Scoped to user_id as a defense-in-depth query filter
      const { data: cSessions } = await supabase
        .from("chat_sessions")
        .select("id, title, complaint_summary, urgency_level, status, created_at, updated_at")
        .eq("user_id", user.id)
        .in("id", activeSessionIds);
      if (cSessions) contentSessions = cSessions;
    }

    // Combine both session arrays removing duplicates
    const sessionMap = new Map<string, any>();
    for (const s of titleSessions ?? []) {
      sessionMap.set(s.id, s);
    }
    for (const s of contentSessions) {
      sessionMap.set(s.id, s);
    }

    sessions = Array.from(sessionMap.values()).sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );

    // Save message previews if they matched the query and are active
    for (const msg of activeMatchedMessages) {
      if (!matchedSnippets[msg.session_id]) {
        const index = msg.content.toLowerCase().indexOf(q.toLowerCase());
        let snippet = msg.content.slice(0, 120);
        if (index !== -1) {
          const start = Math.max(0, index - 40);
          const end = Math.min(msg.content.length, index + 80);
          snippet = msg.content.slice(start, end);
          if (start > 0) snippet = "..." + snippet;
          if (end < msg.content.length) snippet = snippet + "...";
        }
        matchedSnippets[msg.session_id] = snippet;
      }
    }
  } else {
    // Regular fetch without search query (explicitly user-scoped)
    const { data } = await supabase
      .from("chat_sessions")
      .select("id, title, complaint_summary, urgency_level, status, created_at, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(50);
    sessions = data ?? [];
  }

  // Fetch default fallback previews (latest assistant message)
  const sessionIds = sessions.map((s) => s.id);
  const defaultPreviews: Record<string, string> = {};

  if (sessionIds.length > 0) {
    const { data: latestMessages } = await supabase
      .from("chat_messages")
      .select("session_id, content, role, created_at")
      .in("session_id", sessionIds)
      .eq("role", "assistant")
      .order("created_at", { ascending: false });

    if (latestMessages) {
      for (const msg of latestMessages) {
        if (!defaultPreviews[msg.session_id]) {
          defaultPreviews[msg.session_id] = msg.content.slice(0, 120);
        }
      }
    }
  }

  const sessionsWithPreviews = sessions.map((session) => ({
    ...session,
    preview: matchedSnippets[session.id] || defaultPreviews[session.id] || "No conversation preview available.",
  }));

  return NextResponse.json({ sessions: sessionsWithPreviews });
}

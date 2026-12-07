import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { ChatSessionDetails } from "@/components/patient/ChatSessionDetails";

interface PageProps {
  params: Promise<{
    session_id: string;
  }>;
}

export default async function ChatSessionPage({ params }: PageProps) {
  const { session_id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Fetch session details
  const { data: session } = await supabase
    .from("chat_sessions")
    .select("*")
    .eq("id", session_id)
    .eq("user_id", user.id)
    .single();

  if (!session) {
    redirect("/chats");
  }

  // Fetch all messages in the session
  const { data: dbMessages } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("session_id", session_id)
    .order("created_at", { ascending: true });

  // Resolve active path by walking down using the default child (newest child)
  // this is the path of messages that was active
  const messageMap = new Map<string, any>(dbMessages?.map((m) => [m.id, m]) ?? []);
  
  // Build a children map to trace the path
  const childrenMap = new Map<string | null, any[]>();
  if (dbMessages) {
    for (const m of dbMessages) {
      const parent = m.parent_message_id;
      if (!childrenMap.has(parent)) {
        childrenMap.set(parent, []);
      }
      childrenMap.get(parent)!.push(m);
    }
  }

  // Trace from root (parent_message_id === null)
  const path: any[] = [];
  let currentId: string | null = null;
  
  // Pick the root children
  const roots = childrenMap.get(null) ?? [];
  if (roots.length > 0) {
    let currentMsg = roots[roots.length - 1]; // Pick newest root as start
    path.push(currentMsg);
    currentId = currentMsg.id;

    while (currentId) {
      const children = childrenMap.get(currentId) ?? [];
      if (children.length === 0) break;
      const newest = children[children.length - 1]; // default to newest child path
      path.push(newest);
      currentId = newest.id;
    }
  }

  // Filter messages & generate signed URLs for voice notes
  const messages = [];
  for (const m of path) {
    if (m.role === "tool") continue;
    if (m.role === "assistant" && !m.content && !m.safety_warning && !m.tool_calls) continue;

    let signedUrl = null;
    if (m.audio_url) {
      const { data } = await supabase.storage
        .from("voice-notes")
        .createSignedUrl(m.audio_url, 3600);
      signedUrl = data?.signedUrl ?? null;
    }

    let content = m.content || "";
    if (m.tool_calls && Array.isArray(m.tool_calls)) {
      const hasLocation = m.tool_calls.some((tc: any) => tc.name === "get_location");
      if (hasLocation && !content) {
        content = "CareRoute is requesting your location to find nearby clinics. Please allow location access when prompted.";
      }
    }

    messages.push({
      id: m.id,
      role: m.role,
      content: content,
      audio_signed_url: signedUrl,
      duration: m.duration,
      volume_points: m.volume_points,
      safety_warning: m.safety_warning,
      safety_message: m.safety_message,
      safety_category: m.safety_category,
      patient_safety_message: m.patient_safety_message,
      created_at: m.created_at,
    });
  }

  return (
    <main className="min-h-screen bg-cr-canvas">
      <ChatSessionDetails session={session} messages={messages} />
    </main>
  );
}

import { calculateActivePath } from "@/lib/ai/branching";
import { mediaForMessage } from "@/lib/conversation-media";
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

  const rows = dbMessages ?? [];
  const active = calculateActivePath(rows);
  const messages = [];
  for (const m of rows) {
    if (!active.has(m.id) || m.role === "tool" || !m.content) continue;
    const media = await mediaForMessage(supabase, m);
    messages.push({
      id: m.id,
      role: m.role,
      content: m.content,
      photos: media.photos,
      audio_signed_url: media.audio ?? null,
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

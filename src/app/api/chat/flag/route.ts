import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const messageId = body?.message_id;
  const flagged = !!body?.flagged;

  if (!messageId) {
    return NextResponse.json({ error: "message_id is required" }, { status: 400 });
  }

  const adminSupabase = createAdminClient();

  // Verify ownership of the message session
  const { data: msgData, error: fetchError } = await supabase
    .from("chat_messages")
    .select("session_id")
    .eq("id", messageId)
    .single();

  if (fetchError || !msgData) {
    return NextResponse.json({ error: "Message not found" }, { status: 404 });
  }

  const { data: session, error: sessionError } = await supabase
    .from("chat_sessions")
    .select("id")
    .eq("id", msgData.session_id)
    .eq("user_id", user.id)
    .single();

  if (sessionError || !session) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  // Update the flagged status of the message
  const { error: updateError } = await adminSupabase
    .from("chat_messages")
    .update({ flagged })
    .eq("id", messageId);

  if (updateError) {
    return NextResponse.json({ error: "Failed to update flag status" }, { status: 500 });
  }

  return NextResponse.json({ success: true, flagged });
}

import { NextResponse } from "next/server";

import { selectBranchRequestSchema } from "@/lib/ai/schemas";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { calculateActivePath } from "@/lib/ai/branching";

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = selectBranchRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Missing session_id or message_id." },
      { status: 400 }
    );
  }

  const { session_id, message_id } = parsed.data;

  try {
    // Verify ownership
    const { data: session } = await supabase
      .from("chat_sessions")
      .select("id")
      .eq("id", session_id)
      .eq("user_id", user.id)
      .single();

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    // Fetch all messages in this session
    const { data: allMessages } = await supabase
      .from("chat_messages")
      .select("id, parent_message_id, created_at")
      .eq("session_id", session_id)
      .order("created_at", { ascending: true });

    if (!allMessages || allMessages.length === 0) {
      return NextResponse.json({ ok: true, affected: 0 });
    }

    // Build the active branch path using the shared utility
    const activePath = calculateActivePath(allMessages, message_id);

    // Step 3: Update reminders — branch_active = true if in activePath, false otherwise
    const adminSupabase = createAdminClient();
    const activePathArray = Array.from(activePath);
    const inactiveIds = allMessages
      .map((m) => m.id)
      .filter((id) => !activePath.has(id));

    // Supabase builders need to be awaited individually to satisfy Promise<unknown>
    if (activePathArray.length > 0) {
      await adminSupabase
        .from("reminders")
        .update({ branch_active: true })
        .in("originating_message_id", activePathArray)
        .eq("user_id", user.id);
    }

    if (inactiveIds.length > 0) {
      await adminSupabase
        .from("reminders")
        .update({ branch_active: false })
        .in("originating_message_id", inactiveIds)
        .eq("user_id", user.id);
    }

    return NextResponse.json({
      ok: true,
      active_path_count: activePathArray.length,
      deactivated_count: inactiveIds.length,
    });
  } catch (error) {
    console.error("Select branch error:", error);
    return NextResponse.json(
      { error: "Failed to switch branch." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { chatHistory } from "@/lib/chat-history";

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

  return NextResponse.json({ sessions: await chatHistory(supabase,user.id,q) });
}

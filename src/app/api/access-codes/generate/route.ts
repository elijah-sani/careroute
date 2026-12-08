import { randomBytes } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const input = z.object({
  session_id: z.uuid(),
  provider_id: z.uuid(),
  summary: z.string().trim().min(1).max(1600),
  consent: z.literal("yes"),
});

export async function POST(request: Request) {
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    return Response.json(
      { error: "Sign in to share a summary." },
      { status: 401 },
    );
  const body = input.safeParse(await request.json().catch(() => null));
  if (!body.success)
    return Response.json(
      {
        error:
          "Choose a conversation, review your summary and confirm sharing.",
      },
      { status: 400 },
    );
  const { session_id, provider_id, summary } = body.data;
  const { data: owned } = await client
    .from("chat_sessions")
    .select("id")
    .eq("id", session_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!owned)
    return Response.json(
      { error: "Conversation unavailable." },
      { status: 404 },
    );
  const { data, error } = await createAdminClient().rpc("issue_care_code", {
    session_key: session_id,
    facility: provider_id,
    summary,
    token: "CR-" + randomBytes(8).toString("hex").toUpperCase(),
  });
  if (error)
    return Response.json(
      { error: "Could not create a code for this provider." },
      { status: 409 },
    );
  return Response.json({ href: `/access-codes/${data}` });
}

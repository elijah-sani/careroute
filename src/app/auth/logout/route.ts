import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const client = await createClient();
  const { error } = await client.auth.signOut();
  if (error) return new Response("Sign-out failed. Please try again.", {status:503});
  return NextResponse.redirect(new URL("/", request.url), 303);
}

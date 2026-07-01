import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  return NextResponse.redirect(new URL("/", process.env.NEXT_PUBLIC_APP_URL));
}

export async function GET() {
  return logout();
}

export async function POST() {
  return logout();
}

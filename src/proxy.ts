import { NextResponse, type NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/middleware";

const patientProtectedPrefixes = [
  "/dashboard",
  "/onboarding/profile",
  "/providers",
  "/access-codes",
  "/history",
  "/treatments",
  "/timeline",
  "/profile",
  "/notifications",
  "/settings",
];

const providerProtectedPrefixes = [
  "/provider/dashboard",
  "/provider/enter-code",
  "/provider/patient",
  "/provider/record",
  "/provider/history",
  "/provider/profile",
];

function matchesPrefix(pathname: string, prefixes: string[]) {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    if (pathname === "/setup-check" || pathname.startsWith("/api/health") || pathname.startsWith("/api/ai/health")) return NextResponse.next();
    return pathname.startsWith("/api/") ? NextResponse.json({ error: "Supabase configuration required." }, {status:503}) : NextResponse.redirect(new URL("/setup-check",request.url));
  }
  const { response, user } = await updateSession(request);

  if (!user && matchesPrefix(pathname, patientProtectedPrefixes)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!user && matchesPrefix(pathname, providerProtectedPrefixes)) {
    return NextResponse.redirect(new URL("/provider/login", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};

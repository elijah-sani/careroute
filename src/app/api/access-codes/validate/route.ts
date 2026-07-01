import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    ok: true,
    route: "api/access-codes/validate",
    message: "Placeholder access code validation endpoint.",
  });
}

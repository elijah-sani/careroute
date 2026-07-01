import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    ok: true,
    route: "api/access-codes/generate",
    message: "Placeholder access code generation endpoint.",
  });
}

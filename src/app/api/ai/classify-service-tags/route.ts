import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    ok: true,
    route: "api/ai/classify-service-tags",
    message: "Placeholder service tag classifier endpoint.",
  });
}

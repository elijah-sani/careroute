import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    ok: true,
    route: "api/visits/record",
    message: "Placeholder visit record endpoint.",
  });
}

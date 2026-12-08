import { intake } from "@/lib/ai/turn";

export function POST(request: Request) { return intake(request, true); }

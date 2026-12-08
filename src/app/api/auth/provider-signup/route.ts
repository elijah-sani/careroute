import { register } from "@/lib/signup";

export function POST(request: Request) { return register(request, "provider"); }

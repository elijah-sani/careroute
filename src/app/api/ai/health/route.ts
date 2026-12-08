import { chatModel } from "@/lib/ai/groq";

export function GET() {
  return Response.json({ groq: { configured: Boolean(process.env.GROQ_API_KEY?.trim()), model: chatModel } });
}

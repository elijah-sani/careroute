import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { groqText } from "@/lib/ai/groq";
import { SERVICE_TAGS } from "@/constants/service-tags";

export async function POST(request: Request) {
  const db = await createClient();
  if (!(await db.auth.getUser()).data.user)
    return Response.json({ error: "Sign in to continue." }, { status: 401 });
  const input = z
    .object({ message: z.string().trim().min(1).max(500) })
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json(
      { error: "Enter a short service description." },
      { status: 400 },
    );
  try {
    const raw = await groqText(
      `Match requested services to this list: ${SERVICE_TAGS.join(", ")}. Return only a JSON array of up to five tags. Never diagnose.`,
      input.data.message,
    );
    return Response.json({
      service_tags: z.array(z.enum(SERVICE_TAGS)).max(5).parse(JSON.parse(raw)),
    });
  } catch {
    return Response.json(
      { error: "Service matching unavailable." },
      { status: 503 },
    );
  }
}

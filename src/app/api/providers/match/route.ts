import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { SERVICE_TAGS } from "@/constants/service-tags";

export async function POST(request: Request) {
  const db = await createClient();
  if (!(await db.auth.getUser()).data.user)
    return Response.json({ error: "Sign in to search." }, { status: 401 });
  const input = z
    .object({ service_tags: z.array(z.enum(SERVICE_TAGS)).max(10).default([]) })
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "Invalid service tags." }, { status: 400 });
  let query = db
    .from("providers")
    .select("id,name,category,services,address,latitude,longitude,is_open")
    .eq("is_verified", true);
  if (input.data.service_tags.length)
    query = query.overlaps("services", input.data.service_tags);
  const { data, error } = await query.order("name").limit(100);
  return error
    ? Response.json({ error: "Directory unavailable." }, { status: 503 })
    : Response.json({ providers: data });
}

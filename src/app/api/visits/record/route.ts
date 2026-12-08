import { z } from "zod";
import { providerIdentity } from "@/lib/handoff";
import { createAdminClient } from "@/lib/supabase/admin";

const optionalText = z.string().trim().max(1200).optional();
const input = z.object({
  grant_id: z.uuid(),
  assessment: z.string().trim().min(1).max(2000),
  diagnosis: optionalText,
  treatment: optionalText,
  follow_up: optionalText,
  medication: optionalText,
  dosage: optionalText,
  frequency: optionalText,
});

export async function POST(request: Request) {
  const provider = await providerIdentity();
  if (!provider?.is_verified)
    return Response.json(
      { error: "A verified provider account is required." },
      { status: 403 },
    );
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Add an assessment and keep each field within the limit." },
      { status: 400 },
    );
  const { grant_id, ...details } = parsed.data;
  const { error } = await createAdminClient().rpc("finish_care_visit", {
    actor: provider.actor,
    grant_id,
    details,
  });
  if (error)
    return Response.json(
      {
        error:
          "This visit could not be saved. Check whether the handoff is still open.",
      },
      { status: 409 },
    );
  return Response.json({ href: "/provider/history" });
}

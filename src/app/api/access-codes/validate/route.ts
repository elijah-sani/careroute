import { providerIdentity } from "@/lib/handoff";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const provider = await providerIdentity();
  if (!provider?.is_verified)
    return Response.json(
      { error: "A verified provider account is required." },
      { status: 403 },
    );
  const body = await request.json().catch(() => null);
  const code = String(body?.code ?? "")
    .trim()
    .toUpperCase();
  if (!/^CR-[A-F0-9]{16}$/.test(code))
    return Response.json(
      { error: "Enter the full code from the patient." },
      { status: 400 },
    );
  const { data, error } = await createAdminClient().rpc("redeem_care_code", {
    actor: provider.actor,
    token: code,
  });
  if (error)
    return Response.json(
      {
        error:
          "Code unavailable. Check its facility, expiry and whether it was already used.",
      },
      { status: 404 },
    );
  return Response.json({ href: `/provider/patient/${data}` });
}

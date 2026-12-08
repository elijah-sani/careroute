import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function providerIdentity() {
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const { data } = await client
    .from("providers")
    .select("id,name,is_verified,category,address,phone,is_open")
    .eq("user_id", user.id)
    .maybeSingle();
  return data ? { ...data, actor: user.id } : null;
}

export async function openGrant(id: string) {
  const provider = await providerIdentity();
  if (!provider?.is_verified) return null;
  const { data } = await createAdminClient()
    .from("access_codes")
    .select("id,shared_summary,expires_at")
    .eq("id", id)
    .eq("provider_id", provider.id)
    .not("redeemed_at", "is", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  return data;
}

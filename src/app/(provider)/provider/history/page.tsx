import Link from "next/link";
import { redirect } from "next/navigation";
import { ProviderShell } from "@/components/layout/ProviderShell";
import { providerIdentity } from "@/lib/handoff";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function ProviderHistory() {
  const provider = await providerIdentity();
  if (!provider) redirect("/provider/login");
  const db = createAdminClient();
  const records = provider.is_verified
    ? await db
        .from("visit_records")
        .select("id,assessment,recorded_at,follow_up_instructions")
        .eq("provider_id", provider.id)
        .order("recorded_at", { ascending: false })
        .limit(100)
    : null;
  const open = provider.is_verified
    ? await db
        .from("access_codes")
        .select("id,expires_at,redeemed_at")
        .eq("provider_id", provider.id)
        .is("revoked_at", null)
        .not("redeemed_at", "is", null)
        .gt("expires_at", new Date().toISOString())
    : null;
  return (
    <ProviderShell>
      <section className="care-panel">
        <h1>Visit history</h1>
        {open?.data?.length ? (
          <>
            <h2>Recent handoffs</h2>
            {open.data.map((g) => (
              <p key={g.id}>
                <Link className="underline" href={`/provider/patient/${g.id}`}>
                  Shared {new Date(g.redeemed_at!).toLocaleString()}
                </Link>
              </p>
            ))}
          </>
        ) : null}
        <h2>Recorded visits</h2>
        {records?.error ? (
          <p>Could not load visit records.</p>
        ) : records?.data?.length ? (
          records.data.map((r) => (
            <article key={r.id} className="border-b border-line py-3">
              <time>{new Date(r.recorded_at).toLocaleString()}</time>
              <p>{r.assessment}</p>
              <p>{r.follow_up_instructions}</p>
            </article>
          ))
        ) : (
          <p>No visits recorded yet.</p>
        )}
      </section>
    </ProviderShell>
  );
}

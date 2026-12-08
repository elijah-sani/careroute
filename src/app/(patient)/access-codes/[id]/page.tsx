import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";

import {
  PatientCard,
  PatientMono,
  PatientPage,
  PatientPill,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

interface AccessCodeDetailsPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function AccessCodeDetailsPage({
  params,
}: AccessCodeDetailsPageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: code } = await supabase
    .from("access_codes")
    .select("id, code, expires_at, is_active, revoked_at, session_id, provider_id,shared_summary,redeemed_at")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!code) {
    notFound();
  }

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <PatientTopBar
          title="Access code"
          subtitle="Use this code when a provider needs your handoff record."
          backHref="/access-codes"
        />

        <PatientCard className="p-6 text-center">
          <PatientMono className="break-all text-[clamp(18px,4vw,30px)] tracking-[0.08em] text-cr-ink">
            {code.code}
          </PatientMono>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <PatientPill>{code.revoked_at ? "Revoked" : new Date(code.expires_at) <= new Date() ? "Expired" : code.redeemed_at ? "Redeemed" : code.is_active ? "Active" : "Inactive"}</PatientPill>
            <PatientPill>Expires {new Date(code.expires_at).toLocaleString()}</PatientPill>
          </div>
        </PatientCard>

        <PatientCard className="p-5">
          <PatientSectionTitle>Shared summary</PatientSectionTitle><p className="my-3">{code.shared_summary || "Legacy handoff"}</p>
          {!code.revoked_at && <form action={async () => {
            "use server";
            const client = await createClient();
            const { data: { user } } = await client.auth.getUser();
            if (!user) redirect("/login");
            const { error } = await client.from("access_codes").update({is_active:false, revoked_at:new Date().toISOString()}).eq("id",id).eq("user_id",user.id);
            if (error) throw new Error("Unable to revoke access.");
            revalidatePath(`/access-codes/${id}`);
          }}><button className="care-primary">Revoke access</button></form>}
        </PatientCard>
      </div>
    </PatientPage>
  );
}

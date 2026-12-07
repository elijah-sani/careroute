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
    .select("id, code, expires_at, is_active, revoked_at, session_id, provider_id")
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
          <PatientMono className="text-[34px] tracking-[0.42em] text-cr-ink">
            {code.code}
          </PatientMono>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <PatientPill>{code.is_active ? "Active" : "Inactive"}</PatientPill>
            <PatientPill>Expires {new Date(code.expires_at).toLocaleString()}</PatientPill>
          </div>
        </PatientCard>

        <PatientCard className="p-5">
          <PatientSectionTitle>Code details</PatientSectionTitle>
          <div className="mt-4 space-y-3">
            <PatientMono>session_id={code.session_id ?? "none"}</PatientMono>
            <PatientMono>provider_id={code.provider_id ?? "none"}</PatientMono>
            <PatientMono>revoked_at={code.revoked_at ?? "none"}</PatientMono>
          </div>
        </PatientCard>
      </div>
    </PatientPage>
  );
}

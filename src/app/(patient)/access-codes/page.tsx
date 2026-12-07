import { redirect } from "next/navigation";

import {
  PatientCard,
  PatientEmpty,
  PatientLinkButton,
  PatientMono,
  PatientPage,
  PatientPill,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

export default async function AccessCodesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: codes } = await supabase
    .from("access_codes")
    .select("id, code, expires_at, is_active, provider_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Access codes"
          subtitle="Handoff codes appear here when provider-sharing is active."
          backHref="/"
        />

        {codes && codes.length > 0 ? (
          <div className="space-y-3">
            {codes.map((code) => (
              <PatientCard key={code.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-2">
                    <PatientMono className="text-[18px] tracking-[0.24em] text-cr-ink">
                      {code.code}
                    </PatientMono>
                    <div className="flex flex-wrap gap-2">
                      <PatientPill>{code.is_active ? "Active" : "Inactive"}</PatientPill>
                      <PatientPill>
                        Expires {new Date(code.expires_at).toLocaleString()}
                      </PatientPill>
                    </div>
                  </div>
                  <PatientLinkButton href={`/access-codes/${code.id}`}>
                    Open
                  </PatientLinkButton>
                </div>
              </PatientCard>
            ))}
          </div>
        ) : (
          <PatientEmpty
            title="No access codes yet"
            description="Once provider handoff is implemented, your active codes will live here in mono format for quick sharing."
            action={<PatientLinkButton href="/providers">Open providers</PatientLinkButton>}
          />
        )}
      </div>
    </PatientPage>
  );
}

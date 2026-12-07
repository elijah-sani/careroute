import Link from "next/link";
import { redirect } from "next/navigation";

import {
  PatientCard,
  PatientEmpty,
  PatientLinkButton,
  PatientMono,
  PatientPage,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

export default async function HistoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: visits } = await supabase
    .from("visit_records")
    .select("id, diagnosis, assessment, recorded_at, is_escalated")
    .eq("user_id", user.id)
    .order("recorded_at", { ascending: false });

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Visit history"
          subtitle="A threaded view of provider-recorded care moments."
          backHref="/"
        />

        {visits && visits.length > 0 ? (
          <div className="relative space-y-4 pl-6">
            <svg
              className="absolute left-1 top-1 h-[calc(100%-8px)] w-6"
              viewBox="0 0 24 260"
              preserveAspectRatio="none"
            >
              <path className="cr-thread-path" d="M12 0 C5 45, 18 72, 12 120 S5 180, 12 260" />
            </svg>
            {visits.map((visit) => (
              <div key={visit.id} className="relative">
                <span className="absolute -left-[22px] top-5 size-2.5 rounded-full bg-cr-teal" />
                <PatientCard className="p-4">
                  <PatientSectionTitle>
                    {visit.diagnosis?.trim() || "Recorded visit"}
                  </PatientSectionTitle>
                  <p className="mt-2 text-sm leading-6 text-cr-ink-secondary">
                    {visit.assessment?.trim() || "Provider assessment will appear here."}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <PatientMono>{new Date(visit.recorded_at).toLocaleString()}</PatientMono>
                    <Link href={`/history/${visit.id}`} className="text-sm text-cr-teal">
                      Open detail
                    </Link>
                  </div>
                </PatientCard>
              </div>
            ))}
          </div>
        ) : (
          <PatientEmpty
            title="No visits recorded yet"
            description="Visit history will populate once providers use the recording workflow."
            action={<PatientLinkButton href="/?mode=chat">Start a care thread</PatientLinkButton>}
          />
        )}
      </div>
    </PatientPage>
  );
}

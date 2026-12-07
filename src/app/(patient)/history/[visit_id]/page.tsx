import { notFound, redirect } from "next/navigation";

import {
  PatientCard,
  PatientPage,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

interface VisitHistoryDetailsPageProps {
  params: Promise<{
    visit_id: string;
  }>;
}

export default async function VisitHistoryDetailsPage({
  params,
}: VisitHistoryDetailsPageProps) {
  const { visit_id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: visit } = await supabase
    .from("visit_records")
    .select("*")
    .eq("id", visit_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!visit) {
    notFound();
  }

  const sections = [
    ["Assessment", visit.assessment],
    ["Diagnosis", visit.diagnosis],
    ["Treatment given", visit.treatment_given],
    ["Follow-up instructions", visit.follow_up_instructions],
    ["Escalation reason", visit.escalation_reason],
    ["Escalation type", visit.escalation_type],
  ];

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Visit detail"
          subtitle={new Date(visit.recorded_at).toLocaleString()}
          backHref="/history"
        />
        <div className="space-y-3">
          {sections.map(([label, value]) => (
            <PatientCard key={label} className="p-4">
              <PatientSectionTitle>{label}</PatientSectionTitle>
              <p className="mt-2 text-sm leading-6 text-cr-ink-secondary">
                {value || "Nothing recorded yet."}
              </p>
            </PatientCard>
          ))}
        </div>
      </div>
    </PatientPage>
  );
}

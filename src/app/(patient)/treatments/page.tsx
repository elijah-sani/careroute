import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  PatientCard,
  PatientEmpty,
  PatientMono,
  PatientPage,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

export default async function TreatmentsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: medications } = await supabase
    .from("prescribed_medications")
    .select("id, medication_name, dosage, frequency, duration, notes, prescribed_at")
    .eq("user_id", user.id)
    .order("prescribed_at", { ascending: false });

  const { data: reminders } = await supabase.from("reminders").select("id,reminder_text,time_schedule,user_enabled").eq("user_id",user.id).eq("branch_active",true).order("created_at",{ascending:false});
  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Treatments"
          subtitle="Medication and care instructions live here once providers start recording them."
          backHref="/"
        />

        <PatientCard className="p-5"><PatientSectionTitle>Reminders</PatientSectionTitle>
          {reminders?.length ? reminders.map(r => <form key={r.id} className="mt-2 flex flex-wrap items-center justify-between gap-2" action={async () => {
            "use server";
            const client = await createClient();
            const {data:{user}} = await client.auth.getUser();
            if (!user) redirect("/login");
            const {error} = await client.from("reminders").update({user_enabled: !r.user_enabled}).eq("id",r.id).eq("user_id",user.id);
            if (error) throw new Error("Could not update reminder.");
            revalidatePath("/treatments");
          }}><p>{r.reminder_text} · {r.time_schedule}</p><button className="underline">{r.user_enabled ? "Pause reminder" : "Resume reminder"}</button></form>) : <p>No reminders saved.</p>}
        </PatientCard>
        {medications && medications.length > 0 ? (
          <div className="space-y-3">
            {medications.map((medication) => (
              <PatientCard key={medication.id} className="p-4">
                <PatientSectionTitle>{medication.medication_name}</PatientSectionTitle>
                <div className="mt-3 flex flex-wrap gap-2">
                  {medication.dosage ? <PatientMono>{medication.dosage}</PatientMono> : null}
                  {medication.frequency ? <PatientMono>{medication.frequency}</PatientMono> : null}
                  {medication.duration ? <PatientMono>{medication.duration}</PatientMono> : null}
                </div>
                <p className="mt-3 text-sm leading-6 text-cr-ink-secondary">
                  {medication.notes || "No extra notes recorded."}
                </p>
              </PatientCard>
            ))}
          </div>
        ) : (
          <PatientEmpty
            title="No treatments recorded yet"
            description="Medicines recorded during a visit appear here."
          />
        )}
      </div>
    </PatientPage>
  );
}

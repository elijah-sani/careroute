import { redirect } from "next/navigation";

import {
  PatientCard,
  PatientLinkButton,
  PatientPage,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

export default async function PatientProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const items = [
    ["Full name", profile?.full_name],
    ["Blood group", profile?.blood_group],
    ["Allergies", profile?.allergies?.join(", ")],
    ["Medications", profile?.medications?.join(", ")],
    ["Past conditions", profile?.past_conditions?.join(", ")],
    ["Emergency contact name", profile?.emergency_contact_name],
    ["Emergency contact phone", profile?.emergency_contact_phone],
  ];

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Profile"
          subtitle="The details that make handoff and future visits clearer."
          backHref="/"
        />

        <div className="grid gap-3">
          {items.map(([label, value]) => (
            <PatientCard key={label} className="p-4">
              <PatientSectionTitle>{label}</PatientSectionTitle>
              <p className="mt-2 text-sm leading-6 text-cr-ink-secondary">
                {value || "Not added yet."}
              </p>
            </PatientCard>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <PatientLinkButton href="/settings" tone="secondary" className="w-full sm:w-auto">
            Account Settings
          </PatientLinkButton>
        </div>
      </div>
    </PatientPage>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";

import {
  PatientCard,
  PatientPage,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

const settingsRows = [
  {
    title: "Health profile",
    description: "Review allergies, medications, and emergency contact details.",
    href: "/profile",
  },
  {
    title: "Notifications",
    description: "Check alerts and care updates saved to your account.",
    href: "/notifications",
  },
  {
    title: "Logout",
    description: "End the current session on this device.",
    href: "/auth/logout",
  },
];

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Settings"
          subtitle="Patient account controls and shortcuts."
          backHref="/"
        />

        <div className="space-y-3">
          {settingsRows.map((row) => (
            <Link key={row.title} href={row.href}>
              <PatientCard className="p-4">
                <PatientSectionTitle>{row.title}</PatientSectionTitle>
                <p className="mt-2 text-sm leading-6 text-cr-ink-secondary">
                  {row.description}
                </p>
              </PatientCard>
            </Link>
          ))}
        </div>
      </div>
    </PatientPage>
  );
}

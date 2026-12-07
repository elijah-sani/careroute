import { redirect } from "next/navigation";

import {
  PatientCard,
  PatientEmpty,
  PatientMono,
  PatientPage,
  PatientPill,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

export default async function NotificationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: notifications } = await supabase
    .from("notifications")
    .select("id, title, body, type, is_read, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Notifications"
          subtitle="Care updates and system alerts for your account."
          backHref="/"
        />

        {notifications && notifications.length > 0 ? (
          <div className="space-y-3">
            {notifications.map((notification) => (
              <PatientCard key={notification.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <PatientSectionTitle>{notification.title}</PatientSectionTitle>
                  {!notification.is_read ? <PatientPill>Unread</PatientPill> : null}
                </div>
                <p className="mt-2 text-sm leading-6 text-cr-ink-secondary">
                  {notification.body || "No extra details."}
                </p>
                <PatientMono className="mt-3 block">
                  {notification.type} - {new Date(notification.created_at).toLocaleString()}
                </PatientMono>
              </PatientCard>
            ))}
          </div>
        ) : (
          <PatientEmpty
            title="No notifications yet"
            description="When access codes, visit closures, or follow-up reminders are created, they will appear here."
          />
        )}
      </div>
    </PatientPage>
  );
}

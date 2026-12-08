import { redirect } from "next/navigation";

import { PatientPage, PatientTopBar } from "@/components/patient/PatientPrimitives";
import {
  PatientProvidersView,
  type ProviderResultItem,
} from "@/components/patient/PatientProvidersView";
import { createClient } from "@/lib/supabase/server";

interface ProvidersPageProps {
  searchParams: Promise<{
    session_id?: string;
    emergency?: string; urgency?: string;
  }>;
}

export default async function ProvidersPage({ searchParams }: ProvidersPageProps) {
  const { session_id, emergency, urgency } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const emergencyMode = emergency === "1" || urgency === "emergency";

  const [sessionResult, providersResult] = await Promise.all([
    session_id
      ? supabase
          .from("chat_sessions")
          .select("complaint_summary, urgency_level, suggested_service_tags")
          .eq("id", session_id)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from("providers")
      .select("id, name, category, address, services, phone, whatsapp, is_open, latitude, longitude")
      .eq("is_verified", true)
      .order("is_open", { ascending: false }),
  ]);

  const providers: ProviderResultItem[] =
    providersResult.data
      ?.filter((provider) =>
        emergencyMode ? provider.services.includes("emergency_care") : !sessionResult.data?.suggested_service_tags.length || sessionResult.data.suggested_service_tags.some(tag => provider.services.includes(tag)),
      )
      .map((provider) => ({
        id: provider.id,
        name: provider.name,
        category: provider.category,
        address: provider.address,
        services: provider.services,
        phone: provider.phone,
        whatsapp: provider.whatsapp,
        isOpen: provider.is_open,
        latitude: provider.latitude,
        longitude: provider.longitude,
      })) ?? [];

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <PatientTopBar
          title={emergencyMode ? "Emergency care" : "Provider results"}
          subtitle={
            emergencyMode
              ? "Bypass regular matching and move straight to emergency-capable care."
              : "Review care locations after your intake summary is complete."
          }
          backHref="/?mode=chat"
        />
        <PatientProvidersView
          sessionId={session_id}
          emergency={emergencyMode}
          summary={sessionResult.data?.complaint_summary}
          urgency={sessionResult.data?.urgency_level}
          serviceTags={sessionResult.data?.suggested_service_tags ?? []}
          providers={providers}
        />
      </div>
    </PatientPage>
  );
}

import { redirect } from "next/navigation";

import {
  PatientProvidersView,
  type ProviderResultItem,
} from "@/components/patient/PatientProvidersView";
import { asDirectoryArea, directoryAreaLabel, directorySearchText, matchProvider } from "@/lib/provider-directory";
import { createClient } from "@/lib/supabase/server";

interface ProvidersPageProps {
  searchParams: Promise<{
    session_id?: string;
    emergency?: string; urgency?: string; kind?: string; area?: string; q?: string;
  }>;
}

export default async function ProvidersPage({ searchParams }: ProvidersPageProps) {
  const { session_id, emergency, urgency, kind, area, q } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const emergencyMode = emergency === "1" || urgency === "emergency";
  const hospitalOnly = !emergencyMode && kind === "hospital";
  const directoryArea = hospitalOnly ? asDirectoryArea(area) : undefined;

  let providerQuery = supabase
    .from("providers")
    .select("id, name, category, address, services, phone, whatsapp, is_open, latitude, longitude")
    .eq("is_verified", true)
    .order("is_open", { ascending: false });
  if (emergencyMode) providerQuery = providerQuery.contains("services", ["emergency_care"]);
  else if (hospitalOnly) providerQuery = providerQuery.eq("category", "hospital");

  const [sessionResult, providersResult] = await Promise.all([
    session_id
      ? supabase
          .from("chat_sessions")
          .select("complaint_summary, urgency_level, suggested_service_tags")
          .eq("id", session_id)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    providerQuery,
  ]);

  const providers: ProviderResultItem[] =
    providersResult.data
      ?.filter(provider => matchProvider(provider, {
        emergency: emergencyMode, hospitalOnly, area: directoryArea,
        services: sessionResult.data?.suggested_service_tags ?? [],
      }))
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
    <PatientProvidersView
      key={JSON.stringify([session_id, kind, area, q])}
      sessionId={session_id}
      emergency={emergencyMode}
      serviceTags={hospitalOnly ? [] : sessionResult.data?.suggested_service_tags ?? []}
      hospitalOnly={hospitalOnly}
      initialSearch={hospitalOnly ? directorySearchText(q) : undefined}
      area={directoryArea ? directoryAreaLabel(directoryArea) : undefined}
      directoryError={!!providersResult.error}
      providers={providers}
    />
  );
}

import { PatientVoiceHome } from "@/components/patient/PatientVoiceHome";
import { createClient } from "@/lib/supabase/server";

function formatVisitDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function HomePage({searchParams}: {searchParams: Promise<{session_id?:string;mode?:string}>}) {
  const params = await searchParams;
  const initial = {initialSession: params.session_id, startChat: params.mode === "chat"};
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const { count: providerCount } = await supabase
      .from("providers")
      .select("*", { count: "exact", head: true })
      .eq("is_verified", true);

    return (
      <PatientVoiceHome {...initial}
        isAuthenticated={false}
        recentVisits={[]}
        activeAccessCodeCount={0}
        nearbyProviderCount={providerCount ?? 0}
        unreadNotificationCount={0}
        newVisitCount={0}
      />
    );
  }

  const [profileResult, visitsResult, accessCodesResult, providersResult, notificationsResult, visitsCountResult, latestChat] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("visit_records")
        .select("id, diagnosis, assessment, recorded_at")
        .eq("user_id", user.id)
        .order("recorded_at", { ascending: false })
        .limit(3),
      supabase
        .from("access_codes")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_active", true),
      supabase
        .from("providers")
        .select("*", { count: "exact", head: true })
        .eq("is_verified", true),
      supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false),
      supabase
        .from("visit_records")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase.from("chat_sessions").select("id").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    ]);

  const recentVisits =
    visitsResult.data?.map((visit) => ({
      id: visit.id,
      title: visit.diagnosis?.trim() || "Recorded care visit",
      subtitle: visit.assessment?.trim() || "Visit details will appear here once providers record them.",
      detail: formatVisitDate(visit.recorded_at),
    })) ?? [];

  return (
    <PatientVoiceHome {...initial}
      isAuthenticated
      latestSessionId={latestChat.data?.id}
      recentVisits={recentVisits}
      activeAccessCodeCount={accessCodesResult.count ?? 0}
      nearbyProviderCount={providersResult.count ?? 0}
      unreadNotificationCount={notificationsResult.count ?? 0}
      newVisitCount={visitsCountResult.count ?? 0}
      profileName={profileResult.data?.full_name ?? null}
    />
  );
}

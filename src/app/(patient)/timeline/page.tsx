import Link from "next/link";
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

interface TimelineEntry {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  href: string;
}

export default async function TimelinePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [visitsResult, chatsResult] = await Promise.all([
    supabase
      .from("visit_records")
      .select("id, diagnosis, assessment, recorded_at")
      .eq("user_id", user.id),
    supabase
      .from("chat_sessions")
      .select("id, complaint_summary, created_at")
      .eq("user_id", user.id),
  ]);

  const entries: TimelineEntry[] = [
    ...(visitsResult.data?.map((visit) => ({
      href: `/history/${visit.id}`,
      id: `visit-${visit.id}`,
      title: visit.diagnosis || "Visit recorded",
      detail: visit.assessment || "Provider visit event",
      timestamp: visit.recorded_at,
    })) ?? []),
    ...(chatsResult.data?.map((chat) => ({
      href: `/chats/${chat.id}`,
      id: `chat-${chat.id}`,
      title: "Care conversation",
      detail: chat.complaint_summary || "Conversation started.",
      timestamp: chat.created_at,
    })) ?? []),
  ].sort((left, right) => +new Date(right.timestamp) - +new Date(left.timestamp));

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Timeline"
          subtitle="A single chronological view of care threads and visits."
          backHref="/"
        />

        {entries.length > 0 ? (
          <div className="relative space-y-4 pl-6">
            <svg
              className="absolute left-1 top-1 h-[calc(100%-8px)] w-6"
              viewBox="0 0 24 320"
              preserveAspectRatio="none"
            >
              <path className="cr-thread-path" d="M12 0 C6 40, 18 86, 12 144 S6 220, 12 320" />
            </svg>
            {entries.map((entry) => (
              <div key={entry.id} className="relative">
                <span className="absolute -left-[22px] top-5 size-2.5 rounded-full bg-cr-teal" />
                <PatientCard className="p-4">
                  <PatientSectionTitle><Link className="underline" href={entry.href}>{entry.title}</Link></PatientSectionTitle>
                  <p className="mt-2 text-sm leading-6 text-cr-ink-secondary">
                    {entry.detail}
                  </p>
                  <PatientMono className="mt-3 block">
                    {new Date(entry.timestamp).toLocaleString()}
                  </PatientMono>
                </PatientCard>
              </div>
            ))}
          </div>
        ) : (
          <PatientEmpty
            title="No timeline events yet"
            description="Once care threads and recorded visits accumulate, they will line up here in sequence."
          />
        )}
      </div>
    </PatientPage>
  );
}

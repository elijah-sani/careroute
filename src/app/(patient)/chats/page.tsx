import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { ChatHistoryList } from "@/components/patient/ChatHistoryList";
import { chatHistory } from "@/lib/chat-history";

export const metadata = {
  title: "Chat History — CareRoute",
  description: "Browse your past health triage conversations and return to any session.",
};

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function ChatsPage({ searchParams }: PageProps) {
  const { q = "" } = await searchParams;
  
  // NOTE: This uses the user-scoped Supabase client created using the patient's request cookies.
  // This client enforces Supabase Row-Level Security (RLS) policies on all tables, ensuring
  // users cannot select or search messages/sessions that do not belong to them.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const sessionsWithPreviews = await chatHistory(supabase,user.id,q);
  return (
    <main className="min-h-screen bg-cr-canvas">
      <ChatHistoryList key={q} sessions={sessionsWithPreviews} initialQuery={q} />
    </main>
  );
}

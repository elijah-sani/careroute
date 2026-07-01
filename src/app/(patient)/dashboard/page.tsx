import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export default async function PatientDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, profile_complete")
    .eq("id", user.id)
    .maybeSingle();

  const fullName = profile?.full_name?.trim() || "there";
  const profileComplete = profile?.profile_complete ?? false;

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-12">
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-2">
          <p className="text-sm font-medium text-emerald-700">Patient Dashboard</p>
          <h1 className="text-3xl font-semibold text-slate-900">
            Welcome back, {fullName}
          </h1>
          <p className="text-sm text-slate-600">
            Profile status: {profileComplete ? "Complete" : "Incomplete"}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/chat"
            className="inline-flex items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Start New Care Request
          </Link>
          <Link
            href="/profile"
            className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            View Profile
          </Link>
          {!profileComplete ? (
            <Link
              href="/onboarding/profile"
              className="inline-flex items-center justify-center rounded-2xl border border-emerald-200 px-5 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50"
            >
              Complete Health Profile
            </Link>
          ) : null}
        </div>

        <Link
          href="/auth/logout"
          className="inline-flex w-fit items-center justify-center rounded-2xl border border-rose-200 px-5 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
        >
          Logout
        </Link>
      </div>
    </main>
  );
}

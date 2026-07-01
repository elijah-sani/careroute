import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export default async function ProviderDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/provider/login");
  }

  const { data: provider } = await supabase
    .from("providers")
    .select("name, category, is_open")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!provider) {
    redirect("/provider/login");
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-12">
      <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="space-y-2">
          <p className="text-sm font-medium text-emerald-700">Provider Dashboard</p>
          <h1 className="text-3xl font-semibold text-slate-900">
            {provider.name}
          </h1>
          <p className="text-sm text-slate-600">
            Category: {provider.category} | Status:{" "}
            {provider.is_open ? "Open" : "Closed"}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/provider/enter-code"
            className="inline-flex items-center justify-center rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Enter Patient Access Code
          </Link>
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

import Link from "next/link";
import { ClipboardCheck, KeyRound, LogOut, Store } from "lucide-react";
import { redirect } from "next/navigation";

import { ProviderShell } from "@/components/layout/ProviderShell";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Card, CardContent, CardStat } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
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
    .select("name, category, is_open, is_verified")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!provider) {
    redirect("/provider/login");
  }

  return (
    <ProviderShell>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Provider dashboard"
          title={provider.name}
          description="Review patient-approved summaries and return visit notes."
          action={
            <Badge variant={provider.is_open ? "success" : "warning"}>
              {provider.is_open ? "Open" : "Closed"}
            </Badge>
          }
        />

        <div className="grid gap-4 md:grid-cols-3">
          <CardStat label="Category" value={provider.category} />
          <CardStat label="Status" value={provider.is_open ? "Accepting patients" : "Currently closed"} tone={provider.is_open ? "accent" : "default"} />
          <CardStat label="Role" value={provider.is_verified ? "Verified" : "Awaiting verification"} />
        </div>

        <Card className="p-6 sm:p-8">
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="rounded-[24px] bg-panel-alt p-5">
              <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong">
                <KeyRound className="size-5" />
              </div>
              <h2 className="text-lg font-semibold text-foreground">Enter patient access code</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Open the summary a patient has chosen to share with your facility.
              </p>
              <Link href="/provider/enter-code" className={buttonClasses({ className: "mt-5" })}>
                Open code entry
              </Link>
            </div>

            <div className="rounded-[24px] border border-line bg-white p-5">
              <div className="mb-3 flex size-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
                <ClipboardCheck className="size-5" />
              </div>
              <h2 className="text-lg font-semibold text-foreground">Provider workspace</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Review shared handoffs and visits recorded by your facility.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-panel-alt px-4 py-3 text-sm text-muted-foreground">
                <Store className="size-4" />
                <Link href="/provider/history">View visit history</Link>
              </div>
            </div>
          </CardContent>
        </Card>

        <form method="post" action="/auth/logout"><button className={buttonClasses({ variant: "ghost" })}>
          <LogOut className="size-4" />
          Sign out
        </button></form>
      </div>
    </ProviderShell>
  );
}

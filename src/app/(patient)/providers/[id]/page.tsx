import Link from "next/link";
import { Phone, Route, Navigation } from "lucide-react";
import { notFound, redirect } from "next/navigation";

import {
  PatientCard,
  PatientLinkButton,
  PatientMono,
  PatientPage,
  PatientPill,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/server";

interface ProviderDetailsPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function ProviderDetailsPage({
  params,
}: ProviderDetailsPageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: provider } = await supabase
    .from("providers")
    .select("id, name, category, services, address, phone, whatsapp, opening_hours, is_open, latitude, longitude")
    .eq("id", id)
    .eq("is_verified", true)
    .maybeSingle();

  if (!provider) {
    notFound();
  }

  const { data: accessCode } = await supabase
    .from("access_codes")
    .select("id, code, expires_at, is_active")
    .eq("user_id", user.id)
    .eq("provider_id", provider.id)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title={provider.name}
          subtitle={provider.address}
          backHref="/providers"
          trailing={<PatientPill>{provider.category}</PatientPill>}
        />

        <PatientCard className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <PatientPill className={provider.is_open ? "bg-[#eef7f3] text-cr-teal" : ""}>
              {provider.is_open ? "Open now" : "Closed"}
            </PatientPill>
            {provider.services.map((service) => (
              <PatientPill key={service}>{service}</PatientPill>
            ))}
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <PatientSectionTitle>Contact</PatientSectionTitle>
              <p className="text-sm leading-6 text-cr-ink-secondary">{provider.address}</p>
              {provider.phone ? <PatientMono>{provider.phone}</PatientMono> : null}
              {provider.whatsapp ? <PatientMono>{provider.whatsapp}</PatientMono> : null}
            </div>
            <div className="space-y-2">
              <PatientSectionTitle>Opening hours</PatientSectionTitle>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-[16px] bg-cr-sand-light p-4 font-cr-mono text-[12px] text-cr-ink-secondary">
                {JSON.stringify(provider.opening_hours, null, 2)}
              </pre>
            </div>
          </div>
        </PatientCard>

        <PatientCard className="p-5">
          <PatientSectionTitle>Access handoff</PatientSectionTitle>
          {accessCode ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-[16px] bg-cr-sand-light p-4">
              <div>
                <PatientMono className="text-[20px] tracking-[0.28em] text-cr-ink">
                  {accessCode.code}
                </PatientMono>
                <p className="mt-2 text-sm text-cr-ink-secondary">
                  Active handoff code available for this provider.
                </p>
              </div>
              <PatientLinkButton href={`/access-codes/${accessCode.id}`}>
                Open code
              </PatientLinkButton>
            </div>
          ) : (
            <p className="mt-3 text-sm leading-6 text-cr-ink-secondary">
              Access code generation has not been implemented yet. This screen is ready to display one when the backend flow lands.
            </p>
          )}
        </PatientCard>

        <div className="flex flex-wrap gap-3">
          {provider.phone ? (
            <Link
              href={`tel:${provider.phone}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-cr-sand-deep bg-white px-5 text-[14px] font-medium text-cr-ink"
            >
              <Phone className="size-4" />
              Call
            </Link>
          ) : null}
          {(provider.latitude && provider.longitude) ? (
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${provider.latitude},${provider.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[8px] bg-cr-teal px-5 text-[14px] font-medium text-white transition hover:opacity-90 active:scale-95"
            >
              <Navigation className="size-4" />
              Get Directions
            </a>
          ) : null}
          <PatientLinkButton href="/providers" tone="secondary">
            <Route className="size-4" />
            Back to results
          </PatientLinkButton>
        </div>
      </div>
    </PatientPage>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { providerIdentity } from "@/lib/handoff";
import { ProviderShell } from "@/components/layout/ProviderShell";

export default async function Onboarding() {
  const provider = await providerIdentity();
  if (!provider) redirect("/provider/signup");
  return (
    <ProviderShell>
      <section className="care-panel">
        <h1>
          {provider.is_verified ? "Facility verified" : "Facility under review"}
        </h1>
        <p>
          {provider.name} · {provider.address}
        </p>
        <p className="my-4">
          Patient handoffs become available after your facility credentials have
          been verified.
        </p>
        <Link className="underline" href="/provider/profile">
          Review facility details
        </Link>
      </section>
    </ProviderShell>
  );
}

import { redirect } from "next/navigation";
import { providerIdentity } from "@/lib/handoff";
import { ProviderShell } from "@/components/layout/ProviderShell";

export default async function ProviderProfile() {
  const provider = await providerIdentity();
  if (!provider) redirect("/provider/login");
  return (
    <ProviderShell>
      <section className="care-panel">
        <h1>{provider.name}</h1>
        <p>
          {provider.category} ·{" "}
          {provider.is_verified ? "Verified" : "Awaiting verification"}
        </p>
        <h2>Address</h2>
        <p>{provider.address}</p>
        <h2>Contact</h2>
        <p>{provider.phone || "No phone listed"}</p>
        <h2>Directory status</h2>
        <p>{provider.is_open ? "Open" : "Closed"}</p>
      </section>
    </ProviderShell>
  );
}

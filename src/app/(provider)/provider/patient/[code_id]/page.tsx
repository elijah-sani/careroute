import Link from "next/link";
import { notFound } from "next/navigation";
import { openGrant } from "@/lib/handoff";
import { ProviderShell } from "@/components/layout/ProviderShell";

export default async function PatientHandoff({
  params,
}: {
  params: Promise<{ code_id: string }>;
}) {
  const grant = await openGrant((await params).code_id);
  if (!grant) notFound();
  return (
    <ProviderShell>
      <section className="care-panel">
        <h1>Patient handoff</h1>
        <h2>Summary approved by the patient</h2>
        <p className="mb-6 whitespace-pre-wrap">{grant.shared_summary}</p>
        <Link className="care-primary" href={`/provider/record/${grant.id}`}>
          Record this visit
        </Link>
      </section>
    </ProviderShell>
  );
}

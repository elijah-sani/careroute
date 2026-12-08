import { notFound } from "next/navigation";
import { openGrant } from "@/lib/handoff";
import { ProviderShell } from "@/components/layout/ProviderShell";
import { CareForm } from "@/components/CareForm";

export default async function VisitPage({
  params,
}: {
  params: Promise<{ code_id: string }>;
}) {
  const grant = await openGrant((await params).code_id);
  if (!grant) notFound();
  return (
    <ProviderShell>
      <section className="care-panel">
        <h1>Record visit</h1>
        <p>The patient can read this note in their visit history.</p>
        <CareForm
          action="/api/visits/record"
          label="Save visit to patient history"
        >
          <input type="hidden" name="grant_id" value={grant.id} />
          <label>
            Assessment
            <textarea name="assessment" required maxLength={2000} rows={3} />
          </label>
          <label>
            Diagnosis, if established
            <input name="diagnosis" maxLength={1200} />
          </label>
          <label>
            Treatment provided
            <textarea name="treatment" maxLength={1200} />
          </label>
          <label>
            Follow-up instructions
            <textarea name="follow_up" maxLength={1200} />
          </label>
          <fieldset>
            <legend>Prescribed medicine, if applicable</legend>
            <label>
              Medicine name
              <input name="medication" maxLength={1200} />
            </label>
            <label>
              Dose
              <input name="dosage" maxLength={1200} />
            </label>
            <label>
              Frequency
              <input name="frequency" maxLength={1200} />
            </label>
          </fieldset>
        </CareForm>
      </section>
    </ProviderShell>
  );
}

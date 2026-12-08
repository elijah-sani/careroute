import { redirect } from "next/navigation";
import { ProviderShell } from "@/components/layout/ProviderShell";
import { CareForm } from "@/components/CareForm";
import { providerIdentity } from "@/lib/handoff";

export default async function CodeEntry() {
  const provider = await providerIdentity();
  if (!provider) redirect("/provider/login");
  return (
    <ProviderShell>
      <section className="care-panel">
        <h1>Open a patient handoff</h1>
        {provider.is_verified ? (
          <>
            <p>
              Enter the single-use code the patient shared with {provider.name}.
            </p>
            <CareForm
              action="/api/access-codes/validate"
              label="Open shared summary"
            >
              <label>
                Patient access code
                <input name="code" autoComplete="off" required maxLength={19} />
              </label>
            </CareForm>
          </>
        ) : (
          <p>
            Your facility must be verified before it can open patient summaries.
          </p>
        )}
      </section>
    </ProviderShell>
  );
}

interface ProviderPatientPageProps {
  params: Promise<{
    code_id: string;
  }>;
}

export default async function ProviderPatientPage({
  params,
}: ProviderPatientPageProps) {
  const { code_id } = await params;

  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold text-slate-900">
        Provider Patient Context
      </h1>
      <p className="text-sm text-slate-500">Code ID: {code_id}</p>
    </div>
  );
}

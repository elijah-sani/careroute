interface ProviderDetailsPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function ProviderDetailsPage({
  params,
}: ProviderDetailsPageProps) {
  const { id } = await params;

  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold text-slate-900">
        Provider Details
      </h1>
      <p className="text-sm text-slate-500">Provider ID: {id}</p>
    </div>
  );
}

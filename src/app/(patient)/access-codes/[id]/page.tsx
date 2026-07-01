interface AccessCodeDetailsPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function AccessCodeDetailsPage({
  params,
}: AccessCodeDetailsPageProps) {
  const { id } = await params;

  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold text-slate-900">
        Access Code Details
      </h1>
      <p className="text-sm text-slate-500">Access Code ID: {id}</p>
    </div>
  );
}

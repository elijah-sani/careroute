interface VisitHistoryDetailsPageProps {
  params: Promise<{
    visit_id: string;
  }>;
}

export default async function VisitHistoryDetailsPage({
  params,
}: VisitHistoryDetailsPageProps) {
  const { visit_id } = await params;

  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold text-slate-900">
        Visit History Details
      </h1>
      <p className="text-sm text-slate-500">Visit ID: {visit_id}</p>
    </div>
  );
}

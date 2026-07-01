interface ProvidersPageProps {
  searchParams: Promise<{
    session_id?: string;
  }>;
}

export default async function ProvidersPage({ searchParams }: ProvidersPageProps) {
  const { session_id } = await searchParams;

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-6 py-12">
      <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-3xl font-semibold text-slate-900">Provider Results</h1>
        <p className="text-sm text-slate-600">
          Session ID: {session_id || "No session provided"}
        </p>
        <p className="text-sm text-slate-700">
          Provider matching will be built next.
        </p>
      </div>
    </main>
  );
}

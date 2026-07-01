interface SessionChatPageProps {
  params: Promise<{
    session_id: string;
  }>;
}

export default async function SessionChatPage({
  params,
}: SessionChatPageProps) {
  const { session_id } = await params;

  return (
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold text-slate-900">
        AI Health Chat Session
      </h1>
      <p className="text-sm text-slate-500">Session ID: {session_id}</p>
    </div>
  );
}

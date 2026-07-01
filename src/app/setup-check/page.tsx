"use client";

import { useEffect, useState } from "react";

interface HealthResponse {
  status: string;
  environment: string;
  env: Record<string, boolean>;
  supabase: {
    connected: boolean;
    providerCount: number;
    error?: string;
  };
  timestamp: string;
}

interface AiHealthResponse {
  status: string;
  google: {
    configured: boolean;
    connected: boolean;
    model: string;
    error?: string;
  };
  groq: {
    configured: boolean;
    connected: boolean;
    model: string;
    error?: string;
  };
  timestamp: string;
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
        ok
          ? "bg-emerald-100 text-emerald-700"
          : "bg-rose-100 text-rose-700"
      }`}
    >
      {label}
    </span>
  );
}

function InfoCard({
  title,
  children,
}: Readonly<{
  title: string;
  children: React.ReactNode;
}>) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-slate-900">{title}</h2>
      <div className="mt-4 space-y-3 text-sm text-slate-600">{children}</div>
    </section>
  );
}

async function fetchJson<T>(path: string) {
  const response = await fetch(path, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Request failed for ${path} with status ${response.status}.`);
  }

  return (await response.json()) as T;
}

export default function SetupCheckPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [aiHealth, setAiHealth] = useState<AiHealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function load() {
      try {
        const [healthResponse, aiHealthResponse] = await Promise.all([
          fetchJson<HealthResponse>("/api/health"),
          fetchJson<AiHealthResponse>("/api/ai/health"),
        ]);

        if (!isMounted) {
          return;
        }

        setHealth(healthResponse);
        setAiHealth(aiHealthResponse);
      } catch (caughtError) {
        if (!isMounted) {
          return;
        }

        setError(
          caughtError instanceof Error
            ? caughtError.message
            : "Failed to load setup checks.",
        );
      }
    }

    void load();

    return () => {
      isMounted = false;
    };
  }, []);

  if (error) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-10">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-700">
          {error}
        </div>
      </main>
    );
  }

  if (!health || !aiHealth) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-4xl px-6 py-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-600 shadow-sm">
          Loading setup checks...
        </div>
      </main>
    );
  }

  const envEntries = Object.entries(health.env);

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-10">
      <div className="mb-8 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          Setup Check
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">
          Internal development status for CareRoute environment, Supabase
          connectivity, and AI provider readiness.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <InfoCard title="Environment">
          <div className="flex items-center justify-between gap-3">
            <span>App Environment</span>
            <StatusBadge ok={health.status === "ok"} label={health.environment} />
          </div>
          <div className="space-y-2">
            {envEntries.map(([name, present]) => (
              <div
                key={name}
                className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2"
              >
                <span className="font-mono text-xs text-slate-700">{name}</span>
                <StatusBadge ok={present} label={present ? "Present" : "Missing"} />
              </div>
            ))}
          </div>
        </InfoCard>

        <InfoCard title="Supabase Connection">
          <div className="flex items-center justify-between gap-3">
            <span>Admin Connection</span>
            <StatusBadge
              ok={health.supabase.connected}
              label={health.supabase.connected ? "Connected" : "Failed"}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Provider Count</span>
            <span className="text-lg font-semibold text-slate-900">
              {health.supabase.providerCount}
            </span>
          </div>
          {health.supabase.error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-rose-700">
              {health.supabase.error}
            </p>
          ) : null}
          <p className="text-xs text-slate-500">
            Checked at {new Date(health.timestamp).toLocaleString()}
          </p>
        </InfoCard>

        <InfoCard title="Google / Gemma Status">
          <div className="flex items-center justify-between gap-3">
            <span>Configured</span>
            <StatusBadge
              ok={aiHealth.google.configured}
              label={aiHealth.google.configured ? "Yes" : "No"}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Connection</span>
            <StatusBadge
              ok={aiHealth.google.connected}
              label={aiHealth.google.connected ? "Connected" : "Failed"}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Model</span>
            <span className="font-mono text-xs text-slate-700">
              {aiHealth.google.model}
            </span>
          </div>
          {aiHealth.google.error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-rose-700">
              {aiHealth.google.error}
            </p>
          ) : null}
        </InfoCard>

        <InfoCard title="Groq Status">
          <div className="flex items-center justify-between gap-3">
            <span>Configured</span>
            <StatusBadge
              ok={aiHealth.groq.configured}
              label={aiHealth.groq.configured ? "Yes" : "No"}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Connection</span>
            <StatusBadge
              ok={aiHealth.groq.connected}
              label={aiHealth.groq.connected ? "Connected" : "Failed"}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Model</span>
            <span className="font-mono text-xs text-slate-700">
              {aiHealth.groq.model}
            </span>
          </div>
          {aiHealth.groq.error ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-rose-700">
              {aiHealth.groq.error}
            </p>
          ) : null}
          <p className="text-xs text-slate-500">
            Checked at {new Date(aiHealth.timestamp).toLocaleString()}
          </p>
        </InfoCard>
      </div>
    </main>
  );
}

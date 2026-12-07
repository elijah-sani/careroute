"use client";

import { useEffect, useState } from "react";

import { ProviderShell } from "@/components/layout/ProviderShell";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { LoadingDots } from "@/components/ui/LoadingDots";
import { PageHeader } from "@/components/ui/PageHeader";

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
  return <Badge variant={ok ? "success" : "danger"}>{label}</Badge>;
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
      <ProviderShell title="CareRoute Setup" subtitle="Diagnostics">
        <Alert variant="danger">{error}</Alert>
      </ProviderShell>
    );
  }

  if (!health || !aiHealth) {
    return (
      <ProviderShell title="CareRoute Setup" subtitle="Diagnostics">
        <Card className="p-6">
          <LoadingDots label="Loading setup checks" />
        </Card>
      </ProviderShell>
    );
  }

  const envEntries = Object.entries(health.env);

  return (
    <ProviderShell title="CareRoute Setup" subtitle="Diagnostics">
      <div className="space-y-6">
        <PageHeader
          eyebrow="Internal status"
          title="Setup check"
          description="Development status for environment variables, Supabase connectivity, and AI provider readiness."
        />

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Card className="p-5">
            <CardHeader>
              <CardTitle>Environment</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">App environment</span>
                <StatusBadge ok={health.status === "ok"} label={health.environment} />
              </div>
              <div className="space-y-2">
                {envEntries.map(([name, present]) => (
                  <div
                    key={name}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-panel-alt px-3 py-3"
                  >
                    <span className="font-mono text-xs text-foreground">{name}</span>
                    <StatusBadge ok={present} label={present ? "Present" : "Missing"} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="p-5">
            <CardHeader>
              <CardTitle>Supabase connection</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Admin connection</span>
                <StatusBadge
                  ok={health.supabase.connected}
                  label={health.supabase.connected ? "Connected" : "Failed"}
                />
              </div>
              <div className="rounded-2xl bg-panel-alt px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Provider count
                </p>
                <p className="mt-2 text-2xl font-semibold text-foreground">
                  {health.supabase.providerCount}
                </p>
              </div>
              {health.supabase.error ? (
                <Alert variant="danger">{health.supabase.error}</Alert>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Checked at {new Date(health.timestamp).toLocaleString()}
              </p>
            </CardContent>
          </Card>

          <Card className="p-5">
            <CardHeader>
              <CardTitle>Google / Gemma</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Configured</span>
                <StatusBadge
                  ok={aiHealth.google.configured}
                  label={aiHealth.google.configured ? "Yes" : "No"}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Connection</span>
                <StatusBadge
                  ok={aiHealth.google.connected}
                  label={aiHealth.google.connected ? "Connected" : "Failed"}
                />
              </div>
              <div className="rounded-2xl bg-panel-alt px-4 py-3 font-mono text-xs text-foreground">
                {aiHealth.google.model}
              </div>
              {aiHealth.google.error ? (
                <Alert variant="danger">{aiHealth.google.error}</Alert>
              ) : null}
            </CardContent>
          </Card>

          <Card className="p-5 md:col-span-2 xl:col-span-1">
            <CardHeader>
              <CardTitle>Groq</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Configured</span>
                <StatusBadge
                  ok={aiHealth.groq.configured}
                  label={aiHealth.groq.configured ? "Yes" : "No"}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Connection</span>
                <StatusBadge
                  ok={aiHealth.groq.connected}
                  label={aiHealth.groq.connected ? "Connected" : "Failed"}
                />
              </div>
              <div className="rounded-2xl bg-panel-alt px-4 py-3 font-mono text-xs text-foreground">
                {aiHealth.groq.model}
              </div>
              {aiHealth.groq.error ? (
                <Alert variant="danger">{aiHealth.groq.error}</Alert>
              ) : null}
              <p className="text-xs text-muted-foreground">
                Checked at {new Date(aiHealth.timestamp).toLocaleString()}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </ProviderShell>
  );
}

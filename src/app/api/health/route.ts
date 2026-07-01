import { NextResponse } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";

interface ProviderCountQuery {
  from: (table: string) => {
    select: (
      columns: string,
      options: { count: "exact"; head: true },
    ) => Promise<{
      count: number | null;
      error: {
        message: string;
      } | null;
    }>;
  };
}

function hasEnvValue(value: string | undefined) {
  return Boolean(value && value.trim().length > 0);
}

export async function GET() {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: hasEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: hasEnvValue(
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
    SUPABASE_SERVICE_ROLE_KEY: hasEnvValue(
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    ),
    GOOGLE_API_KEY: hasEnvValue(process.env.GOOGLE_API_KEY),
    GOOGLE_MODEL: hasEnvValue(process.env.GOOGLE_MODEL),
    GROQ_API_KEY: hasEnvValue(process.env.GROQ_API_KEY),
    GROQ_SMALL_MODEL: hasEnvValue(process.env.GROQ_SMALL_MODEL),
  };

  let connected = false;
  let providerCount = 0;
  let error: string | undefined;

  try {
    const supabase = createAdminClient() as unknown as ProviderCountQuery;
    const result = await supabase
      .from("providers")
      .select("*", { count: "exact", head: true });

    if (result.error) {
      error = result.error.message;
    } else {
      connected = true;
      providerCount = result.count ?? 0;
    }
  } catch (caughtError) {
    error =
      caughtError instanceof Error
        ? caughtError.message
        : "Unknown Supabase connection error.";
  }

  return NextResponse.json({
    status: "ok",
    environment: process.env.APP_ENV || "development",
    env,
    supabase: {
      connected,
      providerCount,
      ...(error ? { error } : {}),
    },
    timestamp: new Date().toISOString(),
  });
}

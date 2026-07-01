import { NextResponse } from "next/server";

import {
  callGemma,
  extractGoogleText,
  getGoogleModel,
} from "@/lib/ai/google";
import { callGroqSmallModel, getGroqSmallModel } from "@/lib/ai/groq";

const GOOGLE_TEST_PROMPT =
  'Reply with only this JSON: {"status":"ok","provider":"google"}';
const GROQ_TEST_PROMPT =
  'Reply with only this JSON: {"status":"ok","provider":"groq"}';

function hasEnvValue(value: string | undefined) {
  return Boolean(value && value.trim().length > 0);
}

function parseJsonObject(text: string) {
  try {
    return JSON.parse(text) as {
      provider?: string;
      status?: string;
    };
  } catch {
    return null;
  }
}

export async function GET() {
  const googleConfigured = hasEnvValue(process.env.GOOGLE_API_KEY);
  const groqConfigured = hasEnvValue(process.env.GROQ_API_KEY);

  let googleConnected = false;
  let groqConnected = false;
  let googleError: string | undefined;
  let groqError: string | undefined;

  if (googleConfigured) {
    try {
      const response = await callGemma(GOOGLE_TEST_PROMPT);
      const rawText = extractGoogleText(response);
      const payload = parseJsonObject(rawText);

      if (payload?.status === "ok" && payload.provider === "google") {
        googleConnected = true;
      } else {
        googleError = rawText || "Google AI returned an unexpected response.";
      }
    } catch (caughtError) {
      googleError =
        caughtError instanceof Error
          ? caughtError.message
          : "Unknown Google AI connection error.";
    }
  }

  if (groqConfigured) {
    try {
      const response = await callGroqSmallModel(GROQ_TEST_PROMPT);
      const rawText = response.choices[0]?.message?.content?.trim() ?? "";
      const payload = parseJsonObject(rawText);

      if (payload?.status === "ok" && payload.provider === "groq") {
        groqConnected = true;
      } else {
        groqError = rawText || "Groq returned an unexpected response.";
      }
    } catch (caughtError) {
      groqError =
        caughtError instanceof Error
          ? caughtError.message
          : "Unknown Groq connection error.";
    }
  }

  return NextResponse.json({
    status: "ok",
    google: {
      configured: googleConfigured,
      connected: googleConnected,
      model: getGoogleModel(),
      ...(googleError ? { error: googleError } : {}),
    },
    groq: {
      configured: groqConfigured,
      connected: groqConnected,
      model: getGroqSmallModel(),
      ...(groqError ? { error: groqError } : {}),
    },
    timestamp: new Date().toISOString(),
  });
}

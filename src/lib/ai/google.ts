import { GoogleGenAI } from "@google/genai";

const DEFAULT_GOOGLE_MODEL = "gemma-4-31b-it";

export function getGoogleModel() {
  return process.env.GOOGLE_MODEL || DEFAULT_GOOGLE_MODEL;
}

export function getGoogleClient() {
  const apiKey = process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    throw new Error("Missing GOOGLE_API_KEY.");
  }

  return new GoogleGenAI({ apiKey });
}

export async function callGemma(prompt: string) {
  const client = getGoogleClient();

  return client.models.generateContent({
    model: getGoogleModel(),
    contents: prompt,
  });
}

export function extractGoogleText(response: { text?: string | null }) {
  return response.text?.trim() ?? "";
}

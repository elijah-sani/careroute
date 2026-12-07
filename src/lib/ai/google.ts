import { GoogleGenAI } from "@google/genai";
import type { Tool, Content } from "@google/genai";

const DEFAULT_GOOGLE_MODEL = "gemma-4-31b-it";

export function getGoogleModel() {
  return process.env.GOOGLE_MODEL || DEFAULT_GOOGLE_MODEL;
}

export function getGoogleClient() {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error("Missing GOOGLE_API_KEY.");
  return new GoogleGenAI({ apiKey });
}

/**
 * Simple single-turn text call. Used for safety classifier and title generation.
 */
export async function callGemmaText(prompt: string): Promise<string> {
  const client = getGoogleClient();
  const response = await client.models.generateContent({
    model: getGoogleModel(),
    contents: prompt,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parts = (response as any).candidates?.[0]?.content?.parts ?? [];
  const textParts: string[] = [];
  for (const part of parts) {
    if (part.text && (part as any).thought !== true) {
      textParts.push(part.text.trim());
    }
  }
  return textParts.join("\n").trim();
}
 
/**
 * Multi-turn conversation call with native function-calling tools.
 */
export async function callGemmaWithTools(
  systemInstruction: string,
  history: Content[],
  tools: Tool[]
) {
  const client = getGoogleClient();

  // Use `as any` to work around SDK version differences in parameter shapes
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (client.models as any).generateContent({
    model: getGoogleModel(),
    contents: history,
    tools,
    config: {
      systemInstruction,
    },
  });
}

/**
 * Extract plain text from a Gemma response.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractConversationalText(response: any): string {
  const candidates = response?.candidates ?? [];
  const textParts: string[] = [];
  for (const candidate of candidates) {
    for (const part of candidate.content?.parts ?? []) {
      if (part.text && part.thought !== true) {
        textParts.push(part.text.trim());
      }
    }
  }
  return textParts.join("\n").trim();
}

/**
 * Extract function calls from a Gemma response.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractFunctionCalls(response: any): Array<{ id: string; name: string; args: Record<string, unknown> }> {
  const calls: Array<{ id: string; name: string; args: Record<string, unknown> }> = [];
  for (const candidate of response?.candidates ?? []) {
    for (const part of candidate.content?.parts ?? []) {
      if (part.functionCall) {
        calls.push({
          id: part.functionCall.id ?? `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: part.functionCall.name,
          args: (part.functionCall.args as Record<string, unknown>) ?? {},
        });
      }
    }
  }
  return calls;
}

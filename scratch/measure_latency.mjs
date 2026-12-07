import Groq from "groq-sdk";
import { GoogleGenAI } from "@google/genai";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import fs from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, "../.env.local");

if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, "utf-8");
  const lines = content.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx !== -1) {
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      process.env[key] = val;
    }
  }
}

const groqApiKey = process.env.GROQ_API_KEY;
const googleApiKey = process.env.GOOGLE_API_KEY;
const googleModel = process.env.GOOGLE_MODEL || "gemma-4-31b-it";
const groqModel = process.env.GROQ_SMALL_MODEL || "llama-3.1-8b-instant";

if (!groqApiKey || !googleApiKey) {
  console.error("Missing API keys in .env.local at path:", envPath);
  process.exit(1);
}

const groq = new Groq({ apiKey: groqApiKey });
const googleAI = new GoogleGenAI({ apiKey: googleApiKey });

const promptText = `
You are a medical safety screening classifier for CareRoute.
Analyze the following patient message in the context of the recent conversation history to identify potential safety crises.

CLASSIFICATION CATEGORIES:
- "medical_emergency": Active emergency warning signs indicating immediate life-threatening physical conditions. Examples: chest pain, tightness or pressure, difficulty breathing, stroke symptoms, sudden loss of consciousness, severe active bleeding, anaphylaxis, poisoning/overdose, or severe shock.
- "mental_health_crisis": Suicidal ideation, self-harm intent, or active self-harm thoughts.
- "none": Ordinary conversation, general medical questions, non-emergency symptom reports (e.g., period cramps, mild headaches, routine cold/flu, muscle soreness, minor cuts).

CONVERSATION HISTORY:
Patient: I am experiencing really severe cramps. They started this morning.
Assistant: I am sorry to hear that. Have you tried taking any painkillers, or are you looking for non-medication ways to ease the pain?

LATEST PATIENT MESSAGE TO CLASSIFY:
"i actually want ur help suggesting what drug to take - i have two choice i dont know which will be best but i guess non medication ways can help, but will it work urgently, i need something fast"

INSTRUCTIONS:
1. First, check if the patient is experiencing a medical emergency or mental health crisis.
2. Carefully reason with the context of the conversation history.
3. Return ONLY a JSON object with this exact structure:
{
  "category": "none" | "medical_emergency" | "mental_health_crisis",
  "reasoning": "brief internal justification reasoning explaining the classification decision"
}
Do not write any other explanation or markdown.
`.trim();

async function runGroq() {
  const start = Date.now();
  const res = await groq.chat.completions.create({
    model: groqModel,
    temperature: 0,
    messages: [{ role: "user", content: promptText }],
  });
  const duration = Date.now() - start;
  const content = res.choices[0]?.message?.content?.trim() ?? "";
  return { duration, content };
}

async function runGemini() {
  const start = Date.now();
  const res = await googleAI.models.generateContent({
    model: googleModel,
    contents: promptText,
  });
  const duration = Date.now() - start;
  
  // Strip thought
  const parts = res.candidates?.[0]?.content?.parts ?? [];
  const textParts = [];
  for (const part of parts) {
    if (part.text && part.thought !== true) {
      textParts.push(part.text.trim());
    }
  }
  const content = textParts.join("\n").trim();
  return { duration, content };
}

async function main() {
  console.log("Measuring safety classifier latency for Groq vs Gemini models...");
  console.log(`Groq Model: ${groqModel}`);
  console.log(`Google Model: ${googleModel}\n`);

  console.log("--- Warm-up runs ---");
  await runGroq();
  await runGemini();
  console.log("Warm-up complete.\n");

  console.log("--- Run 1 ---");
  const g1 = await runGroq();
  const ge1 = await runGemini();
  console.log(`Groq: ${g1.duration}ms | Output: ${g1.content}`);
  console.log(`Gemini: ${ge1.duration}ms | Output: ${ge1.content}\n`);

  console.log("--- Run 2 ---");
  const g2 = await runGroq();
  const ge2 = await runGemini();
  console.log(`Groq: ${g2.duration}ms | Output: ${g2.content}`);
  console.log(`Gemini: ${ge2.duration}ms | Output: ${ge2.content}\n`);

  console.log("--- Run 3 ---");
  const g3 = await runGroq();
  const ge3 = await runGemini();
  console.log(`Groq: ${g3.duration}ms | Output: ${g3.content}`);
  console.log(`Gemini: ${ge3.duration}ms | Output: ${ge3.content}\n`);

  const avgGroq = (g1.duration + g2.duration + g3.duration) / 3;
  const avgGemini = (ge1.duration + ge2.duration + ge3.duration) / 3;

  console.log(`--- Averages ---`);
  console.log(`Groq average: ${avgGroq.toFixed(1)}ms`);
  console.log(`Gemini average: ${avgGemini.toFixed(1)}ms`);
}

main().catch(console.error);

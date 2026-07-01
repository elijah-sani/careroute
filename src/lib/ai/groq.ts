import Groq from "groq-sdk";

// Groq is only for lightweight background tasks, never health urgency decisions.
export function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY.");
  }

  return new Groq({ apiKey });
}

export function getGroqSmallModel() {
  return process.env.GROQ_SMALL_MODEL || "llama-3.1-8b-instant";
}

export async function callGroqSmallModel(prompt: string) {
  const client = getGroqClient();

  return client.chat.completions.create({
    model: getGroqSmallModel(),
    temperature: 0,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  });
}

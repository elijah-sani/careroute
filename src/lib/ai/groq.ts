import Groq from "groq-sdk";

export const chatModel = "openai/gpt-oss-20b";
export const visionModel = "qwen/qwen3.8-27b";

export function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error("Groq has not been configured.");
  return new Groq({
    apiKey,
    baseURL: "https://api.groq.com/openai/v1",
    timeout: 25000,
    maxRetries: 0,
  });
}

export async function groqText(instruction: string, input: string) {
  const result = await getGroqClient().chat.completions.create({
    model: chatModel,
    max_completion_tokens: 900,
    messages: [
      { role: "system", content: instruction },
      { role: "user", content: input },
    ],
  });
  const content = result.choices[0]?.message.content?.trim();
  if (!content) throw new Error("Groq returned an empty response.");
  return content;
}

import assert from "node:assert/strict";
import test from "node:test";
import { getGroqClient } from "../src/lib/ai/groq.ts";

test("CareRoute uses Groq's chat and transcription endpoints without duplicating the API prefix", async () => {
  const previous = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "synthetic-test-key";
  try {
    const client = getGroqClient();
    const requests = [];
    client.fetch = async (url) => {
      requests.push(String(url));
      const body = String(url).endsWith("/transcriptions")
        ? { text: "Synthetic recording." }
        : { choices: [{ message: { content: "Synthetic reply." } }] };
      return Response.json(body);
    };

    const chat = await client.chat.completions.create({
      model: "openai/gpt-oss-20b",
      messages: [{ role: "user", content: "Synthetic test." }],
    });
    const speech = await client.audio.transcriptions.create({
      model: "whisper-large-v3-turbo",
      file: new File(["synthetic"], "test.webm", { type: "audio/webm" }),
    });
    assert.equal(chat.choices[0].message.content, "Synthetic reply.");
    assert.equal(speech.text, "Synthetic recording.");
    assert.deepEqual(requests, [
      "https://api.groq.com/openai/v1/chat/completions",
      "https://api.groq.com/openai/v1/audio/transcriptions",
    ]);
  } finally {
    if (previous === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = previous;
  }
});

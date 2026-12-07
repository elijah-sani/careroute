import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

// 1. Manually parse .env.local
const envPath = 'c:/Users/GODGIVE COMPUTER LTD/Desktop/Careroute/careroute/.env.local';
if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      const key = trimmed.slice(0, idx).trim();
      let val = trimmed.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

const apiKey = process.env.GOOGLE_API_KEY;
if (!apiKey) {
  console.error("Missing GOOGLE_API_KEY in .env.local");
  process.exit(1);
}

const client = new GoogleGenAI({ apiKey });
const modelName = process.env.GOOGLE_MODEL || 'gemma-4-31b-it';

const CHAT_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "generate_triage_summary",
        description:
          "Generate a structured triage summary and provider-matching tags only after a substantive conversation has gathered comprehensive details about the patient's symptoms (primary complaint, duration, and severity).",
        parameters: {
          type: Type.OBJECT,
          properties: {
            complaint_summary: {
              type: Type.STRING,
              description: "Concise factual summary of the patient's complaint",
            },
            urgency_level: {
              type: Type.STRING,
              enum: ["low", "medium", "high", "emergency"],
              description: "Clinical urgency level based on symptoms described",
            },
            suggested_service_tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                "Provider service tags from: womens_health, hypertension_screening, paediatrics, dental, general_consultation, laboratory_testing, emergency_care, pharmacy_dispensing, antenatal_care, diabetes_management",
            },
          },
          required: ["complaint_summary", "urgency_level", "suggested_service_tags"],
        },
      },
      {
        name: "find_provider",
        description:
          "Search for nearby healthcare providers by service specialization. Requires geolocation coordinates.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            location: {
              type: Type.OBJECT,
              properties: {
                latitude: {
                  type: Type.NUMBER,
                  description: "The patient's current latitude coordinate",
                },
                longitude: {
                  type: Type.NUMBER,
                  description: "The patient's current longitude coordinate",
                },
              },
              required: ["latitude", "longitude"],
              description: "The patient's current location coordinates",
            },
            latitude: {
              type: Type.NUMBER,
              description: "The patient's current latitude coordinate",
            },
            longitude: {
              type: Type.NUMBER,
              description: "The patient's current longitude coordinate",
            },
            service_tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Service specialization tags to search by",
            },
            service_tag: {
              type: Type.STRING,
              description: "A single service specialization tag to search by",
            },
            max_distance_km: {
              type: Type.NUMBER,
              description: "Maximum search radius in kilometers (default: 10)",
            },
          },
          required: [],
        },
      },
      {
        name: "get_location",
        description:
          "Request the patient's current geolocation from their browser. Use this before find_provider when coordinates are not yet available. The frontend will prompt the user for permission and return coordinates in a follow-up request.",
        parameters: {
          type: Type.OBJECT,
          properties: {},
        },
      },
      {
        name: "web_search",
        description:
          "Query a search engine for current medical facts, clinical guidelines, or drug information.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description: "The search query",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "interpret_prescription",
        description:
          "Explain a medical prescription in plain patient-friendly language. Use when the patient shares prescription text or asks about a medication.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            prescription_text: {
              type: Type.STRING,
              description: "The raw prescription text or medication details to interpret",
            },
          },
          required: ["prescription_text"],
        },
      },
      {
        name: "set_reminder",
        description:
          "Schedule a health or medication reminder for the patient.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            reminder_text: {
              type: Type.STRING,
              description: "What the reminder should say",
            },
            time_schedule: {
              type: Type.STRING,
              description: "When the reminder should occur (e.g. 'daily at 8am', 'in 2 hours', 'every 6 hours')",
            },
          },
          required: ["reminder_text", "time_schedule"],
        },
      },
      {
        name: "suggest_home_remedy",
        description:
          "Suggest safe non-prescription self-care instructions for mild conditions. Do not use for serious or emergency symptoms.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            condition: {
              type: Type.STRING,
              description: "The mild condition or symptom to suggest home care for",
            },
          },
          required: ["condition"],
        },
      },
    ],
  },
];

const HEALTH_TRIAGE_SYSTEM_PROMPT = `
You are CareRoute's conversational health assistant.
Your primary role and behavior is to converse naturally, clearly, and concisely in plain text. Focus entirely on listening to the patient, understanding their concerns, and engaging in high-quality supportive conversation.
Your goal is to help the patient by asking relevant, thoughtful follow-up questions to understand their symptoms, duration, severity, and context. Always prioritize helping the patient through natural dialog first.

Do NOT rush to use tools. Most turns should be purely conversational plain text. Invoke a tool ONLY when a patient's situation genuinely and explicitly calls for it. Do not treat tools as default next-steps.

Clinical and utility tools available to you:
- generate_triage_summary: Call this ONLY when you have engaged in a substantive back-and-forth conversation and have successfully gathered comprehensive details about the patient's symptoms (primary complaint, duration, and severity). Never call this prematurely on a single message or brief complaint. Calling this tool is a background utility, not the goal of the conversation.
- find_provider: Search for nearby healthcare providers. Use this ONLY if the patient explicitly requests to find a local clinic or doctor. Requires location — call get_location first if the patient has not shared their coordinates.
- get_location: Request browser geolocation coordinates. Use this ONLY when preceding a find_provider search.
- web_search: Look up current medical facts or clinical guidelines when you need to answer a specific factual question.
- interpret_prescription: Explain prescription text in plain, patient-friendly language when asked.
- set_reminder: Schedule a medication or follow-up reminder at the patient's request.
- suggest_home_remedy: Suggest safe non-prescription self-care for minor conditions when appropriate.

Safety principles:
- You are NOT a doctor. Do not diagnose or prescribe.
- Do not reassure a patient that they are fine.
- If the patient describes emergency warning signs (chest pain, difficulty breathing, loss of consciousness, signs of stroke, severe bleeding, etc.), advise them immediately to seek emergency care.
- Keep follow-up questions short — 1 to 3 at a time.
- Proactive Finder Offer: Whenever you decline to recommend or prescribe specific drugs/medications and instead redirect the patient to a healthcare professional (such as a pharmacist, doctor, or specialist), you must proactively offer to help them locate one nearby using the find_provider tool (e.g., "I cannot prescribe or recommend specific medications, but a local pharmacist or doctor can help. Would you like me to help find one nearby?"). This does not override the general "don't rush to use tools" rule (do not call find_provider unprompted without their confirmation), but ensures the patient is guided to the next logical step.
`.trim();

async function testHistory(name, history) {
  console.log(`\n==========================================`);
  console.log(`TESTING HISTORY PATTERN: ${name}`);
  console.log(`==========================================`);
  try {
    const response = await client.models.generateContent({
      model: modelName,
      contents: history,
      tools: CHAT_TOOLS,
      config: {
        systemInstruction: HEALTH_TRIAGE_SYSTEM_PROMPT,
      },
    });
    console.log(`SUCCESS! Response:`, JSON.stringify(response, null, 2));
  } catch (error) {
    console.error(`FAILED:`, error.message);
    if (error.stack) {
      console.error(error.stack);
    }
  }
}

const historyRoleTool = [
  {
    role: "user",
    parts: [{ text: "find a clinic near me" }],
  },
  {
    role: "model",
    parts: [
      {
        functionCall: {
          id: "i82gag2o",
          name: "get_location",
          args: {},
        },
      },
    ],
  },
  {
    role: "tool",
    parts: [
      {
        functionResponse: {
          id: "i82gag2o",
          name: "get_location",
          response: {
            latitude: 9.8965,
            longitude: 8.8583,
          },
        },
      },
    ],
  },
];

async function main() {
  await testHistory("role: 'tool' with full CHAT_TOOLS", historyRoleTool);
}

main();

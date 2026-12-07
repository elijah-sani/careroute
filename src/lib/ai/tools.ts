import { Type } from "@google/genai";
import type { Tool } from "@google/genai";

/**
 * Tool declarations for CareRoute's conversational Gemma 4 model.
 * Native function-calling format for Google GenAI SDK.
 */
export const CHAT_TOOLS: Tool[] = [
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

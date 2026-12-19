import type { ChatCompletionTool } from "groq-sdk/resources/chat/completions";
import { SERVICE_TAGS } from "@/constants/service-tags";

function tool(
  name: string,
  description: string,
  properties: Record<string, unknown> = {},
  required: string[] = [],
): ChatCompletionTool {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: {
        type: "object",
        properties,
        required,
        additionalProperties: false,
      },
    },
  };
}

const serviceTags = {
  type: "array",
  items: { type: "string", enum: [...SERVICE_TAGS] },
  maxItems: 5,
};
export const CHAT_TOOLS = [
  tool(
    "generate_triage_summary",
    "Draft a patient-reported summary for their review. Only record what the patient has reported. Use relevant directory service tags.",
    {
      complaint_summary: { type: "string" },
      suggested_service_tags: serviceTags,
    },
    ["complaint_summary", "suggested_service_tags"],
  ),
  tool(
    "find_provider",
    "Find verified providers when the latest patient message requests a provider search or clearly continues one. Do not use for a new symptom question after a directory result.",
    { service_tags: serviceTags },
  ),
  tool(
    "get_location",
    "Offer the map's device-location control when the latest patient message asks about finding nearby care or clearly continues that search. Coordinates stay in the browser.",
  ),
  tool(
    "web_search",
    "Search trusted sources for general patient information. Use a topic without identifiers or personal details.",
    {
      topic: {
        type: "string",
        enum: ["medicine labels", "self care", "care navigation"],
      },
    },
    ["topic"],
  ),
  tool(
    "interpret_prescription",
    "Explain the wording of a prescription already supplied by the patient. Never change a medicine or dose.",
  ),
  tool(
    "set_reminder",
    "Save an in-app reminder when the patient requests it and specifies a schedule.",
    {
      reminder_text: { type: "string" },
      time_schedule: { type: "string" },
    },
    ["reminder_text", "time_schedule"],
  ),
  tool(
    "suggest_home_remedy",
    "Open a trusted self-care reference for the patient.",
  ),
];

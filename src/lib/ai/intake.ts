import { z } from "zod";
import type { ChatCompletionMessageParam } from "groq-sdk/resources/chat/completions";
import { chatModel, visionModel, getGroqClient, groqText } from "./groq";
import { CHAT_TOOLS } from "./tools";
import {
  HEALTH_TRIAGE_SYSTEM_PROMPT,
  SAFETY_CLASSIFIER_PROMPT,
} from "./prompts";
import { safetyCheckResponseSchema } from "./schemas";
import { EMERGENCY_KEYWORDS } from "@/constants/emergency-keywords";
import { createClient } from "@/lib/supabase/server";
import { hospitalSearch, directoryAreaLabel } from "@/lib/provider-directory";
import { SERVICE_TAGS } from "@/constants/service-tags";

type History = { role: "user" | "assistant"; content: string }[];
export type IntakeResult = {
  content: string;
  category?: "medical_emergency" | "mental_health_crisis";
  summary?: string;
  tags?: string[];
  reminder?: { text: string; schedule: string };
  directory?: boolean;
  links?: { title: string; url: string }[];
};

export async function respond(
  history: History,
  message: string,
  photos: File[],
  signal: AbortSignal,
): Promise<IntakeResult> {
  const context = JSON.stringify([
    ...history.slice(-8),
    { role: "user", content: message },
  ]);
  const urgent = EMERGENCY_KEYWORDS.find((word) =>
    message.toLowerCase().includes(word),
  );
  const category = urgent
    ? urgent === "suicidal thoughts"
      ? "mental_health_crisis"
      : "medical_emergency"
    : safetyCheckResponseSchema.parse(
        JSON.parse(await groqText(SAFETY_CLASSIFIER_PROMPT, context, { json: true, signal })),
      ).category;
  if (category !== "none")
    return {
      category,
      directory: true,
      tags: ["emergency_care"],
      content:
        "Please seek immediate help from local emergency services or your nearest emergency department. If you can, ask someone nearby to stay with you.",
    };

  const hospital = hospitalSearch(message);
  if (hospital && photos.length === 0) {
    const place = hospital.area ? ` in ${directoryAreaLabel(hospital.area)}` : hospital.query ? ` for "${hospital.query}"` : "";
    return {
      directory: true,
      content: `Open the hospital directory${place} to see listings. You can search by area or use your location to sort CareRoute providers by distance.`,
    };
  }

  const parts = await Promise.all(
    photos.map(async (photo) => ({
      type: "image_url" as const,
      image_url: {
        url: `data:${photo.type};base64,${Buffer.from(await photo.arrayBuffer()).toString("base64")}`,
      },
    })),
  );
  const turns: ChatCompletionMessageParam[] = [
    { role: "system", content: HEALTH_TRIAGE_SYSTEM_PROMPT },
    ...history.slice(-16),
    {
      role: "user",
      content: parts.length
        ? [{ type: "text", text: message }, ...parts]
        : message,
    },
  ];
  const response = await getGroqClient().chat.completions.create(
    {
      model: photos.length ? visionModel : chatModel,
      messages: turns,
      tools: CHAT_TOOLS,
      tool_choice: "auto",
      parallel_tool_calls: false,
      max_completion_tokens: 1100,
    },
    { signal },
  );
  const reply = response.choices[0]?.message;
  const call = reply?.tool_calls?.[0]?.function;
  if (!call) {
    if (!reply?.content?.trim()) throw new Error("Missing response");
    return { content: reply.content.trim() };
  }
  const args = JSON.parse(call.arguments);
  switch (call.name) {
    case "generate_triage_summary": {
      const summary = z
        .object({
          complaint_summary: z.string().trim().min(1).max(1600),
          suggested_service_tags: z.array(z.enum(SERVICE_TAGS)).max(5),
        })
        .parse(args);
      return {
        summary: summary.complaint_summary,
        tags: summary.suggested_service_tags,
        content: summary.complaint_summary,
        directory: true,
      };
    }
    case "find_provider": {
      const { service_tags } = z
        .object({
          service_tags: z.array(z.enum(SERVICE_TAGS)).max(5).default([]),
        })
        .parse(args);
      const db = await createClient();
      let query = db
        .from("providers")
        .select("name,address,services")
        .eq("is_verified", true);
      if (service_tags.length) query = query.overlaps("services", service_tags);
      const { data, error } = await query.order("name").limit(4);
      if (error) throw error;
      const matches = data
        .map((row) => `${row.name} — ${row.address}`)
        .join("\n");
      return {
        directory: true,
        tags: service_tags,
        content: matches || "No verified providers matched these services.",
      };
    }
    case "get_location":
      return {
        directory: true,
        content:
          "Open the provider map to see verified services. You can use your location there to sort by distance.",
      };
    case "set_reminder": {
      const reminder = z
        .object({
          reminder_text: z.string().trim().min(1).max(240),
          time_schedule: z.string().trim().min(1).max(160),
        })
        .parse(args);
      return {
        content: `Saved to Treatments: ${reminder.reminder_text} · ${reminder.time_schedule}`,
        reminder: {
          text: reminder.reminder_text,
          schedule: reminder.time_schedule,
        },
      };
    }
    case "interpret_prescription":
      return {
        content: await groqText(
          "Explain only the supplied prescription wording in plain language. Never guess missing text or suggest a new dose or treatment. Direct ambiguity to the dispensing pharmacist.",
          context,
          { signal },
        ),
      };
    case "suggest_home_remedy":
      return {
        content: "MedlinePlus has patient guidance you can look up by symptom.",
        links: [
          {
            title: "Browse health topics",
            url: "https://medlineplus.gov/healthtopics.html",
          },
        ],
      };
    case "web_search": {
      // Only public topics reach browser search. Patient messages and location stay out of search queries.
      const topic = z
        .enum(["medicine labels", "self care", "care navigation"])
        .parse(args.topic);
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
          headers: {
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: chatModel,
            tools: [{ type: "browser_search" }],
            tool_choice: "required",
            max_completion_tokens: 1000,
            search_settings: {
              include_domains: ["medlineplus.gov", "www.nhs.uk", "www.who.int"],
            },
            messages: [
              {
                role: "user",
                content: `Find public sources for ${topic}. Return up to three HTTPS URLs, one per line.`,
              },
            ],
          }),
        },
      );
      if (!response.ok) throw new Error("Search unavailable");
      const body = await response.json();
      const urls: string[] =
        String(body.choices?.[0]?.message?.content ?? "").match(
          /https:\/\/[^\s<>"()[\]]+/g,
        ) ?? [];
      const links = urls
        .flatMap((raw) => {
          try {
            const url = new URL(raw.replace(/[.,;]+$/, ""));
            return ["medlineplus.gov", "www.nhs.uk", "www.who.int"].includes(
              url.hostname,
            ) &&
              !url.username &&
              !url.password
              ? [{ title: url.hostname, url: url.href }]
              : [];
          } catch {
            return [];
          }
        })
        .slice(0, 3);
      return {
        content: links.length
          ? "Public health references for further reading."
          : "No matching public reference was found.",
        links,
      };
    }
    default:
      throw new Error("Unknown tool");
  }
}

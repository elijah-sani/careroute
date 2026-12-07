import { z } from "zod";

import { SERVICE_TAGS } from "@/constants/service-tags";

// ============================================================
// Base enums & shared schemas
// ============================================================

export const urgencyLevelSchema = z.enum(["low", "medium", "high", "emergency"]);
export type UrgencyLevel = z.infer<typeof urgencyLevelSchema>;

export const messageRoleSchema = z.enum(["user", "assistant", "tool"]);
export type MessageRole = z.infer<typeof messageRoleSchema>;

export const suggestedServiceTagsSchema = z.array(z.string()).max(5);


// ============================================================
// DB Row Types (what we read back from Supabase)
// ============================================================

export const toolCallSchema = z.object({
  id: z.string(),
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()).optional(),
});
export type ToolCall = z.infer<typeof toolCallSchema>;

export const chatMessageRowSchema = z.object({
  id: z.string().uuid(),
  session_id: z.string().uuid(),
  parent_message_id: z.string().uuid().nullable(),
  role: messageRoleSchema,
  content: z.string(),
  audio_url: z.string().nullable(),
  image_url: z.string().nullable(),
  duration: z.string().nullable(),
  volume_points: z.array(z.number()).nullable(),
  safety_warning: z.boolean(),
  safety_message: z.string().nullable(),
  safety_category: z.enum(["none", "medical_emergency", "mental_health_crisis"]).nullable(),
  patient_safety_message: z.string().nullable(),
  flagged: z.boolean(),
  tool_calls: z.array(toolCallSchema).nullable(),
  tool_call_id: z.string().nullable(),
  created_at: z.string(),
});
export type ChatMessageRow = z.infer<typeof chatMessageRowSchema>;

export const chatSessionRowSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  title: z.string(),
  complaint_summary: z.string().nullable(),
  urgency_level: urgencyLevelSchema,
  suggested_service_tags: z.array(z.string()),
  status: z.enum(["active", "matched", "visited", "closed"]),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ChatSessionRow = z.infer<typeof chatSessionRowSchema>;

// ============================================================
// API Request/Response Schemas (client ↔ server)
// ============================================================

export const chatRequestSchema = z
  .object({
    session_id: z.string().uuid().optional(), // if provided: continue session; if absent: create new
    message: z.string().max(500).optional(),
    image_storage_path: z.string().optional(), // relative path of already-uploaded symptom image
    parent_message_id: z.string().uuid().nullable().optional(), // custom parent message to fork/append to
    // For resuming get_location tool calls:
    tool_response: z
      .object({
        tool_call_id: z.string(),
        name: z.literal("get_location"),
        output: z.union([
          z.object({ latitude: z.number(), longitude: z.number() }),
          z.object({ error: z.literal("permission_denied") }),
        ]),
      })
      .optional(),
    // Pre-fetched coordinates from a previously-granted browser permission.
    // When present, the server auto-resolves get_location without a client round-trip.
    prefetched_location: z
      .object({ latitude: z.number(), longitude: z.number() })
      .optional(),
  })
  .superRefine((data, ctx) => {
    // Message is only required if tool_response is absent
    if (!data.tool_response) {
      if (!data.message || data.message.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Message is required when not resuming from a tool response.",
          path: ["message"],
        });
      }
    }
  });
export type ChatRequest = z.infer<typeof chatRequestSchema>;

// Standard server responses
export const chatApiResponseSchema = z.discriminatedUnion("status", [
  // Normal conversational turn completed
  z.object({
    status: z.literal("ok"),
    session_id: z.string().uuid(),
    message_id: z.string().uuid(),
    content: z.string(),
    safety_warning: z.boolean(),
    safety_message: z.string().nullable(),
    safety_category: z.enum(["none", "medical_emergency", "mental_health_crisis"]).optional(),
    patient_safety_message: z.string().nullable().optional(),
  }),
  // get_location tool call — frontend must resolve location and POST back
  z.object({
    status: z.literal("tool_call_pending"),
    session_id: z.string().uuid(),
    tool_call: z.object({
      id: z.string(),
      name: z.literal("get_location"),
    }),
  }),
]);
export type ChatApiResponse = z.infer<typeof chatApiResponseSchema>;

// Voice chat response includes transcription + signed audio URL
export const voiceChatApiResponseSchema = chatApiResponseSchema.or(
  z.object({
    status: z.literal("ok"),
    session_id: z.string().uuid(),
    message_id: z.string().uuid(),
    content: z.string(),
    transcription: z.string(),
    audio_signed_url: z.string(),
    safety_warning: z.boolean(),
    safety_message: z.string().nullable(),
    safety_category: z.enum(["none", "medical_emergency", "mental_health_crisis"]).optional(),
    patient_safety_message: z.string().nullable().optional(),
  })
);
export type VoiceChatApiResponse = z.infer<typeof voiceChatApiResponseSchema>;

// ============================================================
// Safety classifier response
// ============================================================

export const safetyCheckResponseSchema = z.object({
  category: z.enum(["none", "medical_emergency", "mental_health_crisis"]),
  reasoning: z.string(),
});
export type SafetyCheckResponse = z.infer<typeof safetyCheckResponseSchema>;

// ============================================================
// Generate-Title request
// ============================================================

export const generateTitleRequestSchema = z.object({
  session_id: z.string().uuid(),
});

// ============================================================
// Select-Branch request
// ============================================================

export const selectBranchRequestSchema = z.object({
  session_id: z.string().uuid(),
  message_id: z.string().uuid(), // The message the user selected as the new active branch node
});

// ============================================================
// Triage Summary (from generate_triage_summary tool call)
// ============================================================

export const triageSummarySchema = z.object({
  complaint_summary: z.string().min(1),
  urgency_level: urgencyLevelSchema,
  suggested_service_tags: suggestedServiceTagsSchema,
});
export type TriageSummary = z.infer<typeof triageSummarySchema>;

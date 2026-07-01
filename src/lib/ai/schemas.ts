import { z } from "zod";

import { SERVICE_TAGS } from "@/constants/service-tags";

export const urgencyLevelSchema = z.enum([
  "low",
  "medium",
  "high",
  "emergency",
]);

export const suggestedServiceTagsSchema = z.array(z.enum(SERVICE_TAGS)).max(5);

export const safetyWarningFlagSchema = z.boolean();

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1),
});

export const aiChatFollowUpResponseSchema = z.object({
  type: z.literal("follow_up"),
  message: z.string().min(1),
  follow_up_questions: z.array(z.string().min(1)).min(1).max(3).optional(),
  complaint_summary: z.string().min(1).optional(),
  urgency_level: urgencyLevelSchema.optional(),
  suggested_service_tags: suggestedServiceTagsSchema.optional(),
  safety_warning: safetyWarningFlagSchema.optional(),
  safety_message: z.string().min(1).optional(),
});

export const aiChatFinalResponseSchema = z.object({
  type: z.literal("final"),
  message: z.string().min(1),
  follow_up_questions: z.array(z.string().min(1)).min(1).max(3).optional(),
  complaint_summary: z.string().min(1),
  urgency_level: urgencyLevelSchema,
  suggested_service_tags: suggestedServiceTagsSchema.min(1),
  safety_warning: safetyWarningFlagSchema,
  safety_message: z.string().min(1).optional(),
});

export const aiChatResponseSchema = z.discriminatedUnion("type", [
  aiChatFollowUpResponseSchema,
  aiChatFinalResponseSchema,
]);

export const chatRequestSchema = z.object({
  messages: z.array(chatMessageSchema).min(1),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type AIChatResponse = z.infer<typeof aiChatResponseSchema>;
export type AIChatFollowUpResponse = z.infer<typeof aiChatFollowUpResponseSchema>;
export type AIChatFinalResponse = z.infer<typeof aiChatFinalResponseSchema>;
export type UrgencyLevelSchema = z.infer<typeof urgencyLevelSchema>;

import { z } from "zod";

const statusSchema = z.enum(["available", "unavailable", "draft"]);
const reviewStatusSchema = z.enum(["pending", "approved", "rejected", "none"]);

export const knowledgePayloadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().max(80).optional().default(""),
  tags: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .default([]),
  status: statusSchema.optional().default("available"),
  content: z.string().trim().min(1).max(200_000),
  summary: z.string().trim().max(2_000).optional().default(""),
  source_type: z.string().trim().max(40).optional().default("manual"),
  source_name: z.string().trim().max(255).optional().default(""),
  media_type: z.string().trim().max(40).optional().default("text"),
  attachment_url: z.string().trim().max(2048).optional().default(""),
  owner: z.string().trim().max(80).optional().default(""),
  reviewer: z.string().trim().max(80).optional().default(""),
  review_note: z.string().trim().max(2_000).optional().default(""),
  review_status: reviewStatusSchema.optional()
});

export const knowledgeReviewSchema = z.object({
  decision: z.enum(["submit", "approve", "reject"]),
  owner: z.string().trim().max(80).optional().default(""),
  reviewer: z.string().trim().max(80).optional().default(""),
  review_note: z.string().trim().max(2_000).optional().default("")
});

export const knowledgeImportSchema = z.object({
  file_name: z.string().trim().min(1).max(255),
  encoded_content: z.string().trim().min(1),
  commit: z.boolean().optional().default(false),
  async: z.boolean().optional().default(false)
});

export const knowledgeExtractSchema = z.object({
  file_name: z.string().trim().max(255).optional().default(""),
  title: z.string().trim().max(120).optional().default(""),
  content: z.string().trim().min(1).max(200_000)
});

export const agentPayloadSchema = z.object({
  name: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().max(2_000).optional().default(""),
  category: z.string().trim().max(80).optional().default(""),
  model_name: z.string().trim().max(120).optional().default(""),
  temperature: z.union([z.string(), z.number()]).optional().default("0.2"),
  citations_enabled: z.boolean().optional().default(true),
  auto_extract_enabled: z.boolean().optional().default(true),
  system_prompt: z.string().trim().max(8_000).optional().default("")
});

export const chatPayloadSchema = z.object({
  question: z.string().trim().min(1).max(8_000),
  agent_id: z.union([z.string(), z.number()]).optional().default(""),
  session_id: z.union([z.string(), z.number()]).optional().default("")
});

export const usageTrackingSchema = z.object({
  event_type: z.enum(["view", "search", "chat", "miss"]),
  query: z.string().trim().max(1_000).optional().default("")
});

export const skillQuerySchema = z.object({
  question: z.string().trim().min(1).max(8_000),
  agent_id: z.union([z.string(), z.number()]).optional().default("")
});

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

export type KnowledgePayloadInput = z.infer<typeof knowledgePayloadSchema>;
export type KnowledgeReviewInput = z.infer<typeof knowledgeReviewSchema>;
export type KnowledgeImportInput = z.infer<typeof knowledgeImportSchema>;
export type KnowledgeExtractInput = z.infer<typeof knowledgeExtractSchema>;
export type AgentPayloadInput = z.infer<typeof agentPayloadSchema>;
export type ChatPayloadInput = z.infer<typeof chatPayloadSchema>;
export type UsageTrackingInput = z.infer<typeof usageTrackingSchema>;
export type SkillQueryInput = z.infer<typeof skillQuerySchema>;

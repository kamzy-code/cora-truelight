import { z } from "zod";

/** Mirrors the ResponseCategory union in src/types/index.ts. */
export const responseCategorySchema = z.enum([
  "general",
  "introduction",
  "conference",
  "create",
  "speaker",
  "session",
  "announcement",
  "audience-engagement",
  "entertainment",
  "transitions",
  "closing",
]);

export const createConversationSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().optional(),
  category: responseCategorySchema,
});

export const updateConversationSchema = z
  .object({
    title: z.string().trim().min(1),
    description: z.string().trim(),
    category: responseCategorySchema,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, { message: "No fields to update" });

/** One file selected from the /api/audio-files picker, attached as a new response/conversation part. */
export const newResponseInputSchema = z.object({
  title: z.string().trim().min(1),
  audioUrl: z.string().trim().min(1).startsWith("/audio/"),
  conversationId: z.string().trim().min(1).nullable().optional(),
  order: z.number().int().nonnegative().nullable().optional(),
  category: responseCategorySchema.optional(),
  text: z.string().optional(),
  confirmBeforePlay: z.boolean().optional(),
  instant: z.boolean().optional(),
  isQuickResponse: z.boolean().optional(),
});

export const createResponsesSchema = z.object({
  items: z.array(newResponseInputSchema).min(1),
});

export const liveAiAskSchema = z.object({
  question: z.string().trim().min(1),
});

/** Public-chat inputs are length-capped here, ahead of the real rate limiting added in Phase 4.3, so a single request can never be arbitrarily expensive. */
export const chatAskSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Please type a question.")
    .max(500, "Please keep your question under 500 characters."),
});

export const chatSpeakSchema = z.object({
  text: z.string().trim().min(1).max(1500),
  token: z.string().min(1),
});

export const chatVerifySchema = z.object({ token: z.string().min(1).max(4096) });

export const chatFeedbackSchema = z.object({
  answer: z.string().trim().min(1).max(2000),
  answerToken: z.string().min(1),
  question: z.string().trim().max(500).optional(),
  note: z.string().trim().max(500).optional(),
});

export const liveAiSpeakSchema = z.object({
  text: z.string().trim().min(1),
});

export const updateResponseSchema = z
  .object({
    title: z.string().trim().min(1),
    category: responseCategorySchema,
    text: z.string(),
    audioUrl: z.string().trim().min(1),
    confirmBeforePlay: z.boolean(),
    instant: z.boolean(),
    isQuickResponse: z.boolean(),
    conversationId: z.string().trim().min(1).nullable(),
    order: z.number().int().nonnegative().nullable(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, { message: "No fields to update" });

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Please enter a valid date and time.");

export const announcementCreateSchema = z.object({
  title: z.string().trim().min(1, "A title is required.").max(120),
  body: z.string().trim().min(1, "Please write the announcement.").max(1000),
  expiresAt: isoDate.nullable().optional(),
  publish: z.boolean().optional(),
});

/** Either edit the content, or change the status (publish / archive) — not both in one call. */
export const announcementUpdateSchema = z.union([
  z.object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().min(1).max(1000),
    expiresAt: isoDate.nullable().optional(),
  }),
  z.object({ status: z.enum(["draft", "published", "archived"]) }),
]);

export const reportStatusSchema = z.object({ status: z.enum(["new", "reviewed"]) });

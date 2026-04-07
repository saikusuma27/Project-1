import { z } from "zod";
import { azureSpeechLocaleCodes } from "./azureSpeechCatalog";

export const supportedLanguages = azureSpeechLocaleCodes;
export const localeCodeSchema = z.string().min(2).max(32);
export type LanguageCode = z.infer<typeof localeCodeSchema>;

export const inputTypeSchema = z.enum(["speech", "text"]);
export const processingModeSchema = z.enum(["auto", "online", "offline"]);
export const resolvedModeSchema = z.enum(["online", "offline"]);

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId");

export const pronunciationWordSchema = z.object({
  originalWord: z.string(),
  correctedWord: z.string(),
  readablePronunciation: z.string(),
  phoneme: z.string().nullable().optional(),
  status: z.enum(["correct", "improved", "needs-attention"]),
  feedback: z.string(),
});

export const userSchema = z.object({
  _id: objectIdSchema.optional(),
  name: z.string(),
  email: z.string().email(),
  passwordHash: z.string(),
  createdAt: z.date().default(() => new Date()),
});

export const safeUserSchema = userSchema.omit({ passwordHash: true });

export const translationSchema = z.object({
  _id: objectIdSchema.optional(),
  userId: objectIdSchema,
  inputType: inputTypeSchema,
  requestedMode: processingModeSchema,
  resolvedMode: resolvedModeSchema,
  practiceMode: z.boolean().default(false),
  sourceLanguage: localeCodeSchema,
  detectedLanguage: localeCodeSchema,
  targetLanguage: localeCodeSchema,
  sourceText: z.string(),
  correctedText: z.string(),
  translatedText: z.string(),
  englishTranslation: z.string(),
  teluguTranslation: z.string(),
  pronunciationScore: z.number().nullable(),
  accuracyScore: z.number().nullable(),
  fluencyScore: z.number().nullable(),
  completenessScore: z.number().nullable(),
  pronunciationFeedback: z.string().nullable(),
  pronunciationCategory: z.enum(["good", "needs-improvement", "practice"]).nullable(),
  wordFeedback: z.array(pronunciationWordSchema).default([]),
  englishAudio: z.string().nullable().optional(),
  teluguAudio: z.string().nullable().optional(),
  correctedAudio: z.string().nullable().optional(),
  translatedAudio: z.string().nullable().optional(),
  createdAt: z.date().default(() => new Date()),
});

export const capabilitiesSchema = z.object({
  onlineAvailable: z.boolean(),
  offlineAvailable: z.boolean(),
  autoMode: z.boolean(),
  azureConfigured: z.boolean(),
  azureReachable: z.boolean().optional(),
  pythonAvailable: z.boolean(),
  dependencies: z.object({
    installed: z.array(z.string()),
    missing: z.array(z.string()),
  }),
  supportedLanguages: z.array(localeCodeSchema),
  offlineLimitations: z.array(z.string()),
});

export const insertUserSchema = userSchema.omit({
  _id: true,
  createdAt: true,
});

export const insertTranslationSchema = translationSchema.omit({
  _id: true,
  createdAt: true,
});

export type SupportedLanguage = string;
export type PronunciationWord = z.infer<typeof pronunciationWordSchema>;
export type User = z.infer<typeof userSchema>;
export type SafeUser = z.infer<typeof safeUserSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Translation = z.infer<typeof translationSchema>;
export type InsertTranslation = z.infer<typeof insertTranslationSchema>;
export type Capabilities = z.infer<typeof capabilitiesSchema>;

import { z } from 'zod';
import { insertTranslationSchema, translations } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  translations: {
    processAudio: {
      method: 'POST' as const,
      path: '/api/process-audio' as const,
      input: z.object({
        audio: z.string(), // base64 encoded WebM/Opus audio
      }),
      responses: {
        200: z.object({
          sourceText: z.string(),
          englishTranslation: z.string(),
          teluguTranslation: z.string(),
          pronunciationScore: z.number(),
          pronunciationFeedback: z.string(),
          englishAudio: z.string(), // base64 encoded MP3
          teluguAudio: z.string(), // base64 encoded MP3
        }),
        400: errorSchemas.validation,
        500: errorSchemas.internal,
      },
    },
    processText: {
      method: 'POST' as const,
      path: '/api/process-text' as const,
      input: z.object({
        text: z.string(),
      }),
      responses: {
        200: z.object({
          sourceText: z.string(),
          englishTranslation: z.string(),
          teluguTranslation: z.string(),
          englishAudio: z.string(), // base64 encoded MP3
          teluguAudio: z.string(), // base64 encoded MP3
        }),
        400: errorSchemas.validation,
        500: errorSchemas.internal,
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/translations' as const,
      responses: {
        200: z.array(z.custom<typeof translations.$inferSelect>()),
      }
    }
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type ProcessAudioInput = z.infer<typeof api.translations.processAudio.input>;
export type ProcessAudioResponse = z.infer<typeof api.translations.processAudio.responses[200]>;
export type TranslationResponse = z.infer<typeof api.translations.list.responses[200]>[number];

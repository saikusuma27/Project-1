import { z } from "zod";
import {
  capabilitiesSchema,
  inputTypeSchema,
  localeCodeSchema,
  processingModeSchema,
  safeUserSchema,
  translationSchema,
} from "./schema";

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  internal: z.object({
    message: z.string(),
  }),
  unauthorized: z.object({
    message: z.string(),
  }),
};

export const authInputSchemas = {
  signUp: z.object({
    name: z.string().min(2, "Name is required"),
    email: z.string().email("Enter a valid email"),
    password: z.string().min(6, "Password must be at least 6 characters"),
  }),
  signIn: z.object({
    email: z.string().email("Enter a valid email"),
    password: z.string().min(1, "Password is required"),
  }),
};

export const translatorProcessInputSchema = z.object({
  inputType: inputTypeSchema,
  preferredMode: processingModeSchema.default("auto"),
  practiceMode: z.boolean().default(true),
  sourceLanguage: localeCodeSchema.default("en-US"),
  targetLanguage: localeCodeSchema.default("te-IN"),
  text: z.string().optional(),
  audio: z.string().optional(),
  audioFileName: z.string().optional(),
});

export const api = {
  auth: {
    me: {
      method: "GET" as const,
      path: "/api/auth/me" as const,
      responses: {
        200: safeUserSchema.nullable(),
      },
    },
    signUp: {
      method: "POST" as const,
      path: "/api/auth/signup" as const,
      input: authInputSchemas.signUp,
      responses: {
        200: safeUserSchema,
        400: errorSchemas.validation,
      },
    },
    signIn: {
      method: "POST" as const,
      path: "/api/auth/signin" as const,
      input: authInputSchemas.signIn,
      responses: {
        200: safeUserSchema,
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
      },
    },
    signOut: {
      method: "POST" as const,
      path: "/api/auth/signout" as const,
      responses: {
        200: z.object({ success: z.boolean() }),
      },
    },
  },
  translator: {
    capabilities: {
      method: "GET" as const,
      path: "/api/translator/capabilities" as const,
      responses: {
        200: capabilitiesSchema,
      },
    },
    process: {
      method: "POST" as const,
      path: "/api/translator/process" as const,
      input: translatorProcessInputSchema,
      responses: {
        200: translationSchema,
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
        500: errorSchemas.internal,
      },
    },
    history: {
      method: "GET" as const,
      path: "/api/translator/history" as const,
      responses: {
        200: z.array(translationSchema),
        401: errorSchemas.unauthorized,
      },
    },
  },
  translations: {
    processAudio: {
      method: "POST" as const,
      path: "/api/process-audio" as const,
      input: z.object({
        audio: z.string(),
      }),
      responses: {
        200: translationSchema,
      },
    },
    processAudioOffline: {
      method: "POST" as const,
      path: "/api/process-audio-offline" as const,
      input: z.object({
        audio: z.string(),
        language: localeCodeSchema.optional(),
      }),
      responses: {
        200: translationSchema,
      },
    },
    processText: {
      method: "POST" as const,
      path: "/api/process-text" as const,
      input: z.object({
        text: z.string(),
      }),
      responses: {
        200: translationSchema,
      },
    },
    processTextOffline: {
      method: "POST" as const,
      path: "/api/process-text-offline" as const,
      input: z.object({
        text: z.string(),
      }),
      responses: {
        200: translationSchema,
      },
    },
    checkOfflineStatus: {
      method: "GET" as const,
      path: "/api/offline-status" as const,
      responses: {
        200: capabilitiesSchema,
      },
    },
    list: {
      method: "GET" as const,
      path: "/api/translations" as const,
      responses: {
        200: z.array(translationSchema),
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (!params) {
    return url;
  }

  for (const [key, value] of Object.entries(params)) {
    if (url.includes(`:${key}`)) {
      url = url.replace(`:${key}`, String(value));
    }
  }

  return url;
}

export type AuthUserResponse = z.infer<typeof api.auth.me.responses[200]>;
export type SignInInput = z.infer<typeof authInputSchemas.signIn>;
export type SignUpInput = z.infer<typeof authInputSchemas.signUp>;
export type TranslatorProcessInput = z.infer<typeof translatorProcessInputSchema>;
export type TranslationResponse = z.infer<typeof api.translator.process.responses[200]>;
export type ProcessAudioInput = z.infer<typeof api.translations.processAudio.input>;
export type ProcessAudioResponse = TranslationResponse;

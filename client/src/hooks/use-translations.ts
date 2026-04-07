import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  api,
  type AuthUserResponse,
  type SignInInput,
  type SignUpInput,
  type TranslationResponse,
  type TranslatorProcessInput,
} from "@shared/routes";
import type { Capabilities } from "@shared/schema";

export type Mode = "online" | "offline" | "auto";

async function readJson<T>(response: Response): Promise<T> {
  return response.json() as Promise<T>;
}

export function useCurrentUser() {
  return useQuery({
    queryKey: [api.auth.me.path],
    queryFn: async (): Promise<AuthUserResponse> => {
      const response = await fetch(api.auth.me.path, { credentials: "include" });
      if (!response.ok) {
        throw new Error("Failed to fetch current user");
      }
      return readJson<AuthUserResponse>(response);
    },
  });
}

export function useSignUp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SignUpInput) => {
      const response = await apiRequest("POST", api.auth.signUp.path, payload);
      return readJson<AuthUserResponse>(response);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.auth.me.path] });
    },
  });
}

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SignInInput) => {
      const response = await apiRequest("POST", api.auth.signIn.path, payload);
      return readJson<AuthUserResponse>(response);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.auth.me.path] });
    },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", api.auth.signOut.path);
      return readJson<{ success: boolean }>(response);
    },
    onSuccess: () => {
      queryClient.setQueryData([api.auth.me.path], null);
      queryClient.invalidateQueries({ queryKey: [api.translator.history.path] });
    },
  });
}

export function useCapabilities() {
  return useQuery({
    queryKey: [api.translator.capabilities.path],
    queryFn: async (): Promise<Capabilities> => {
      const response = await fetch(api.translator.capabilities.path, { credentials: "include" });
      if (!response.ok) {
        throw new Error("Failed to fetch system capabilities");
      }
      return readJson<Capabilities>(response);
    },
    staleTime: 60_000,
  });
}

export function useTranslationHistory() {
  return useQuery({
    queryKey: [api.translator.history.path],
    queryFn: async (): Promise<TranslationResponse[]> => {
      const response = await fetch(api.translator.history.path, { credentials: "include" });
      if (response.status === 401) {
        return [];
      }
      if (!response.ok) {
        throw new Error("Failed to fetch translation history");
      }
      return readJson<TranslationResponse[]>(response);
    },
  });
}

export function useOfflineStatus() {
  return useCapabilities();
}

export function useProcessTranslation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TranslatorProcessInput): Promise<TranslationResponse> => {
      const response = await apiRequest("POST", api.translator.process.path, payload);
      return readJson<TranslationResponse>(response);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.translator.history.path] });
    },
  });
}

export function useProcessAudio() {
  const processTranslation = useProcessTranslation();
  return {
    ...processTranslation,
    mutate: (
      data: { audio: string },
      options?: Parameters<typeof processTranslation.mutate>[1],
    ) =>
      processTranslation.mutate(
        {
          inputType: "speech",
          preferredMode: "online",
          sourceLanguage: "en-US",
          targetLanguage: "te-IN",
          practiceMode: true,
          audio: data.audio,
        },
        options,
      ),
  };
}

export function useProcessAudioOffline() {
  const processTranslation = useProcessTranslation();
  return {
    ...processTranslation,
    mutate: (
      data: { audio: string; language?: TranslatorProcessInput["sourceLanguage"] },
      options?: Parameters<typeof processTranslation.mutate>[1],
    ) =>
      processTranslation.mutate(
        {
          inputType: "speech",
          preferredMode: "offline",
          sourceLanguage: data.language || "en-US",
          targetLanguage: "te-IN",
          practiceMode: true,
          audio: data.audio,
        },
        options,
      ),
  };
}

export function useProcessText() {
  const processTranslation = useProcessTranslation();
  return {
    ...processTranslation,
    mutate: (
      data: { text: string },
      options?: Parameters<typeof processTranslation.mutate>[1],
    ) =>
      processTranslation.mutate(
        {
          inputType: "text",
          preferredMode: "online",
          sourceLanguage: "en-US",
          targetLanguage: "te-IN",
          practiceMode: true,
          text: data.text,
        },
        options,
      ),
  };
}

export function useProcessTextOffline() {
  const processTranslation = useProcessTranslation();
  return {
    ...processTranslation,
    mutate: (
      data: { text: string },
      options?: Parameters<typeof processTranslation.mutate>[1],
    ) =>
      processTranslation.mutate(
        {
          inputType: "text",
          preferredMode: "offline",
          sourceLanguage: "en-US",
          targetLanguage: "te-IN",
          practiceMode: true,
          text: data.text,
        },
        options,
      ),
  };
}

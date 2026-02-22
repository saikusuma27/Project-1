import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type ProcessAudioInput, type ProcessAudioResponse } from "@shared/routes";

export function useTranslationHistory() {
  return useQuery({
    queryKey: [api.translations.list.path],
    queryFn: async () => {
      const res = await fetch(api.translations.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch translation history");
      return res.json();
    },
  });
}

export function useProcessAudio() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: ProcessAudioInput): Promise<ProcessAudioResponse> => {
      const res = await fetch(api.translations.processAudio.path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      
      if (!res.ok) throw new Error("Failed to process audio");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.translations.list.path] });
    },
  });
}

export function useProcessText() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: { text: string }): Promise<ProcessAudioResponse> => {
      const res = await fetch("/api/process-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      
      if (!res.ok) throw new Error("Failed to process text");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.translations.list.path] });
    },
  });
}

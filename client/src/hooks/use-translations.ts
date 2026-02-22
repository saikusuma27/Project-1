import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type ProcessAudioInput, type ProcessAudioResponse, type TranslationResponse } from "@shared/routes";

export function useTranslationHistory() {
  return useQuery({
    queryKey: [api.translations.list.path],
    queryFn: async () => {
      const res = await fetch(api.translations.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch translation history");
      const data = await res.json();
      return api.translations.list.responses[200].parse(data);
    },
  });
}

export function useProcessAudio() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: ProcessAudioInput): Promise<ProcessAudioResponse> => {
      // Validate input before sending
      const validated = api.translations.processAudio.input.parse(data);
      
      const res = await fetch(api.translations.processAudio.path, {
        method: api.translations.processAudio.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      
      if (!res.ok) {
        if (res.status === 400) {
          const error = await res.json();
          throw new Error(error.message || "Validation failed");
        }
        throw new Error("Failed to process audio");
      }
      
      const responseData = await res.json();
      return api.translations.processAudio.responses[200].parse(responseData);
    },
    onSuccess: () => {
      // Invalidate history so the new translation shows up
      queryClient.invalidateQueries({ queryKey: [api.translations.list.path] });
    },
  });
}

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

export function useProcessText() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: { text: string }): Promise<ProcessAudioResponse> => {
      const validated = api.translations.processText.input.parse(data);
      
      const res = await fetch(api.translations.processText.path, {
        method: api.translations.processText.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validated),
        credentials: "include",
      });
      
      if (!res.ok) {
        throw new Error("Failed to process text");
      }
      
      const responseData = await res.json();
      return api.translations.processText.responses[200].parse(responseData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.translations.list.path] });
    },
  });
}

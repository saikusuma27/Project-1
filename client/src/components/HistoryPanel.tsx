import React from "react";
import { Clock, Loader2, Sparkles, Volume2 } from "lucide-react";
import { useTranslationHistory } from "@/hooks/use-translations";
import { format } from "date-fns";
import type { Translation } from "@shared/schema";
import { AudioPlayerButton } from "./AudioPlayerButton";

export function HistoryPanel() {
  const { data: history, isLoading, error } = useTranslationHistory();

  return (
    <div className="h-full flex flex-col glass-panel rounded-3xl overflow-hidden border-border/50">
      <div className="p-6 border-b border-border/50 bg-secondary/30">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg">
            <Clock className="w-5 h-5 text-primary" />
          </div>
          <h2 className="font-display text-xl font-semibold tracking-tight">Recent Translations</h2>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {isLoading && (
          <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin mb-2" />
            <p className="text-sm">Loading history...</p>
          </div>
        )}

        {error && (
          <div className="p-4 bg-destructive/10 text-destructive rounded-xl text-sm border border-destructive/20">
            Failed to load history.
          </div>
        )}

        {history && history.length === 0 && (
          <div className="flex flex-col items-center justify-center h-40 text-center px-4">
            <div className="w-12 h-12 bg-secondary rounded-full flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5 text-muted-foreground" />
            </div>
            <p className="text-muted-foreground text-sm">Your translations will appear here.</p>
          </div>
        )}

        {history && history.length > 0 && (
          <div className="space-y-3">
            {history.map((item: Translation, index: number) => (
              <div 
                key={item._id || index} 
                className="group p-4 rounded-xl bg-secondary/20 border border-border/50 hover:bg-secondary/40 hover:border-primary/30 transition-all duration-300"
              >
                <div className="flex justify-between items-start mb-2">
                  <p className="text-xs font-medium text-primary/80">
                    {item.createdAt ? format(new Date(item.createdAt), "MMM d, h:mm a") : "Recent"}
                  </p>
                  {item.pronunciationScore !== null && (
                    <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-background border border-border group-hover:border-primary/50">
                      Score: {item.pronunciationScore}
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground line-clamp-1 italic mb-2">
                  "{item.sourceText}"
                </p>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground line-clamp-2">
                    <span className="text-xs text-muted-foreground font-normal mr-2">EN:</span>
                    {item.englishTranslation}
                  </p>
                  <p className="text-sm font-medium text-foreground line-clamp-2 font-sans">
                    <span className="text-xs text-muted-foreground font-normal mr-2">TE:</span>
                    {item.teluguTranslation}
                  </p>
                </div>
                <div className="flex gap-2 mt-3">
                  {item.englishAudio && (
                    <AudioPlayerButton 
                      base64Audio={item.englishAudio} 
                      label="EN" 
                      className="text-xs px-3 py-1"
                    />
                  )}
                  {item.teluguAudio && (
                    <AudioPlayerButton 
                      base64Audio={item.teluguAudio} 
                      label="TE" 
                      className="text-xs px-3 py-1"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

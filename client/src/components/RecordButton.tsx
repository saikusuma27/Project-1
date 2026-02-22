import React, { useState } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import { useVoiceRecorder } from "@/../replit_integrations/audio";
import { cn } from "@/lib/utils";

interface RecordButtonProps {
  onAudioReady: (base64String: string) => void;
  isProcessing?: boolean;
}

export function RecordButton({ onAudioReady, isProcessing = false }: RecordButtonProps) {
  const { state, startRecording, stopRecording } = useVoiceRecorder();
  const [error, setError] = useState<string | null>(null);

  const handleToggleRecord = async () => {
    setError(null);
    
    try {
      if (state === "recording") {
        const blob = await stopRecording();
        if (blob.size === 0) {
          setError("No audio captured. Please try again.");
          return;
        }
        
        // Convert Blob to Base64
        const reader = new FileReader();
        reader.readAsDataURL(blob);
        reader.onloadend = () => {
          const base64data = (reader.result as string).split(',')[1];
          onAudioReady(base64data);
        };
      } else {
        await startRecording();
      }
    } catch (err) {
      console.error("Recording error:", err);
      setError("Microphone access denied or unavailable.");
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <button
        onClick={handleToggleRecord}
        disabled={isProcessing}
        className={cn(
          "relative group flex items-center justify-center w-24 h-24 rounded-full transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed",
          state === "recording" 
            ? "bg-destructive text-destructive-foreground animate-record-pulse scale-110" 
            : "bg-primary text-primary-foreground hover:scale-105 hover-glow shadow-lg shadow-primary/20"
        )}
      >
        {isProcessing ? (
          <Loader2 className="w-10 h-10 animate-spin" />
        ) : state === "recording" ? (
          <Square className="w-8 h-8 fill-current" />
        ) : (
          <Mic className="w-10 h-10" />
        )}
        
        {/* Subtle inner ring */}
        <div className="absolute inset-2 rounded-full border-2 border-white/20 pointer-events-none" />
      </button>

      <div className="text-center h-12">
        <p className="font-display font-medium text-lg text-foreground">
          {isProcessing ? "Processing Audio..." : state === "recording" ? "Recording... Tap to stop" : "Tap to Speak"}
        </p>
        {error && <p className="text-sm text-destructive mt-1">{error}</p>}
      </div>
    </div>
  );
}

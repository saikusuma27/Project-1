import React, { useState, useEffect, useRef } from "react";
import { Play, Pause, Volume2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface AudioPlayerButtonProps {
  base64Audio: string;
  label?: string;
  className?: string;
}

export function AudioPlayerButton({ base64Audio, label = "Play", className }: AudioPlayerButtonProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Check if audio is valid (has enough data - at least 1000 bytes for meaningful audio)
  const isValidAudio = base64Audio && base64Audio.length > 1000;

  useEffect(() => {
    // Initialize audio object
    if (base64Audio && isValidAudio) {
      const src = `data:audio/mp3;base64,${base64Audio}`;
      audioRef.current = new Audio(src);
      
      audioRef.current.onended = () => {
        setIsPlaying(false);
      };
      
      audioRef.current.onerror = () => {
        console.error("Failed to load audio");
        setHasError(true);
        setIsPlaying(false);
      };
    }
    
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [base64Audio, isValidAudio]);

  const togglePlay = () => {
    if (!audioRef.current || !isValidAudio) {
      setHasError(true);
      return;
    }
    
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      setHasError(false);
      setIsPlaying(true);
      audioRef.current.play().catch(err => {
        console.error("Playback failed:", err);
        setHasError(true);
        setIsPlaying(false);
      });
    }
  };

  return (
    <button
      onClick={togglePlay}
      disabled={!isValidAudio}
      className={cn(
        "flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-all duration-300",
        isPlaying 
          ? "bg-primary text-primary-foreground shadow-[0_0_15px_-3px_rgba(0,255,255,0.4)]" 
          : isValidAudio 
            ? "bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border hover:border-primary/50"
            : "bg-muted text-muted-foreground border border-muted cursor-not-allowed",
        className
      )}
      aria-label={isPlaying ? "Pause audio" : "Play audio"}
      title={!isValidAudio ? "Audio not available (Azure Free tier limitation)" : (isPlaying ? "Pause audio" : "Play audio")}
    >
      {hasError || !isValidAudio ? (
        <AlertCircle className="w-4 h-4" />
      ) : isPlaying ? (
        <Pause className="w-4 h-4 animate-pulse" />
      ) : (
        <Volume2 className="w-4 h-4" />
      )}
      <span className="text-sm">
        {!isValidAudio ? "Unavailable" : (isPlaying ? "Playing..." : label)}
      </span>
    </button>
  );
}

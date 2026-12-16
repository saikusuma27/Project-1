import React, { useRef } from "react";
import { Upload, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AudioUploadButtonProps {
  onAudioReady: (base64Audio: string, fileName?: string) => void;
  isProcessing: boolean;
}

export function AudioUploadButton({ onAudioReady, isProcessing }: AudioUploadButtonProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/webm', 'audio/ogg', 'audio/m4a', 'audio/x-m4a'];
    if (!validTypes.includes(file.type) && !file.name.match(/\.(mp3|wav|webm|ogg|m4a)$/i)) {
      alert("Please upload a valid audio file (MP3, WAV, WebM, OGG, or M4A)");
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      alert("File size must be less than 10MB");
      return;
    }

    try {
      // Read file as base64
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // Remove the data URL prefix to get just the base64
        const base64 = result.split(',')[1];
        if (base64) {
          onAudioReady(base64, file.name);
        }
      };
      reader.onerror = () => {
        alert("Failed to read file");
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error reading file:", error);
      alert("Failed to process audio file");
    }

    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.webm,.ogg,.m4a"
        onChange={handleFileChange}
        className="hidden"
        id="audio-upload"
        disabled={isProcessing}
      />
      <label htmlFor="audio-upload">
        <Button
          variant="outline"
          size="lg"
          className="flex items-center gap-2 h-14 px-6 border-2 border-dashed border-primary/30 hover:border-primary/60 hover:bg-primary/5 cursor-pointer transition-all"
          disabled={isProcessing}
          asChild
        >
          <span>
            {isProcessing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Upload className="w-5 h-5" />
                Upload Recording
              </>
            )}
          </span>
        </Button>
      </label>
      <p className="text-xs text-muted-foreground">
        Supports MP3, WAV, WebM, OGG, M4A (max 10MB)
      </p>
    </div>
  );
}

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Waves } from "lucide-react";
import { RecordButton } from "@/components/RecordButton";
import { TranslationResult } from "@/components/TranslationResult";
import { HistoryPanel } from "@/components/HistoryPanel";
import { useProcessAudio } from "@/hooks/use-translations";
import { useToast } from "@/hooks/use-toast";
import type { ProcessAudioResponse } from "@shared/routes";

export default function Home() {
  const { mutate: processAudio, isPending } = useProcessAudio();
  const { toast } = useToast();
  const [currentResult, setCurrentResult] = useState<ProcessAudioResponse | null>(null);

  const handleAudioReady = (base64Audio: string) => {
    processAudio(
      { audio: base64Audio },
      {
        onSuccess: (data) => {
          setCurrentResult(data);
          toast({
            title: "Processing Complete",
            description: "Your audio has been translated successfully.",
          });
        },
        onError: (error) => {
          toast({
            title: "Processing Failed",
            description: error.message,
            variant: "destructive",
          });
        }
      }
    );
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Background ambient light */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-primary/5 blur-[120px]" />
        <div className="absolute top-[60%] -right-[10%] w-[50%] h-[50%] rounded-full bg-accent/5 blur-[120px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-border/40 bg-background/50 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-lg shadow-primary/20">
              <Waves className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-xl text-foreground tracking-tight">VaniBridge</h1>
              <p className="text-xs text-muted-foreground font-medium">Tribal Language Assistant</p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 relative z-10 p-4 sm:p-6 lg:p-8">
        <div className="max-w-7xl mx-auto h-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Active Area (Left) */}
          <div className="lg:col-span-8 flex flex-col min-h-[calc(100vh-10rem)]">
            
            {/* Recording Section */}
            <div className="flex-shrink-0 flex flex-col items-center justify-center py-12 px-4 glass-panel rounded-3xl mb-8 border-t-2 border-t-primary/20">
              <div className="text-center mb-10 max-w-lg">
                <h2 className="font-display text-4xl font-extrabold mb-4 text-gradient">
                  Speak Naturally
                </h2>
                <p className="text-muted-foreground text-lg leading-relaxed">
                  Record your speech in your native language. We'll transcribe, translate, and help perfect your pronunciation in English and Telugu.
                </p>
              </div>

              <RecordButton 
                onAudioReady={handleAudioReady} 
                isProcessing={isPending} 
              />
            </div>

            {/* Results Section */}
            <div className="flex-1 w-full flex flex-col justify-start">
              <AnimatePresence mode="wait">
                {currentResult ? (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                  >
                    <TranslationResult data={currentResult} />
                  </motion.div>
                ) : !isPending ? (
                  <motion.div 
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center justify-center h-48 text-muted-foreground/50 border-2 border-dashed border-border/50 rounded-3xl"
                  >
                    <Waves className="w-12 h-12 mb-4 opacity-20" />
                    <p className="font-medium">Waiting for your voice...</p>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

          </div>

          {/* Sidebar (Right) */}
          <div className="lg:col-span-4 h-full min-h-[500px] lg:h-[calc(100vh-10rem)] sticky top-28">
            <HistoryPanel />
          </div>

        </div>
      </main>
    </div>
  );
}

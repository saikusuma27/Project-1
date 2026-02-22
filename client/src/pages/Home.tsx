import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Waves, Type, Mic } from "lucide-react";
import { RecordButton } from "@/components/RecordButton";
import { TranslationResult } from "@/components/TranslationResult";
import { HistoryPanel } from "@/components/HistoryPanel";
import { useProcessAudio, useProcessText } from "@/hooks/use-translations";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ProcessAudioResponse } from "@shared/routes";

export default function Home() {
  const { mutate: processAudio, isPending: isAudioPending } = useProcessAudio();
  const { mutate: processText, isPending: isTextPending } = useProcessText();
  const { toast } = useToast();
  const [currentResult, setCurrentResult] = useState<ProcessAudioResponse | null>(null);
  const [inputText, setInputText] = useState("");

  const isPending = isAudioPending || isTextPending;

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

  const handleTextSubmit = () => {
    if (!inputText.trim()) return;
    
    processText(
      { text: inputText },
      {
        onSuccess: (data) => {
          setCurrentResult(data as ProcessAudioResponse);
          setInputText("");
          toast({
            title: "Translation Complete",
            description: "Your text has been translated successfully.",
          });
        },
        onError: (error) => {
          toast({
            title: "Translation Failed",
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
            
            {/* Interaction Section */}
            <div className="flex-shrink-0 flex flex-col items-center justify-center py-8 px-4 glass-panel rounded-3xl mb-8 border-t-2 border-t-primary/20">
              <div className="text-center mb-6 max-w-lg">
                <h2 className="font-display text-4xl font-extrabold mb-4 text-gradient">
                  Communicate
                </h2>
                <p className="text-muted-foreground text-lg leading-relaxed">
                  Record your voice or type text to translate and hear it in English and Telugu.
                </p>
              </div>

              <Tabs defaultValue="voice" className="w-full max-w-2xl">
                <TabsList className="grid w-full grid-cols-2 mb-8 bg-background/50 backdrop-blur border border-border/40">
                  <TabsTrigger value="voice" className="flex items-center gap-2">
                    <Mic className="w-4 h-4" />
                    Voice
                  </TabsTrigger>
                  <TabsTrigger value="text" className="flex items-center gap-2">
                    <Type className="w-4 h-4" />
                    Text
                  </TabsTrigger>
                </TabsList>
                
                <TabsContent value="voice" className="flex flex-col items-center justify-center py-4">
                  <RecordButton 
                    onAudioReady={handleAudioReady} 
                    isProcessing={isAudioPending} 
                  />
                </TabsContent>
                
                <TabsContent value="text" className="flex flex-col gap-4">
                  <Textarea
                    placeholder="Type the tribal language or any text here..."
                    className="min-h-[120px] bg-background/50 border-border/40 focus:border-primary/50 transition-colors"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                  />
                  <Button 
                    onClick={handleTextSubmit} 
                    disabled={isTextPending || !inputText.trim()}
                    className="w-full h-12 text-lg font-semibold bg-gradient-to-r from-primary to-accent hover:opacity-90 transition-opacity"
                  >
                    {isTextPending ? "Translating..." : "Translate & Speak"}
                  </Button>
                </TabsContent>
              </Tabs>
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
                    <p className="font-medium">Waiting for your input...</p>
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

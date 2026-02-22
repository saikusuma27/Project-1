import React from "react";
import { motion } from "framer-motion";
import { Languages, MessageSquare, Mic2 } from "lucide-react";
import { AudioPlayerButton } from "./AudioPlayerButton";
import { ScoreRing } from "./ScoreRing";
import type { ProcessAudioResponse } from "@shared/routes";

interface TranslationResultProps {
  data: ProcessAudioResponse;
}

export function TranslationResult({ data }: TranslationResultProps) {
  const container = {
    hidden: { opacity: 0, y: 20 },
    show: {
      opacity: 1,
      y: 0,
      transition: { staggerChildren: 0.1 }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <motion.div 
      variants={container}
      initial="hidden"
      animate="show"
      className="w-full max-w-3xl mx-auto space-y-6"
    >
      {/* Source & Pronunciation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div variants={item} className="md:col-span-2 glass-panel rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -mr-10 -mt-10 pointer-events-none" />
          <div className="flex items-center gap-2 mb-4">
            <Mic2 className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-lg">Source Audio</h3>
          </div>
          <p className="text-xl leading-relaxed text-foreground/90 italic">
            "{data.sourceText}"
          </p>
        </motion.div>

        <motion.div variants={item} className="glass-panel rounded-2xl p-6 flex flex-col items-center justify-center text-center">
          <h3 className="font-display font-medium text-sm text-muted-foreground mb-4 uppercase tracking-wider">Pronunciation</h3>
          <ScoreRing score={data.pronunciationScore} />
          <p className="mt-4 text-sm text-foreground/80 leading-snug">
            {data.pronunciationFeedback}
          </p>
        </motion.div>
      </div>

      {/* Translations */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* English */}
        <motion.div variants={item} className="glass-panel rounded-2xl p-6 border-t-2 border-t-accent/50 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Languages className="w-5 h-5 text-accent" />
              <h3 className="font-display font-semibold text-lg">English</h3>
            </div>
            {data.englishAudio && (
              <AudioPlayerButton base64Audio={data.englishAudio} label="Listen" />
            )}
          </div>
          <p className="text-lg text-foreground/90 leading-relaxed">
            {data.englishTranslation}
          </p>
        </motion.div>

        {/* Telugu */}
        <motion.div variants={item} className="glass-panel rounded-2xl p-6 border-t-2 border-t-primary/50 relative overflow-hidden group">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-primary" />
              <h3 className="font-display font-semibold text-lg">Telugu (తెలుగు)</h3>
            </div>
            {data.teluguAudio && (
              <AudioPlayerButton base64Audio={data.teluguAudio} label="వినండి" />
            )}
          </div>
          <p className="text-xl text-foreground/90 leading-relaxed font-sans">
            {data.teluguTranslation}
          </p>
        </motion.div>
      </div>
    </motion.div>
  );
}

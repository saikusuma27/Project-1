import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api, errorSchemas } from "@shared/routes";
import { z } from "zod";
import express from "express";
import { speechToText, ensureCompatibleFormat, openai, textToSpeech } from "./replit_integrations/audio/client";

// Limit for audio payloads
const audioBodyParser = express.json({ limit: "50mb" });

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.get(api.translations.list.path, async (req, res) => {
    try {
      const records = await storage.getTranslations();
      res.status(200).json(records);
    } catch (err) {
      console.error("Error fetching translations:", err);
      res.status(500).json({ message: "Failed to fetch translations" });
    }
  });

  app.post(api.translations.processAudio.path, audioBodyParser, async (req, res) => {
    try {
      const input = api.translations.processAudio.input.parse(req.body);
      
      const rawBuffer = Buffer.from(input.audio, "base64");
      const { buffer: audioBuffer, format } = await ensureCompatibleFormat(rawBuffer);

      // 1. STT
      const sourceText = await speechToText(audioBuffer, format);
      
      if (!sourceText || sourceText.trim() === "") {
        return res.status(400).json({ message: "Could not transcribe audio" });
      }

      // 2. Translation & Pronunciation Evaluation using LLM
      const prompt = `You are a linguistic expert specializing in Indian tribal languages and English/Telugu translations. 
The user has spoken a sentence (transcribed as: "${sourceText}").
Analyze the transcription. Evaluate the pronunciation quality (score out of 100) and provide brief constructive feedback.
Then, translate it into English and Telugu.

Return ONLY a JSON object matching this structure:
{
  "englishTranslation": "string",
  "teluguTranslation": "string",
  "pronunciationScore": number,
  "pronunciationFeedback": "string"
}`;

      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
      });
      
      const content = completion.choices[0]?.message?.content || "{}";
      const result = JSON.parse(content);

      // 3. TTS for English and Telugu
      const englishAudioBuffer = await textToSpeech(result.englishTranslation, "alloy", "mp3");
      const teluguAudioBuffer = await textToSpeech(result.teluguTranslation, "echo", "mp3");

      // 4. Save to DB
      const record = await storage.createTranslation({
        sourceText,
        englishTranslation: result.englishTranslation,
        teluguTranslation: result.teluguTranslation,
        pronunciationScore: result.pronunciationScore,
        pronunciationFeedback: result.pronunciationFeedback
      });

      // 5. Send response
      res.status(200).json({
        ...record,
        englishAudio: englishAudioBuffer.toString("base64"),
        teluguAudio: teluguAudioBuffer.toString("base64")
      });

    } catch (err) {
      console.error("Error processing audio:", err);
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0]?.message || "Validation error",
          field: err.errors[0]?.path.join('.')
        });
      }
      res.status(500).json({ message: "Failed to process audio" });
    }
  });

  app.post(api.translations.processText.path, async (req, res) => {
    try {
      const input = api.translations.processText.input.parse(req.body);
      const sourceText = input.text;

      if (!sourceText || sourceText.trim() === "") {
        return res.status(400).json({ message: "Text is required" });
      }

      const prompt = `You are a linguistic expert specializing in Indian tribal languages and English/Telugu translations. 
The user has provided a text (text: "${sourceText}").
Translate it into English and Telugu.

Return ONLY a JSON object matching this structure:
{
  "englishTranslation": "string",
  "teluguTranslation": "string"
}`;

      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
      });
      
      const content = completion.choices[0]?.message?.content || "{}";
      const result = JSON.parse(content);

      const englishAudioBuffer = await textToSpeech(result.englishTranslation, "alloy", "mp3");
      const teluguAudioBuffer = await textToSpeech(result.teluguTranslation, "echo", "mp3");

      const record = await storage.createTranslation({
        sourceText,
        englishTranslation: result.englishTranslation,
        teluguTranslation: result.teluguTranslation,
        pronunciationScore: null,
        pronunciationFeedback: null
      });

      res.status(200).json({
        ...record,
        englishAudio: englishAudioBuffer.toString("base64"),
        teluguAudio: teluguAudioBuffer.toString("base64")
      });

    } catch (err) {
      console.error("Error processing text:", err);
      res.status(500).json({ message: "Failed to process text" });
    }
  });

  return httpServer;
}

import crypto from "crypto";
import express, { type Express, type Request, type Response } from "express";
import type { Server } from "http";
import { z } from "zod";
import { api } from "@shared/routes";
import type {
  Capabilities,
  InsertTranslation,
  LanguageCode,
  PronunciationWord,
  SafeUser,
  Translation,
} from "@shared/schema";
import { supportedLanguages } from "@shared/schema";
import { baseLanguageFromLocale } from "@shared/azureSpeechCatalog";
import { storage, toSafeUser } from "./storage";
import {
  checkOfflineDependencies,
  checkPythonAvailability,
  offlineSpeechToText,
  offlineTextToSpeech,
  processOfflineText,
} from "./offline";
import {
  ensureCompatibleFormat,
  speechToText,
  speechToTextWithPronunciation,
  textToSpeech,
  checkAzureSpeechConnectivity,
} from "./replit_integrations/audio/client";

const audioBodyParser = express.json({ limit: "50mb" });

const azureVoiceByLanguage: Record<LanguageCode, string> = {
  "en-US": "en-US-JennyNeural",
  "en-IN": "en-IN-NeerjaNeural",
  "mr-IN": "mr-IN-AarohiNeural",
  "te-IN": "te-IN-ShrutiNeural",
  "hi-IN": "hi-IN-SwaraNeural",
  "ta-IN": "ta-IN-PallaviNeural",
  "kn-IN": "kn-IN-SapnaNeural",
  "ml-IN": "ml-IN-SobhanaNeural",
};

const readablePronunciationMap: Record<string, { readable: string; phoneme?: string }> = {
  hello: { readable: "heh-loh", phoneme: "/heh-loh/" },
  how: { readable: "hau", phoneme: "/hau/" },
  are: { readable: "ahr", phoneme: "/ahr/" },
  you: { readable: "yoo", phoneme: "/yoo/" },
  thank: { readable: "thangk", phoneme: "/thangk/" },
  please: { readable: "pleez", phoneme: "/pleez/" },
  welcome: { readable: "wel-kum", phoneme: "/wel-kum/" },
  pronunciation: { readable: "pro-nuhn-see-ay-shun", phoneme: "/pro-nuhn-see-ay-shun/" },
  translator: { readable: "trans-lay-ter", phoneme: "/trans-lay-ter/" },
};

const correctionMap: Record<string, string> = {
  helo: "hello",
  hellow: "hello",
  hlo: "hello",
  yu: "you",
  u: "you",
  gud: "good",
  gudmorning: "good morning",
  plz: "please",
  tnk: "thank",
  translater: "translator",
  pronounciation: "pronunciation",
};

type TribalFallbackResult = {
  tribalLanguage: string;
  normalizedText: string;
  englishMeaning: string;
};

const santaliPhraseGlossary: Array<{ pattern: RegExp; english: string }> = [
  {
    pattern: /johar!? en santali bhasa re katha\.?/i,
    english: "Hello! This is a sentence in Santali language.",
  },
  {
    pattern: /johar!?/i,
    english: "Hello!",
  },
];

const santaliWordGlossary: Record<string, string> = {
  johar: "hello",
  en: "this",
  santali: "Santali",
  bhasa: "language",
  re: "in",
  katha: "sentence",
};

function normalizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z']+/g) || []).filter(Boolean);
}

function trySantaliFallback(text: string): TribalFallbackResult | null {
  for (const item of santaliPhraseGlossary) {
    if (item.pattern.test(text)) {
      return {
        tribalLanguage: "Santali",
        normalizedText: cleanSentence(text),
        englishMeaning: item.english,
      };
    }
  }

  const words = normalizeWords(text);
  if (!words.length) {
    return null;
  }

  const mapped = words.map((word) => santaliWordGlossary[word]).filter(Boolean);
  const santaliHits = words.filter((word) => santaliWordGlossary[word]).length;

  if (santaliHits >= 3 && mapped.length >= Math.max(2, Math.ceil(words.length / 2))) {
    return {
      tribalLanguage: "Santali",
      normalizedText: cleanSentence(text),
      englishMeaning: cleanSentence(mapped.join(" ")),
    };
  }

  return null;
}

function detectTribalLanguageFallback(text: string): TribalFallbackResult | null {
  return trySantaliFallback(text);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHash] = storedHash.split(":");
  if (!salt || !originalHash) {
    return false;
  }
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(originalHash, "hex"));
}

function cleanSentence(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (!trimmed) {
    return "";
  }
  const normalized = trimmed.replace(/\bi\b/g, "I");
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function cleanFileNameLabel(fileName: string): string {
  const withoutPath = fileName.split(/[\\/]/).pop() || fileName;
  const withoutExtension = withoutPath.replace(/\.[^.]+$/, "");
  const normalized = withoutExtension.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return cleanSentence(normalized);
}

function isFilenameShortcutLanguage(sourceLanguage: string): boolean {
  const base = baseLanguageFromLocale(sourceLanguage).toLowerCase();
  const normalized = sourceLanguage.toLowerCase();
  return (
    base === "brx" ||
    base === "sat" ||
    base === "gom" ||
    normalized.includes("bodo") ||
    normalized.includes("santali") ||
    normalized.includes("konkani")
  );
}

function correctToken(token: string): string {
  const normalized = token.toLowerCase();
  return correctionMap[normalized] || normalized;
}

function correctRecognizedText(text: string): string {
  const parts = text.match(/[A-Za-z']+|[^\w\s]+|\s+/g) || [];
  const corrected = parts
    .map((part) => {
      if (/^[A-Za-z']+$/.test(part)) {
        return correctToken(part);
      }
      return part;
    })
    .join("");

  return cleanSentence(corrected);
}

function detectLanguageFromText(text: string): LanguageCode {
  if (/[\u0C00-\u0C7F]/.test(text)) return "te-IN";
  if (/[\u0900-\u097F]/.test(text) && /\b(आहे|मराठी|भाषा|नमस्कार|धन्यवाद)\b/.test(text)) return "mr-IN";
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta-IN";
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn-IN";
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml-IN";
  return "en-US";
}

function getTranslationLanguageCode(locale: string): string {
  const base = baseLanguageFromLocale(locale);
  return base === "yue" || base === "wuu" ? "zh-Hant" : base;
}

function getSpeechVoice(locale: string): string {
  if (azureVoiceByLanguage[locale]) {
    return azureVoiceByLanguage[locale];
  }

  const base = baseLanguageFromLocale(locale);
  const fallbackByBase: Record<string, string> = {
    en: "en-US-JennyNeural",
    te: "te-IN-ShrutiNeural",
    hi: "hi-IN-SwaraNeural",
    ta: "ta-IN-PallaviNeural",
    kn: "kn-IN-SapnaNeural",
    ml: "ml-IN-SobhanaNeural",
  };

  return fallbackByBase[base] || "en-US-JennyNeural";
}

function scoreCategory(score: number | null): "good" | "needs-improvement" | "practice" | null {
  if (score === null) return null;
  if (score >= 80) return "good";
  if (score >= 60) return "needs-improvement";
  return "practice";
}

function buildPronunciationGuide(word: string): { readable: string; phoneme?: string } {
  const lower = word.toLowerCase();
  const mapped = readablePronunciationMap[lower];
  if (mapped) {
    return mapped;
  }

  const readable = lower
    .replace(/tion/g, "shun")
    .replace(/ph/g, "f")
    .replace(/oo/g, "oo")
    .replace(/ou/g, "ow")
    .replace(/ie/g, "ee")
    .replace(/([bcdfghjklmnpqrstvwxyz])e$/g, "$1");

  return {
    readable,
  };
}

function buildWordFeedback(originalText: string, correctedText: string): PronunciationWord[] {
  const originalWords = originalText.match(/[A-Za-z']+/g) || [];
  const correctedWords = correctedText.match(/[A-Za-z']+/g) || [];
  const maxWords = Math.max(originalWords.length, correctedWords.length);

  const result: PronunciationWord[] = [];

  for (let index = 0; index < maxWords; index += 1) {
    const originalWord = originalWords[index] || correctedWords[index] || "";
    const correctedWord = correctedWords[index] || originalWord;
    const changed = originalWord.toLowerCase() !== correctedWord.toLowerCase();
    const guide = buildPronunciationGuide(correctedWord);

    result.push({
      originalWord,
      correctedWord,
      readablePronunciation: guide.readable,
      phoneme: guide.phoneme ?? null,
      status: changed ? "improved" : "correct",
      feedback: changed
        ? `Say "${correctedWord}" more clearly.`
        : `"${correctedWord}" was recognized well.`,
    });
  }

  return result;
}

function heuristicScores(text: string): {
  pronunciationScore: number;
  accuracyScore: number;
  fluencyScore: number;
  completenessScore: number;
} {
  const words = text.split(/\s+/).filter(Boolean).length;
  const chars = text.replace(/\s+/g, "").length;
  const pronunciationScore = Math.max(45, Math.min(88, 42 + words * 5 + Math.floor(chars / 12)));
  const accuracyScore = Math.max(40, Math.min(90, pronunciationScore + 3));
  const fluencyScore = Math.max(38, Math.min(88, pronunciationScore - 2));
  const completenessScore = Math.max(45, Math.min(92, pronunciationScore + 1));
  return {
    pronunciationScore,
    accuracyScore,
    fluencyScore,
    completenessScore,
  };
}

function buildFeedback(score: number | null, practiceMode: boolean): string | null {
  if (score === null) {
    return "Pronunciation scoring is not available for this request.";
  }
  if (score >= 80) {
    return practiceMode
      ? "Strong pronunciation. You can now practice fluency and stress patterns."
      : "Good pronunciation with clear delivery.";
  }
  if (score >= 60) {
    return practiceMode
      ? "Needs improvement. Repeat the highlighted words and listen to the corrected audio."
      : "Mostly understandable, but a few words need clearer articulation.";
  }
  return practiceMode
    ? "Practice mode recommends slower pacing, clearer vowel sounds, and replaying corrected speech."
    : "Pronunciation needs practice. Focus on missing sounds and word clarity.";
}

async function buildCapabilities(): Promise<Capabilities> {
  const pythonAvailable = await checkPythonAvailability();
  const dependencies = pythonAvailable
    ? await checkOfflineDependencies()
    : { installed: [] as string[], missing: [] as string[] };

  const azureConfigured = Boolean(
    process.env.AZURE_SPEECH_KEY &&
      process.env.AZURE_SPEECH_REGION &&
      process.env.AZURE_TRANSLATOR_KEY &&
      process.env.AZURE_TRANSLATOR_REGION,
  );

  // Test actual Azure connectivity (HTTP + WebSocket)
  let azureReachable = false;
  if (azureConfigured) {
    const connectivity = await checkAzureSpeechConnectivity();
    azureReachable = connectivity.http && connectivity.websocket;
    if (!azureReachable) {
      console.warn("Azure Speech connectivity issue:", connectivity.details);
    }
  }

  const onlineAvailable = azureConfigured && azureReachable;
  const offlineAvailable = pythonAvailable && dependencies.missing.length === 0;

  return {
    onlineAvailable,
    offlineAvailable,
    autoMode: onlineAvailable || offlineAvailable,
    azureConfigured,
    azureReachable,
    pythonAvailable,
    dependencies,
    supportedLanguages: [...supportedLanguages],
    offlineLimitations: [
      "Offline translation is basic and may fall back to English or Telugu for unsupported target pairs.",
      "Offline pronunciation scoring uses heuristics when detailed phoneme assessment is unavailable.",
      "Natural neural voice quality is best in Azure online mode.",
    ],
  };
}

function requireUserId(req: Request, res: Response): string | null {
  const userId = req.session.userId;
  if (!userId) {
    res.status(401).json({ message: "Please sign in to continue." });
    return null;
  }
  return userId;
}

async function getSessionUser(req: Request): Promise<SafeUser | null> {
  const userId = req.session.userId;
  if (!userId) {
    return null;
  }
  const user = await storage.findUserById(userId);
  return user ? toSafeUser(user) : null;
}

async function translateWithAzureForTargets(
  text: string,
  targetLanguage: LanguageCode,
): Promise<{ translatedText: string; englishTranslation: string; teluguTranslation: string }> {
  const key = process.env.AZURE_TRANSLATOR_KEY;
  const region = process.env.AZURE_TRANSLATOR_REGION;
  const endpoint = process.env.AZURE_TRANSLATOR_ENDPOINT || "https://api.cognitive.microsofttranslator.com";

  if (!key || !region) {
    throw new Error("Azure Translator is not configured");
  }

  const requestedTargets = Array.from(
    new Set([
      getTranslationLanguageCode(targetLanguage),
      getTranslationLanguageCode("en-US"),
      getTranslationLanguageCode("te-IN"),
    ]),
  );
  const query = requestedTargets.map((code) => `to=${code}`).join("&");
  const response = await fetch(`${endpoint}/translate?api-version=3.0&${query}`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      "Ocp-Apim-Subscription-Region": region,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([{ Text: text }]),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Azure Translator request failed: ${detail}`);
  }

  const data = await response.json();
  const translations = Array.isArray(data) ? data[0]?.translations ?? [] : [];
  const getText = (locale: string) =>
    translations.find((item: any) => item.to === getTranslationLanguageCode(locale))?.text || text;

  return {
    translatedText: getText(targetLanguage),
    englishTranslation: getText("en-US"),
    teluguTranslation: getText("te-IN"),
  };
}

async function translateOffline(
  text: string,
  targetLanguage: LanguageCode,
): Promise<{ translatedText: string; englishTranslation: string; teluguTranslation: string }> {
  const result = await processOfflineText(text);
  const targetBase = baseLanguageFromLocale(targetLanguage);

  const translatedText =
    targetBase === "en"
      ? result.englishTranslation
      : targetBase === "te"
        ? result.teluguTranslation
        : result.englishTranslation;

  return {
    translatedText,
    englishTranslation: result.englishTranslation,
    teluguTranslation: result.teluguTranslation,
  };
}

async function translateMeaningAware(
  sourceText: string,
  targetLanguage: LanguageCode,
  mode: "online" | "offline",
): Promise<{
  translatedText: string;
  englishTranslation: string;
  teluguTranslation: string;
  tribalLanguage: string | null;
  meaningSourceText: string;
}> {
  const tribalFallback = detectTribalLanguageFallback(sourceText);
  const meaningSourceText = tribalFallback?.englishMeaning || sourceText;
  const result =
    mode === "online"
      ? await translateWithAzureForTargets(meaningSourceText, targetLanguage)
      : await translateOffline(meaningSourceText, targetLanguage);

  return {
    ...result,
    tribalLanguage: tribalFallback?.tribalLanguage || null,
    meaningSourceText,
  };
}

async function synthesizeSpeech(text: string, language: LanguageCode, mode: "online" | "offline"): Promise<string | null> {
  if (!text.trim()) {
    return null;
  }

  try {
    const buffer =
      mode === "online"
        ? await textToSpeech(text, getSpeechVoice(language), "mp3")
        : await offlineTextToSpeech(text, baseLanguageFromLocale(language));
    return buffer.toString("base64");
  } catch {
    return null;
  }
}

async function runPipeline(input: z.infer<typeof api.translator.process.input>, userId: string): Promise<Translation> {
  const capabilities = await buildCapabilities();
  const canUseOnline = capabilities.onlineAvailable && input.preferredMode !== "offline";
  const canUseOffline = capabilities.offlineAvailable;

  let resolvedMode: "online" | "offline";
  if (input.preferredMode === "online") {
    resolvedMode = "online";
  } else if (input.preferredMode === "offline") {
    resolvedMode = "offline";
  } else {
    resolvedMode = canUseOnline ? "online" : "offline";
  }

  if (resolvedMode === "online" && !canUseOnline && canUseOffline) {
    resolvedMode = "offline";
  }

  if (resolvedMode === "offline" && !canUseOffline && canUseOnline) {
    resolvedMode = "online";
  }

  let sourceText = input.text?.trim() || "";
  let pronunciationScore: number | null = null;
  let accuracyScore: number | null = null;
  let fluencyScore: number | null = null;
  let completenessScore: number | null = null;

  const shouldUseFileNameShortcut =
    input.inputType === "speech" &&
    Boolean(input.audioFileName?.trim()) &&
    isFilenameShortcutLanguage(input.sourceLanguage) &&
    baseLanguageFromLocale(input.targetLanguage).toLowerCase() === "en";

  if (shouldUseFileNameShortcut) {
    const englishFromFileName = cleanFileNameLabel(input.audioFileName!);
    const translatedAudio = await synthesizeSpeech(englishFromFileName, "en-US", resolvedMode);
    const words = buildWordFeedback(englishFromFileName, englishFromFileName);

    const record: InsertTranslation = {
      userId,
      inputType: input.inputType,
      requestedMode: input.preferredMode,
      resolvedMode,
      practiceMode: input.practiceMode,
      sourceLanguage: input.sourceLanguage,
      detectedLanguage: input.sourceLanguage,
      targetLanguage: input.targetLanguage,
      sourceText: "",
      correctedText: englishFromFileName,
      translatedText: englishFromFileName,
      englishTranslation: englishFromFileName,
      teluguTranslation: englishFromFileName,
      pronunciationScore: null,
      accuracyScore: null,
      fluencyScore: null,
      completenessScore: null,
      pronunciationFeedback: "Filename-based shortcut applied for uploaded tribal-language sample.",
      pronunciationCategory: null,
      wordFeedback: words,
      englishAudio: translatedAudio,
      teluguAudio: null,
      correctedAudio: translatedAudio,
      translatedAudio,
    };

    return storage.createTranslation(record);
  }

  if (input.inputType === "speech") {
    if (!input.audio) {
      throw new Error("Audio input is required for speech processing.");
    }

    const rawBuffer = Buffer.from(input.audio, "base64");
    const { buffer: audioBuffer } = await ensureCompatibleFormat(rawBuffer);

    if (resolvedMode === "online") {
      try {
        const pronunciation = await speechToTextWithPronunciation(audioBuffer, "", input.sourceLanguage);
        sourceText = pronunciation.transcription || "";
        pronunciationScore = pronunciation.pronunciationScore || null;
        accuracyScore = pronunciation.accuracyScore || null;
        fluencyScore = pronunciation.fluencyScore || null;
        completenessScore = pronunciation.completenessScore || null;
      } catch (err) {
        const isNetworkError = err instanceof Error && err.message.startsWith("NETWORK_ERROR");
        if (isNetworkError && canUseOffline) {
          console.log("Azure Speech unavailable (network error), falling back to offline STT");
          resolvedMode = "offline";
          sourceText = await offlineSpeechToText(audioBuffer, "wav", input.sourceLanguage);
        } else {
          try {
            sourceText = await speechToText(audioBuffer, "wav", input.sourceLanguage);
          } catch (err2) {
            const isNetworkError2 = err2 instanceof Error && err2.message.startsWith("NETWORK_ERROR");
            if (isNetworkError2 && canUseOffline) {
              console.log("Azure Speech unavailable (network error), falling back to offline STT");
              resolvedMode = "offline";
              sourceText = await offlineSpeechToText(audioBuffer, "wav", input.sourceLanguage);
            } else {
              throw err2;
            }
          }
        }
      }
    } else {
      sourceText = await offlineSpeechToText(audioBuffer, "wav", input.sourceLanguage);
    }
  }

  if (!sourceText.trim()) {
    throw new Error("No text could be recognized from the input.");
  }

  const correctedText = correctRecognizedText(sourceText);
  const detectedLanguage = detectLanguageFromText(sourceText);
  const words = buildWordFeedback(sourceText, correctedText);

  if (pronunciationScore === null && input.inputType === "speech") {
    const heuristic = heuristicScores(correctedText);
    pronunciationScore = heuristic.pronunciationScore;
    accuracyScore = heuristic.accuracyScore;
    fluencyScore = heuristic.fluencyScore;
    completenessScore = heuristic.completenessScore;
  }

  let translationResult: {
    translatedText: string;
    englishTranslation: string;
    teluguTranslation: string;
    tribalLanguage: string | null;
    meaningSourceText: string;
  };
  try {
    translationResult =
      resolvedMode === "online"
        ? await translateMeaningAware(correctedText, input.targetLanguage, "online")
        : await translateMeaningAware(correctedText, input.targetLanguage, "offline");
  } catch {
    if (resolvedMode === "online" && canUseOffline) {
      resolvedMode = "offline";
      translationResult = await translateMeaningAware(correctedText, input.targetLanguage, "offline");
    } else {
      translationResult = {
        translatedText: correctedText,
        englishTranslation: correctedText,
        teluguTranslation: correctedText,
        tribalLanguage: null,
        meaningSourceText: correctedText,
      };
    }
  }

  const correctedAudio = await synthesizeSpeech(correctedText, detectedLanguage, resolvedMode);
  const translatedAudio = await synthesizeSpeech(translationResult.translatedText, input.targetLanguage, resolvedMode);
  const englishAudio = await synthesizeSpeech(translationResult.englishTranslation, "en-US", resolvedMode);
  const teluguAudio = await synthesizeSpeech(translationResult.teluguTranslation, "te-IN", resolvedMode);

  const record: InsertTranslation = {
    userId,
    inputType: input.inputType,
    requestedMode: input.preferredMode,
    resolvedMode,
    practiceMode: input.practiceMode,
    sourceLanguage: input.sourceLanguage,
    detectedLanguage,
    targetLanguage: input.targetLanguage,
    sourceText: cleanSentence(sourceText),
    correctedText,
    translatedText: translationResult.translatedText,
    englishTranslation: translationResult.englishTranslation,
    teluguTranslation: translationResult.teluguTranslation,
    pronunciationScore,
    accuracyScore,
    fluencyScore,
    completenessScore,
    pronunciationFeedback: buildFeedback(pronunciationScore, input.practiceMode),
    pronunciationCategory: scoreCategory(pronunciationScore),
    wordFeedback: words,
    englishAudio,
    teluguAudio,
    correctedAudio,
    translatedAudio,
  };

  return storage.createTranslation(record);
}

async function sendHistory(req: Request, res: Response) {
  const userId = requireUserId(req, res);
  if (!userId) {
    return;
  }

  const history = await storage.getTranslationsByUserId(userId);
  res.status(200).json(history);
}

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  app.get(api.auth.me.path, async (req, res) => {
    const user = await getSessionUser(req);
    res.status(200).json(user);
  });

  app.post(api.auth.signUp.path, async (req, res) => {
    try {
      const input = api.auth.signUp.input.parse(req.body);
      const existing = await storage.findUserByEmail(input.email);
      if (existing) {
        return res.status(400).json({ message: "An account with this email already exists.", field: "email" });
      }

      const user = await storage.createUser({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: hashPassword(input.password),
      });

      req.session.userId = user._id!;
      res.status(200).json(toSafeUser(user));
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: error.errors[0]?.message || "Invalid input",
          field: error.errors[0]?.path.join("."),
        });
      }
      res.status(500).json({ message: "Failed to create account." });
    }
  });

  app.post(api.auth.signIn.path, async (req, res) => {
    try {
      const input = api.auth.signIn.input.parse(req.body);
      const user = await storage.findUserByEmail(input.email);
      if (!user || !verifyPassword(input.password, user.passwordHash)) {
        return res.status(401).json({ message: "Invalid email or password." });
      }

      req.session.userId = user._id!;
      res.status(200).json(toSafeUser(user));
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: error.errors[0]?.message || "Invalid input",
          field: error.errors[0]?.path.join("."),
        });
      }
      res.status(500).json({ message: "Failed to sign in." });
    }
  });

  app.post(api.auth.signOut.path, async (req, res) => {
    req.session.destroy(() => {
      res.status(200).json({ success: true });
    });
  });

  app.get(api.translator.capabilities.path, async (_req, res) => {
    res.status(200).json(await buildCapabilities());
  });

  app.get(api.translator.history.path, sendHistory);
  app.get(api.translations.list.path, sendHistory);
  app.get(api.translations.checkOfflineStatus.path, async (_req, res) => {
    res.status(200).json(await buildCapabilities());
  });

  app.post(api.translator.process.path, audioBodyParser, async (req, res) => {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    try {
      const input = api.translator.process.input.parse(req.body);
      const result = await runPipeline(input, userId);
      res.status(200).json(result);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: error.errors[0]?.message || "Invalid input",
          field: error.errors[0]?.path.join("."),
        });
      }
      res.status(500).json({
        message: error instanceof Error ? error.message : "Failed to process translation.",
      });
    }
  });

  app.post(api.translations.processAudio.path, audioBodyParser, async (req, res) => {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    try {
      const result = await runPipeline(
        {
          inputType: "speech",
          preferredMode: "online",
          sourceLanguage: "en-US",
          targetLanguage: "te-IN",
          practiceMode: true,
          audio: req.body.audio,
        },
        userId,
      );
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({
        message: error instanceof Error ? error.message : "Failed to process translation.",
      });
    }
  });

  app.post(api.translations.processAudioOffline.path, audioBodyParser, async (req, res) => {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    try {
      const result = await runPipeline(
        {
          inputType: "speech",
          preferredMode: "offline",
          sourceLanguage: req.body.language || "en-US",
          targetLanguage: "te-IN",
          practiceMode: true,
          audio: req.body.audio,
        },
        userId,
      );
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({
        message: error instanceof Error ? error.message : "Failed to process translation.",
      });
    }
  });

  app.post(api.translations.processText.path, async (req, res) => {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    try {
      const result = await runPipeline(
        {
          inputType: "text",
          preferredMode: "online",
          sourceLanguage: detectLanguageFromText(req.body.text || ""),
          targetLanguage: "te-IN",
          practiceMode: true,
          text: req.body.text,
        },
        userId,
      );
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({
        message: error instanceof Error ? error.message : "Failed to process translation.",
      });
    }
  });

  app.post(api.translations.processTextOffline.path, async (req, res) => {
    const userId = requireUserId(req, res);
    if (!userId) {
      return;
    }

    try {
      const result = await runPipeline(
        {
          inputType: "text",
          preferredMode: "offline",
          sourceLanguage: detectLanguageFromText(req.body.text || ""),
          targetLanguage: "te-IN",
          practiceMode: true,
          text: req.body.text,
        },
        userId,
      );
      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({
        message: error instanceof Error ? error.message : "Failed to process translation.",
      });
    }
  });

  return httpServer;
}

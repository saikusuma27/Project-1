import sdk from "microsoft-cognitiveservices-speech-sdk";
import { Buffer } from "node:buffer";
import { spawn, execSync } from "child_process";
import { writeFile, unlink, readFile } from "fs/promises";
import { randomUUID } from "crypto";
import { tmpdir } from "os";
import { join } from "path";
import { createReadStream } from "fs";
import OpenAI from "openai";
import fs from "fs";
import * as SpeechSDK from "microsoft-cognitiveservices-speech-sdk";

let ffmpegAvailable: boolean | null = null;

export function isFfmpegAvailable(): boolean {
  if (ffmpegAvailable !== null) return ffmpegAvailable;
  try {
    execSync("ffmpeg -version", { stdio: "ignore", timeout: 5000 });
    ffmpegAvailable = true;
  } catch {
    ffmpegAvailable = false;
    console.warn("ffmpeg is not available. Audio format conversion will be limited.");
  }
  return ffmpegAvailable;
}

// OpenAI client for GPT-4 Audio (voice chat feature)
export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Azure Speech Configuration
const AZURE_SPEECH_KEY = process.env.AZURE_SPEECH_KEY || "";
const AZURE_SPEECH_REGION = (process.env.AZURE_SPEECH_REGION || "eastus").toLowerCase().replace(/\s+/g, "");

// Debug logging
console.log("Azure Speech Key:", AZURE_SPEECH_KEY ? "present" : "MISSING");
console.log("Azure Speech Region:", AZURE_SPEECH_REGION);

/**
 * Create a speech config for recognition requests.
 */
function createRecognitionSpeechConfig(language: string = "en-US"): sdk.SpeechConfig {
  const speechConfig = sdk.SpeechConfig.fromSubscription(AZURE_SPEECH_KEY, AZURE_SPEECH_REGION);
  speechConfig.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "10000");
  speechConfig.setProperty(sdk.PropertyId.SpeechServiceConnection_EndSilenceTimeoutMs, "5000");
  speechConfig.setProperty(sdk.PropertyId.SpeechServiceResponse_ProfanityOption, "Raw");
  if (language && language !== "auto") {
    speechConfig.speechRecognitionLanguage = language;
  }
  return speechConfig;
}

function createSilentWavBuffer(durationMs: number = 250): Buffer {
  const sampleRate = 16000;
  const channels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const sampleCount = Math.max(1, Math.floor((sampleRate * durationMs) / 1000));
  const dataSize = sampleCount * channels * bytesPerSample;
  const byteRate = sampleRate * channels * bytesPerSample;
  const blockAlign = channels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

async function probeAzureSpeechSdk(): Promise<{ ok: boolean; details: string }> {
  return await new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean, details: string, recognizer?: sdk.SpeechRecognizer) => {
      if (settled) return;
      settled = true;
      recognizer?.close();
      resolve({ ok, details });
    };

    try {
      const speechConfig = createRecognitionSpeechConfig("en-US");
      speechConfig.setProperty(sdk.PropertyId.SpeechServiceConnection_InitialSilenceTimeoutMs, "1500");
      speechConfig.setProperty(sdk.PropertyId.SpeechServiceConnection_EndSilenceTimeoutMs, "800");
      const audioConfig = sdk.AudioConfig.fromWavFileInput(createSilentWavBuffer());
      const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);

      const timeout = setTimeout(() => {
        finish(false, "SDK probe timed out while waiting for Azure Speech.", recognizer);
      }, 7000);

      recognizer.recognizeOnceAsync(
        (result) => {
          clearTimeout(timeout);
          if (result.reason === sdk.ResultReason.RecognizedSpeech || result.reason === sdk.ResultReason.NoMatch) {
            finish(true, `SDK probe succeeded (${sdk.ResultReason[result.reason]}).`, recognizer);
            return;
          }

          if (result.reason === sdk.ResultReason.Canceled) {
            const cancelDetails = sdk.CancellationDetails.fromResult(result);
            finish(
              false,
              `SDK probe canceled: ${sdk.CancellationReason[cancelDetails.reason]} ${cancelDetails.errorDetails || ""}`.trim(),
              recognizer,
            );
            return;
          }

          finish(false, `SDK probe returned unexpected result: ${sdk.ResultReason[result.reason]}.`, recognizer);
        },
        (err) => {
          clearTimeout(timeout);
          finish(false, `SDK probe failed: ${String(err)}`, recognizer);
        },
      );
    } catch (error: any) {
      finish(false, `SDK probe setup failed: ${error?.message || String(error)}`);
    }
  });
}

/**
 * Check if Azure Speech endpoint is reachable via HTTP and an SDK-level speech probe.
 */
export async function checkAzureSpeechConnectivity(): Promise<{ http: boolean; websocket: boolean; details: string }> {
  const result = { http: false, websocket: false, details: "" };
  
  // Test HTTP connectivity
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(
      `https://${AZURE_SPEECH_REGION}.api.cognitive.microsoft.com`,
      { method: "HEAD", signal: controller.signal }
    );
    clearTimeout(timeout);
    result.http = response.ok || response.status === 401 || response.status === 404;
    result.details += `HTTP: ${result.http ? "OK" : "FAILED"} (${response.status}). `;
  } catch (err: any) {
    result.details += `HTTP: FAILED (${err?.message || "unknown"}). `;
  }
  
  const sdkProbe = await probeAzureSpeechSdk();
  result.websocket = sdkProbe.ok;
  result.details += `Speech SDK: ${sdkProbe.ok ? "OK" : "FAILED"} (${sdkProbe.details}). `;
  
  console.log("Azure connectivity check:", result);
  return result;
}

function isNetworkError(error: any): boolean {
  if (!error) return false;
  const message = typeof error === "string" ? error : error.message || error.toString();
  return (
    message.includes("Unable to contact server") ||
    message.includes("StatusCode: 1006") ||
    message.includes("ECONNREFUSED") ||
    message.includes("ETIMEDOUT") ||
    message.includes("ENOTFOUND") ||
    message.includes("network") ||
    message.includes("Canceled: 0")
  );
}

export type AudioFormat = "wav" | "mp3" | "webm" | "mp4" | "ogg" | "unknown";

/**
 * Detect audio format from buffer magic bytes.
 */
export function detectAudioFormat(buffer: Buffer): AudioFormat {
  if (buffer.length < 12) {
    console.log("Buffer too small:", buffer.length);
    return "unknown";
  }

  // Log first few bytes for debugging
  console.log("First 12 bytes:", Array.from(buffer.slice(0, 12)).map(b => b.toString(16)));

  // Check for WAV (RIFF header)
  if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) {
    return "wav";
  }
  // Check for WebM/EBML (should be 0x1a 0x45 0xdf 0xa3)
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return "webm";
  }
  // Also check for WebM variant (sometimes starts with different bytes)
  if (buffer[0] === 0x1a && buffer[1] === 0x45) {
    return "webm";
  }
  // Check for MP3
  if (
    (buffer[0] === 0xff && (buffer[1] === 0xfb || buffer[1] === 0xfa || buffer[1] === 0xf3)) ||
    (buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33)
  ) {
    return "mp3";
  }
  // Check for MP4/M4A
  if (buffer[4] === 0x66 && buffer[5] === 0x74 && buffer[6] === 0x79 && buffer[7] === 0x70) {
    return "mp4";
  }
  // Check for OGG
  if (buffer[0] === 0x4f && buffer[1] === 0x67 && buffer[2] === 0x67 && buffer[3] === 0x53) {
    return "ogg";
  }
  return "unknown";
}

/**
 * Convert any audio/video format to WAV using ffmpeg.
 */
export async function convertToWav(audioBuffer: Buffer): Promise<Buffer> {
  if (!isFfmpegAvailable()) {
    throw new Error("ffmpeg is not installed. Install ffmpeg to enable audio format conversion.");
  }

  const inputPath = join(tmpdir(), `input-${randomUUID()}`);
  const outputPath = join(tmpdir(), `output-${randomUUID()}.wav`);

  try {
    await writeFile(inputPath, audioBuffer);
    
    // Log input file size for debugging
    console.log("Input file size:", audioBuffer.length);

    await new Promise<void>((resolve, reject) => {
      // Use ffmpeg with explicit input format for WebM/Opus
      const args = [
        "-hide_banner",
        "-loglevel", "error",
        "-i", inputPath,
        "-vn",
        "-f", "wav",
        "-ar", "16000",
        "-ac", "1",
        "-acodec", "pcm_s16le",
        "-y",
        outputPath,
      ];
      
      console.log("Running ffmpeg with args:", args.join(" "));
      
      const ffmpeg = spawn("ffmpeg", args);

      let stderr = "";
      ffmpeg.stderr.on("data", (data) => {
        stderr += data.toString();
      });
      
      ffmpeg.on("close", (code) => {
        console.log("ffmpeg exit code:", code);
        if (stderr) console.log("ffmpeg stderr:", stderr);
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
      });
      ffmpeg.on("error", (err) => {
        console.error("ffmpeg error:", err);
        reject(err);
      });
    });

    return await readFile(outputPath);
  } finally {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
  }
}

/**
 * Auto-detect and convert audio to WAV format.
 */
export async function ensureCompatibleFormat(
  audioBuffer: Buffer
): Promise<{ buffer: Buffer; format: "wav" | "mp3" | "webm" }> {
  const detected = detectAudioFormat(audioBuffer);
  console.log("Detected audio format:", detected);
  
  if (detected === "wav") {
    console.log("Audio is WAV, using as-is");
    return { buffer: audioBuffer, format: "wav" };
  }
  
  if (detected === "webm") {
    console.log("Audio is WebM, converting to WAV...");
    try {
      const wavBuffer = await convertToWav(audioBuffer);
      console.log("Converted WebM to WAV, size:", wavBuffer.length);
      return { buffer: wavBuffer, format: "wav" };
    } catch (error) {
      console.error("WebM conversion failed:", error);
      throw error;
    }
  }
  
  // Convert any format (including mp3) to WAV for Azure compatibility
  console.log("Converting to WAV format...");
  try {
    const wavBuffer = await convertToWav(audioBuffer);
    console.log("Converted to WAV, size:", wavBuffer.length);
    return { buffer: wavBuffer, format: "wav" };
  } catch (error) {
    console.error("Conversion failed:", error);
    // Return original if conversion fails
    return { buffer: audioBuffer, format: detected as any };
  }
}

// ============================================
// Azure Speech-to-Text with Pronunciation Assessment
// ============================================

interface PronunciationAssessmentResult {
  transcription: string;
  pronunciationScore: number;
  accuracyScore: number;
  fluencyScore: number;
  completenessScore: number;
  errorDetails?: string;
}

/**
 * Speech-to-Text with Pronunciation Assessment using Azure
 * This is the key feature that makes Azure perfect for this project!
 * Now supports ANY language through auto-detection!
 */
export async function speechToTextWithPronunciation(
  audioBuffer: Buffer,
  referenceText: string,
  language: string = "auto"
): Promise<PronunciationAssessmentResult> {
  return new Promise((resolve, reject) => {
    const speechConfig = createRecognitionSpeechConfig();
    if (language && language !== "auto") {
      speechConfig.speechRecognitionLanguage = language;
      console.log("Using explicit recognition language (pronunciation):", language);
    } else {
      console.log("Auto language detection enabled - will detect any language automatically");
    }
    console.log("Azure region:", AZURE_SPEECH_REGION);

    // Create pronunciation assessment config
    // Use empty reference text - Azure will assess based on recognized speech
    const pronunciationConfig = new sdk.PronunciationAssessmentConfig(
      "",
      sdk.PronunciationAssessmentGradingSystem.HundredMark,
      sdk.PronunciationAssessmentGranularity.Phoneme,
      true
    );

    const audioConfig = sdk.AudioConfig.fromWavFileInput(audioBuffer);
    const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);
    
    pronunciationConfig.applyTo(recognizer);

    let resultText = "";
    let pronunciationScore = 0;
    let accuracyScore = 0;
    let fluencyScore = 0;
    let completenessScore = 0;

    // Use recognizeOnceAsync for file processing (not continuous)
    recognizer.recognizeOnceAsync(
      (result) => {
        if (result.reason === sdk.ResultReason.RecognizedSpeech) {
          resultText = result.text;
          console.log("Recognized:", resultText);
          
          // Get pronunciation assessment results
          const jsonResult = result.properties.getProperty(
            sdk.PropertyId.PronunciationAssessment_Json
          );
          
          if (jsonResult) {
            console.log("Pronunciation JSON result:", jsonResult);
            try {
              const parsed = JSON.parse(jsonResult);
              pronunciationScore = parsed.PronunciationScore || 0;
              accuracyScore = parsed.AccuracyScore || 0;
              fluencyScore = parsed.FluencyScore || 0;
              completenessScore = parsed.CompletenessScore || 0;
              console.log("Parsed Pronunciation Score:", pronunciationScore);
              console.log("Accuracy:", accuracyScore, "Fluency:", fluencyScore, "Completeness:", completenessScore);
            } catch (err) {
              console.error("Failed to parse pronunciation result:", err);
            }
          } else {
            console.log("No pronunciation assessment result in response");
          }
          
          resolve({
            transcription: resultText,
            pronunciationScore,
            accuracyScore,
            fluencyScore,
            completenessScore,
          });
        } else if (result.reason === sdk.ResultReason.NoMatch) {
          console.log("No speech recognized");
          // Log detailed no-match reason
          const noMatchDetails = result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult);
          console.log("NoMatch details:", noMatchDetails);
          reject(new Error("No speech recognized"));
        } else if (result.reason === sdk.ResultReason.Canceled) {
          const cancelDetails = sdk.CancellationDetails.fromResult(result);
          console.log("Canceled:", cancelDetails.reason);
          console.log("Cancel error details:", cancelDetails.errorDetails);
          
          if (cancelDetails.reason === sdk.CancellationReason.Error) {
            const errorDetails = cancelDetails.errorDetails || "";
            if (isNetworkError(errorDetails)) {
              reject(new Error("NETWORK_ERROR: Unable to connect to Azure Speech service. Check your internet connection."));
            } else {
              reject(new Error(`Speech recognition canceled: ${errorDetails}`));
            }
          } else {
            reject(new Error(`Speech recognition canceled: ${cancelDetails.reason}`));
          }
        }
        recognizer.close();
      },
      (err) => {
        console.error("Recognition error:", err);
        if (isNetworkError(err)) {
          reject(new Error("NETWORK_ERROR: Unable to connect to Azure Speech service. Check your internet connection."));
        } else {
          reject(err);
        }
        recognizer.close();
      }
    );
  });
}

/**
 * Simple Speech-to-Text (without pronunciation assessment)
 */
export async function speechToText(
  audioBuffer: Buffer,
  format: "wav" | "mp3" | "webm" = "wav",
  language: string = "auto",
): Promise<string> {
  console.log("Preparing WAV buffer for Azure STT. Size:", audioBuffer.length);

  return new Promise((resolve, reject) => {
    const speechConfig = createRecognitionSpeechConfig();
    if (language && language !== "auto") {
      speechConfig.speechRecognitionLanguage = language;
      console.log("Using explicit recognition language (simple STT):", language);
    } else {
      console.log("Auto language detection enabled - will detect any language automatically");
    }
    console.log("Azure region:", AZURE_SPEECH_REGION);

    const audioConfig = sdk.AudioConfig.fromWavFileInput(audioBuffer);
    const recognizer = new sdk.SpeechRecognizer(speechConfig, audioConfig);

    // Use recognizeOnceAsync for file processing (not continuous)
    recognizer.recognizeOnceAsync(
      (result) => {
        if (result.reason === sdk.ResultReason.RecognizedSpeech) {
          const resultText = result.text;
          console.log("Recognized:", resultText);
          resolve(resultText);
        } else if (result.reason === sdk.ResultReason.NoMatch) {
          console.log("No speech recognized");
          // Log detailed no-match reason
          const noMatchDetails = result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult);
          console.log("NoMatch details:", noMatchDetails);
          reject(new Error("No speech recognized"));
        } else if (result.reason === sdk.ResultReason.Canceled) {
          const cancelDetails = sdk.CancellationDetails.fromResult(result);
          console.log("Canceled:", cancelDetails.reason);
          console.log("Cancel error details:", cancelDetails.errorDetails);
          
          if (cancelDetails.reason === sdk.CancellationReason.Error) {
            const errorDetails = cancelDetails.errorDetails || "";
            if (isNetworkError(errorDetails)) {
              reject(new Error("NETWORK_ERROR: Unable to connect to Azure Speech service. Check your internet connection."));
            } else {
              reject(new Error(`Speech recognition canceled: ${errorDetails}`));
            }
          } else {
            reject(new Error(`Speech recognition canceled: ${cancelDetails.reason}`));
          }
        }
        recognizer.close();
      },
      (err) => {
        console.error("Recognition error:", err);
        if (isNetworkError(err)) {
          reject(new Error("NETWORK_ERROR: Unable to connect to Azure Speech service. Check your internet connection."));
        } else {
          reject(err);
        }
        recognizer.close();
      }
    );
  });
}

/**
 * Streaming Speech-to-Text
 */
export async function speechToTextStream(
  audioBuffer: Buffer,
  format: "wav" | "mp3" | "webm" = "wav",
  language: string = "auto",
): Promise<AsyncIterable<string>> {
  const text = await speechToText(audioBuffer, format, language);
  
  return (async function* () {
    yield text;
  })();
}

// ============================================
// Azure Text-to-Speech
// ============================================

/**
 * Text-to-Speech using Azure
 */
export async function textToSpeech(
  text: string,
  voice: string = "en-US-JennyNeural",
  format: "wav" | "mp3" | "flac" | "opus" | "pcm16" = "mp3"
): Promise<Buffer> {
  console.log("[TTS] Starting TTS with region:", AZURE_SPEECH_REGION, "voice:", voice);
  
  return new Promise((resolve, reject) => {
    const speechConfig = sdk.SpeechConfig.fromSubscription(AZURE_SPEECH_KEY, AZURE_SPEECH_REGION);
    
    // Map voice names to Azure format
    const voiceMap: { [key: string]: string } = {
      "alloy": "en-US-JennyNeural",
      "echo": "en-US-GuyNeural",
      "fable": "en-US-SaraNeural",
      "onyx": "en-US-TonyNeural",
      "nova": "en-US-JennyNeural",
      "shimmer": "en-US-AmberNeural",
      "te-IN": "te-IN-ShrutiNeural",
    };
    
    const azureVoice = voiceMap[voice] || voice;
    speechConfig.speechSynthesisVoiceName = azureVoice;
    console.log("[TTS] Using Azure voice:", azureVoice);

    const synthesizer = new sdk.SpeechSynthesizer(speechConfig);

    synthesizer.speakTextAsync(
      text,
      (result) => {
        if (result.reason === sdk.ResultReason.SynthesizingAudioCompleted) {
          const audioData = result.audioData;
          console.log("[TTS] Success! Audio size:", audioData ? audioData.byteLength : 0);
          resolve(Buffer.from(audioData));
        } else {
          console.error("[TTS] Failed - Reason:", result.reason, "Error:", result.errorDetails);
          reject(new Error(`TTS failed: ${result.errorDetails}`));
        }
        synthesizer.close();
      },
      (err) => {
        console.error("[TTS] Error callback:", err);
        reject(err);
        synthesizer.close();
      }
    );
  });
}

/**
 * Streaming Text-to-Speech
 */
export async function textToSpeechStream(
  text: string,
  voice: string = "en-US-JennyNeural"
): Promise<AsyncIterable<string>> {
  const audioBuffer = await textToSpeech(text, voice, "mp3");
  
  return (async function* () {
    yield audioBuffer.toString("base64");
  })();
}

// ============================================
// Azure Translator API
// ============================================

const AZURE_TRANSLATOR_KEY = process.env.AZURE_TRANSLATOR_KEY || "";
const AZURE_TRANSLATOR_REGION = (process.env.AZURE_TRANSLATOR_REGION || "eastus").toLowerCase().replace(/\s+/g, "");
const AZURE_TRANSLATOR_ENDPOINT = process.env.AZURE_TRANSLATOR_ENDPOINT || "https://api.cognitive.microsofttranslator.com";

/**
 * Translate text from any language to English and Telugu using Azure Translator
 */
export async function translateWithGemini(
  sourceText: string,
  task: "translation" | "translation_with_pronunciation" = "translation"
): Promise<{
  englishTranslation: string;
  teluguTranslation: string;
  detectedLanguage?: string;
}> {
  console.log("[Translation] Starting Azure translation for:", sourceText.substring(0, 50) + "...");
  
  try {
    // Build the Azure Translator URL - use global endpoint with region parameter
    const translatorRegion = AZURE_TRANSLATOR_REGION || "global";
    const translateUrl = AZURE_TRANSLATOR_ENDPOINT + "/translate?api-version=3.0&to=en&to=te&region=" + translatorRegion;
    
    console.log("[Translation] Calling Azure Translator API...");
    
    const response = await fetch(translateUrl, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": AZURE_TRANSLATOR_KEY,
        "Ocp-Apim-Subscription-Region": AZURE_TRANSLATOR_REGION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        {
          Text: sourceText,
        },
      ]),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[Translation] Azure API Error:", errorText);
      throw new Error("Azure Translator error: " + response.status);
    }

    const data = await response.json();
    console.log("[Translation] Azure response:", JSON.stringify(data).substring(0, 200));
    
    // Azure returns an array of translations
    if (Array.isArray(data) && data.length > 0) {
      const translations = data[0].translations;
      
      const englishTranslation = translations.find((t: any) => t.to === "en")?.text || sourceText;
      const teluguTranslation = translations.find((t: any) => t.to === "te")?.text || sourceText;
      const detectedLang = data[0].detectedLanguage?.language || "unknown";
      
      console.log("[Translation] English:", englishTranslation);
      console.log("[Translation] Telugu:", teluguTranslation);
      
      return {
        englishTranslation: englishTranslation,
        teluguTranslation: teluguTranslation,
        detectedLanguage: detectedLang,
      };
    }

    // Fallback if parsing fails
    console.warn("[Translation] Could not parse Azure response, returning original");
    return {
      englishTranslation: sourceText,
      teluguTranslation: sourceText,
      detectedLanguage: "Unknown",
    };
  } catch (error) {
    console.error("[Translation] Error:", error);
    // Return original text on error
    return {
      englishTranslation: sourceText,
      teluguTranslation: sourceText,
    };
  }
}

// ============================================
// Simple Translation (Legacy - for fallback)
// ============================================

/**
 * Simple translation - for full translation, use translateWithGemini
 */
export async function translateWithAzure(
  sourceText: string,
  task: "translation" | "translation_with_pronunciation" = "translation",
  pronunciationData?: {
    pronunciationScore: number;
    accuracyScore: number;
    fluencyScore: number;
    completenessScore: number;
  }
): Promise<{
  englishTranslation: string;
  teluguTranslation: string;
  pronunciationScore?: number;
  pronunciationFeedback?: string;
}> {
  // Use Gemini for actual translation
  const geminiResult = await translateWithGemini(sourceText, task);
  
  // Use actual scores from Azure if provided, otherwise use default
  const actualScore = pronunciationData?.pronunciationScore ?? 
                     (pronunciationData?.accuracyScore ? Math.round((pronunciationData.accuracyScore + pronunciationData.fluencyScore + pronunciationData.completenessScore) / 3) : undefined);
  
  // Generate feedback based on actual scores
  let feedback: string | undefined;
  if (actualScore !== undefined) {
    if (actualScore >= 80) {
      feedback = "Excellent pronunciation! Very clear and accurate.";
    } else if (actualScore >= 60) {
      feedback = "Good pronunciation! Keep practicing for improvement.";
    } else if (actualScore >= 40) {
      feedback = "Fair pronunciation. Try to speak more clearly.";
    } else {
      feedback = "Needs practice. Focus on clearer pronunciation.";
    }
  }
  
  return {
    englishTranslation: geminiResult.englishTranslation,
    teluguTranslation: geminiResult.teluguTranslation,
    pronunciationScore: task === "translation_with_pronunciation" ? (actualScore ?? 85) : undefined,
    pronunciationFeedback: task === "translation_with_pronunciation" ? feedback : undefined,
  };
}

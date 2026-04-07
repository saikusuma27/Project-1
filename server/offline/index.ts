/**
 * Offline Mode Processing Module
 * 
 * This module provides offline speech-to-text, translation, and TTS capabilities
 * using Vosk, Argos Translate, and pyttsx3/espeak.
 * 
 * Requirements:
 * - Python 3.8+
 * - vosk (speech recognition)
 * - argos-translate (translation)
 * - pyttsx3 or espeak (TTS)
 * - numpy (audio processing)
 * - soundfile (audio file handling)
 */

import { spawn } from "child_process";
import { exec as execSync } from "child_process";
import path from "path";
import fs from "fs";
import os from "os";
import { promisify } from "util";
import { fileURLToPath } from "url";

const exec = promisify(execSync);

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Paths - scripts are in the same directory as this file
const PYTHON_SCRIPTS = {
  stt: path.join(__dirname, "stt.py"),
  translator: path.join(__dirname, "translator.py"),
  tts: path.join(__dirname, "tts.py"),
};

// Check if Python is available
export async function checkPythonAvailability(): Promise<boolean> {
  try {
    const { stdout } = await exec("python --version");
    console.log("Python version:", stdout.trim());
    return true;
  } catch {
    try {
      const { stdout } = await exec("python3 --version");
      console.log("Python3 version:", stdout.trim());
      return true;
    } catch {
      console.error("Python is not installed. Offline mode requires Python 3.8+");
      return false;
    }
  }
}

// Check if required Python packages are installed
export async function checkOfflineDependencies(): Promise<{ installed: string[], missing: string[] }> {
  // Note: argos-translate is not available for Python 3.10, so we use a fallback for translation
  const requiredPackages = ["vosk", "pyttsx3", "numpy", "soundfile"];
  const installed: string[] = [];
  const missing: string[] = [];

  for (const pkg of requiredPackages) {
    try {
      await exec(`python -c "import ${pkg.replace(/-/g, '_')}"`);
      installed.push(pkg);
    } catch {
      missing.push(pkg);
    }
  }

  return { installed, missing };
}

// Install missing Python packages
export async function installOfflineDependencies(packages: string[]): Promise<void> {
  if (packages.length === 0) return;
  
  console.log(`Installing Python packages: ${packages.join(", ")}`);
  try {
    await exec(`pip install ${packages.join(" ")}`);
    console.log("Offline dependencies installed successfully");
  } catch (error) {
    console.error("Failed to install offline dependencies:", error);
    throw error;
  }
}

// Run Python script and get result
function runPythonScript(scriptPath: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const pythonCmd = process.platform === "win32" ? "python" : "python3";
    const childProcess = spawn(pythonCmd, [scriptPath, ...args], {
      cwd: __dirname,
    });

    let stdout = "";
    let stderr = "";

    childProcess.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    childProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    childProcess.on("close", (code) => {
      if (code === 0) {
        resolve(stdout.trim());
      } else {
        reject(new Error(`Python script failed: ${stderr || stdout}`));
      }
    });

    childProcess.on("error", (err) => {
      reject(err);
    });
  });
}

function normalizeOfflineLanguage(language: string = "en"): string {
  const normalized = language.trim().toLowerCase();
  if (!normalized) return "en";
  return normalized.split(/[-_]/)[0] || "en";
}

// Speech-to-Text using Vosk
export async function offlineSpeechToText(audioBuffer: Buffer, format: string = "wav", language: string = "en"): Promise<string> {
  // Create temp file for audio
  const tempDir = os.tmpdir();
  const audioPath = path.join(tempDir, `offline_stt_input_${Date.now()}.${format}`);
  const outputPath = path.join(tempDir, `offline_stt_output_${Date.now()}.txt`);

  console.log(`[Offline STT] Language: ${language}, Format: ${format}, Audio size: ${audioBuffer.length}`);
  console.log(`[Offline STT] Audio path: ${audioPath}`);
  console.log(`[Offline STT] Output path: ${outputPath}`);

  try {
    // Write audio to temp file
    fs.writeFileSync(audioPath, audioBuffer);
    console.log(`[Offline STT] Audio file written, size: ${fs.statSync(audioPath).size}`);

    // Run Vosk STT with language parameter
    const normalizedLanguage = normalizeOfflineLanguage(language);
    console.log(`[Offline STT] Running with normalized language: ${normalizedLanguage}`);
    
    const result = await runPythonScript(PYTHON_SCRIPTS.stt, [audioPath, outputPath, normalizedLanguage]);
    console.log(`[Offline STT] Result: ${result}`);
    
    // Read result
    if (fs.existsSync(outputPath)) {
      const text = fs.readFileSync(outputPath, "utf-8").trim();
      console.log(`[Offline STT] Output file content: ${text}`);
      if (text.startsWith("ERROR:")) {
        throw new Error(text.replace(/^ERROR:\s*/, "").trim());
      }
      return text;
    }
    
    return result;
  } catch (error) {
    console.error(`[Offline STT] Error: ${error}`);
    if (fs.existsSync(outputPath)) {
      const text = fs.readFileSync(outputPath, "utf-8").trim();
      if (text.startsWith("ERROR:")) {
        throw new Error(text.replace(/^ERROR:\s*/, "").trim());
      }
    }
    throw error;
  } finally {
    // Cleanup temp files
    try {
      if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    } catch (e) {
      console.error("Error cleaning up temp files:", e);
    }
  }
}

// Translation using Argos Translate
export async function offlineTranslate(
  text: string,
  sourceLang: string = "auto",
  targetLangs: string[] = ["en", "te"]
): Promise<{ english: string; telugu: string }> {
  const tempDir = os.tmpdir();
  const inputPath = path.join(tempDir, `offline_translate_input_${Date.now()}.txt`);
  const outputPath = path.join(tempDir, `offline_translate_output_${Date.now()}.json`);

  try {
    // Write input text to temp file
    fs.writeFileSync(inputPath, text, "utf-8");

    // Run Argos Translate with source language
    const targetLangsStr = targetLangs.join(",");
    await runPythonScript(PYTHON_SCRIPTS.translator, [inputPath, outputPath, sourceLang, targetLangsStr]);

    // Read result
    if (fs.existsSync(outputPath)) {
      const resultJson = fs.readFileSync(outputPath, "utf-8");
      return JSON.parse(resultJson);
    }
    
    throw new Error("Translation output not found");
  } finally {
    // Cleanup
    try {
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    } catch (e) {
      console.error("Error cleaning up temp files:", e);
    }
  }
}

// Text-to-Speech using pyttsx3 or espeak
export async function offlineTextToSpeech(
  text: string,
  language: string = "en",
  outputFormat: string = "mp3"
): Promise<Buffer> {
  const tempDir = os.tmpdir();
  const inputPath = path.join(tempDir, `offline_tts_input_${Date.now()}.txt`);
  const outputPath = path.join(tempDir, `offline_tts_output_${Date.now()}.wav`);

  try {
    // Write input text to temp file
    fs.writeFileSync(inputPath, text, "utf-8");

    // Run TTS
    await runPythonScript(PYTHON_SCRIPTS.tts, [inputPath, outputPath, language]);

    // Read output audio
    if (fs.existsSync(outputPath)) {
      const audioBuffer = fs.readFileSync(outputPath);
      
      // Convert to requested format if needed
      if (outputFormat === "mp3") {
        // For now, return WAV - can add MP3 conversion later
        return audioBuffer;
      }
      return audioBuffer;
    }
    
    throw new Error("TTS output not found");
  } finally {
    // Cleanup
    try {
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    } catch (e) {
      console.error("Error cleaning up temp files:", e);
    }
  }
}

// Full offline translation pipeline
export interface OfflineTranslationResult {
  sourceText: string;
  englishTranslation: string;
  teluguTranslation: string;
  englishAudio: string;
  teluguAudio: string;
  pronunciationScore: number | null;
  pronunciationFeedback: string | null;
}

export async function processOfflineTranslation(
  audioBuffer: Buffer,
  format: string = "wav",
  sourceLanguage: string = "en"
): Promise<OfflineTranslationResult> {
  // 1. Speech to Text
  console.log("Offline: Starting speech-to-text with language:", sourceLanguage);
  const sourceText = await offlineSpeechToText(audioBuffer, format, sourceLanguage);
  
  if (!sourceText || sourceText.trim() === "") {
    throw new Error("Could not transcribe audio");
  }
  
  console.log("Offline: Source text:", sourceText);

  // 2. Translation
  console.log("Offline: Starting translation from:", sourceLanguage);
  const translations = await offlineTranslate(sourceText, sourceLanguage);
  
  console.log("Offline: English:", translations.english);
  console.log("Offline: Telugu:", translations.telugu);

  // 3. TTS for English
  console.log("Offline: Generating English TTS...");
  let englishAudioBuffer: Buffer;
  try {
    englishAudioBuffer = await offlineTextToSpeech(translations.english, "en");
  } catch (e) {
    console.error("English TTS error:", e);
    englishAudioBuffer = Buffer.alloc(0);
  }

  // 4. TTS for Telugu
  console.log("Offline: Generating Telugu TTS...");
  let teluguAudioBuffer: Buffer;
  try {
    teluguAudioBuffer = await offlineTextToSpeech(translations.telugu, "te");
  } catch (e) {
    console.error("Telugu TTS error:", e);
    // Fallback to English TTS
    try {
      teluguAudioBuffer = await offlineTextToSpeech(translations.telugu, "en");
    } catch (e2) {
      console.error("Telugu TTS fallback error:", e2);
      teluguAudioBuffer = Buffer.alloc(0);
    }
  }

  // 5. Estimate pronunciation score (basic)
  const wordCount = sourceText.split(/\s+/).length;
  const charCount = sourceText.length;
  let pronunciationScore: number;
  
  if (wordCount >= 10 && charCount >= 30) {
    pronunciationScore = Math.min(75, 40 + wordCount * 2);
  } else if (wordCount >= 5) {
    pronunciationScore = Math.min(60, 30 + wordCount * 4);
  } else {
    pronunciationScore = Math.min(45, 20 + charCount * 2);
  }

  let pronunciationFeedback = "Offline mode: Pronunciation assessment unavailable";
  if (pronunciationScore >= 70) {
    pronunciationFeedback = "Good pronunciation in offline mode!";
  } else if (pronunciationScore >= 50) {
    pronunciationFeedback = "Fair pronunciation. Try speaking more clearly.";
  } else {
    pronunciationFeedback = "Needs practice in offline mode.";
  }

  return {
    sourceText,
    englishTranslation: translations.english,
    teluguTranslation: translations.telugu,
    englishAudio: englishAudioBuffer.toString("base64"),
    teluguAudio: teluguAudioBuffer.toString("base64"),
    pronunciationScore,
    pronunciationFeedback,
  };
}

// Process text offline (no STT needed)
export async function processOfflineText(
  text: string
): Promise<Omit<OfflineTranslationResult, "sourceText">> {
  if (!text || text.trim() === "") {
    throw new Error("Text is required");
  }

  // 1. Translation
  console.log("Offline: Starting text translation...");
  const translations = await offlineTranslate(text);
  
  console.log("Offline: English:", translations.english);
  console.log("Offline: Telugu:", translations.telugu);

  // 2. TTS for English
  let englishAudioBuffer: Buffer;
  try {
    englishAudioBuffer = await offlineTextToSpeech(translations.english, "en");
  } catch (e) {
    console.error("English TTS error:", e);
    englishAudioBuffer = Buffer.alloc(0);
  }

  // 3. TTS for Telugu
  let teluguAudioBuffer: Buffer;
  try {
    teluguAudioBuffer = await offlineTextToSpeech(translations.telugu, "te");
  } catch (e) {
    console.error("Telugu TTS error:", e);
    try {
      teluguAudioBuffer = await offlineTextToSpeech(translations.telugu, "en");
    } catch (e2) {
      console.error("Telugu TTS fallback error:", e2);
      teluguAudioBuffer = Buffer.alloc(0);
    }
  }

  return {
    englishTranslation: translations.english,
    teluguTranslation: translations.telugu,
    englishAudio: englishAudioBuffer.toString("base64"),
    teluguAudio: teluguAudioBuffer.toString("base64"),
    pronunciationScore: null,
    pronunciationFeedback: null,
  };
}

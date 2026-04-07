#!/usr/bin/env python3
"""
Offline Speech-to-Text using Vosk
Requires: vosk, numpy, soundfile

Usage: stt.py <input_audio> <output_file> [language]
  language: optional language code (en, hi, te, etc.) - defaults to 'en'
"""

import sys
import os
import json
import io
from typing import List

# Set UTF-8 encoding for stdout/stderr
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

# Language to model path mapping
# Updated to use environment variables and relative paths
HOME_DIR = os.path.expanduser("~")
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)

LANGUAGE_MODELS = {
    "hi": os.environ.get("VOSK_MODEL_HI", os.path.join(HOME_DIR, "vosk-model-hi", "model")),
    "en": os.environ.get("VOSK_MODEL_EN", os.path.join(HOME_DIR, "Downloads", "vosk-model-en-in-0.5", "vosk-model-en-in-0.5")),
    "te": os.environ.get("VOSK_MODEL_TE", os.path.join(HOME_DIR, "Downloads", "vosk-model-small-te-0.42", "vosk-model-small-te-0.42")),
}

try:
    import vosk
    import numpy as np
    import soundfile as sf
except ImportError as e:
    print(json.dumps({"error": f"Missing dependency: {e}"}))
    sys.exit(1)


# Initialize Vosk model (will be loaded once)
_model = None
_model_path = None


def normalize_language(language: str = "en") -> str:
    language = (language or "en").strip().lower()
    if not language:
        return "en"
    return language.split("-")[0].split("_")[0] or "en"


def looks_like_vosk_model(path: str) -> bool:
    return (
        os.path.isdir(path)
        and os.path.exists(os.path.join(path, "am"))
        and os.path.exists(os.path.join(path, "graph"))
    )


def expand_candidate_path(path: str) -> List[str]:
    candidates = []
    if not path:
        return candidates
    candidates.append(path)
    candidates.append(os.path.join(path, "model"))
    return candidates


def discover_model_candidates(language: str) -> List[str]:
    language = normalize_language(language)
    env_key = f"VOSK_MODEL_{language.upper()}"
    names = [f"vosk-model-{language}", f"vosk-model-{language}-in", "vosk-model"]
    roots = [
        HOME_DIR,
        os.path.join(HOME_DIR, "Downloads"),
        os.path.join(HOME_DIR, "Documents"),
        PROJECT_DIR,
        os.path.join(PROJECT_DIR, "models"),
        os.path.join(PROJECT_DIR, "server"),
        os.path.join(PROJECT_DIR, "server", "models"),
        SCRIPT_DIR,
        os.path.join(SCRIPT_DIR, "models"),
    ]

    candidates = []
    seen = set()

    for explicit in [
        os.environ.get(env_key, ""),
        LANGUAGE_MODELS.get(language, ""),
        os.environ.get("VOSK_MODEL", ""),
    ]:
        for expanded in expand_candidate_path(explicit):
            if expanded and expanded not in seen:
                candidates.append(expanded)
                seen.add(expanded)

    for root in roots:
        for name in names:
            for expanded in expand_candidate_path(os.path.join(root, name)):
                if expanded not in seen:
                    candidates.append(expanded)
                    seen.add(expanded)

        if os.path.isdir(root):
            try:
                for entry in os.listdir(root):
                    if not entry.startswith("vosk-model"):
                        continue
                    if language not in entry and entry != "vosk-model":
                        continue
                    for expanded in expand_candidate_path(os.path.join(root, entry)):
                        if expanded not in seen:
                            candidates.append(expanded)
                            seen.add(expanded)
            except OSError:
                pass

    return candidates


def get_model(language: str = "en"):
    """Get or initialize the Vosk model"""
    global _model, _model_path
    language = normalize_language(language)
    
    if _model is not None and _model_path is not None:
        # Check if the current model matches the requested language
        current_lang = None
        for lang, path in LANGUAGE_MODELS.items():
            if _model_path.endswith(path) or _model_path.endswith(path.replace("/model", "")):
                current_lang = lang
                break
        if current_lang == language:
            return _model
        # Need to reload for different language
        _model = None
        _model_path = None
    
    possible_paths = discover_model_candidates(language)
    model_path = None
    for path in possible_paths:
        if looks_like_vosk_model(path):
            model_path = path
            break
    
    if model_path is None:
        searched = [path for path in possible_paths if path]
        raise FileNotFoundError(
            "VOSK_MODEL_NOT_FOUND: No Vosk model directory was found for "
            f"language '{language}'. Set VOSK_MODEL_{language.upper()} or VOSK_MODEL to a valid model path, "
            "or place a Vosk model under your home/project folders. "
            f"Searched: {searched}"
        )
    
    try:
        _model = vosk.Model(model_path)
        _model_path = model_path
        print(json.dumps({"status": "model_loaded", "path": model_path}))
    except Exception as e:
        print(json.dumps({"error": f"Failed to load model: {e}"}))
        sys.exit(1)
    
    return _model


def convert_audio(input_path: str) -> str:
    """Convert audio to 16kHz mono WAV for Vosk"""
    try:
        # Read audio file
        try:
            audio, samplerate = sf.read(input_path)
        except:
            # If soundfile can't read it, try using wave module for raw WAV
            import wave
            import struct
            
            # Try to read as raw PCM WAV
            with wave.open(input_path, 'rb') as wav_file:
                # Get parameters
                channels = wav_file.getnchannels()
                sample_width = wav_file.getsampwidth()
                frame_rate = wav_file.getframerate()
                n_frames = wav_file.getnframes()
                
                # Read frames
                frames = wav_file.readframes(n_frames)
                
                # Convert to numpy array
                if sample_width == 2:
                    audio = struct.unpack('<' + 'h' * n_frames * channels, frames)
                    audio = np.array(audio, dtype=np.float32) / 32768.0
                elif sample_width == 1:
                    audio = struct.unpack('<' + 'B' * n_frames * channels, frames)
                    audio = np.array(audio, dtype=np.float32) / 255.0
                else:
                    raise ValueError("Unsupported sample width")
                
                # Convert to mono if stereo
                if channels > 1:
                    audio = audio.reshape(-1, channels).mean(axis=1)
                
                samplerate = frame_rate
        
        # Convert to mono if stereo
        if len(audio.shape) > 1:
            audio = audio.mean(axis=1)
        
        # Resample to 16kHz if needed
        if samplerate != 16000:
            # Simple resampling
            ratio = 16000 / samplerate
            new_length = int(len(audio) * ratio)
            indices = np.linspace(0, len(audio) - 1, new_length)
            audio = np.interp(indices, np.arange(len(audio)), audio).astype(np.float32)
        
        # Save as 16kHz mono WAV
        output_path = input_path.replace(".wav", "_16k.wav")
        sf.write(output_path, audio, 16000)
        
        return output_path
    except Exception as e:
        print(json.dumps({"error": f"Audio conversion failed: {e}"}))
        raise


def transcribe(audio_path: str, language: str = "en") -> str:
    """Transcribe audio file"""
    # Convert audio to compatible format
    try:
        converted_path = convert_audio(audio_path)
    except Exception as e:
        print(json.dumps({"warning": f"Audio conversion failed: {e}, using original"}))
        converted_path = audio_path
    
    print(f"Transcribing with language: {language}")
    print(f"Audio file: {converted_path}")
    
    # Initialize model with language
    model = get_model(language)
    
    # Create recognizer
    recognizer = vosk.KaldiRecognizer(model, 16000)
    
    # Read audio
    try:
        wf = open(converted_path, "rb")
    except Exception as e:
        return json.dumps({"error": f"Could not open audio file: {e}"})
    
    results = []
    total_read = 0
    
    while True:
        data = wf.read(4000)
        if len(data) == 0:
            break
        total_read += len(data)
        
        if recognizer.AcceptWaveform(data):
            result = json.loads(recognizer.Result())
            if result.get("text"):
                results.append(result["text"])
    
    print(f"Total audio bytes read: {total_read}")
    print(f"Partial results: {results}")
    
    # Get final result
    final_result = json.loads(recognizer.FinalResult())
    if final_result.get("text"):
        results.append(final_result["text"])
    
    wf.close()
    
    # Clean up converted file
    if converted_path != audio_path:
        try:
            os.remove(converted_path)
        except:
            pass
    
    # Combine all results
    transcription = " ".join(results)
    print(f"Final transcription: '{transcription}'")
    return transcription


def main():
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: stt.py <input_audio> <output_file> [language]"}))
        sys.exit(1)
    
    input_audio = sys.argv[1]
    output_file = sys.argv[2]
    language = normalize_language(sys.argv[3] if len(sys.argv) > 3 else "en")
    
    print(json.dumps({"info": f"Using language: {language}"}))
    
    try:
        # Transcribe with language
        text = transcribe(input_audio, language)
        
        # Write result to output file
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(text)
        
        # Also print to stdout for capture
        print(json.dumps({"status": "success", "text": text}))
        
    except Exception as e:
        error_msg = str(e)
        print(json.dumps({"error": error_msg}))
        # Write error to output file
        with open(output_file, "w", encoding="utf-8") as f:
            f.write(f"ERROR: {error_msg}")
        sys.exit(1)


if __name__ == "__main__":
    main()

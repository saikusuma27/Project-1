#!/usr/bin/env python3
"""
Offline Text-to-Speech using pyttsx3 or espeak
Requires: pyttsx3 (Windows/Linux/Mac) or espeak (Linux)
"""

import sys
import os
import json
import tempfile
import subprocess

# Try to import pyttsx3, fallback to espeak
PYTTSX3_AVAILABLE = False
ESPEAK_AVAILABLE = False

try:
    import pyttsx3
    PYTTSX3_AVAILABLE = True
except ImportError:
    pass

try:
    # Check if espeak is available
    result = subprocess.run(["espeak", "--version"], capture_output=True, text=True)
    if result.returncode == 0:
        ESPEAK_AVAILABLE = True
except Exception:
    pass


# Language voice mapping for pyttsx3
LANGUAGE_VOICES = {
    "en": {
        "name": "english",
        "rate": 150,
        "volume": 1.0,
    },
    "te": {
        "name": "telugu",  # May not be available on all systems
        "rate": 140,
        "volume": 1.0,
    },
    "hi": {
        "name": "hindi",
        "rate": 145,
        "volume": 1.0,
    },
}


def get_espeak_lang_code(lang: str) -> str:
    """Convert language code to espeak format"""
    mapping = {
        "en": "en",
        "te": "te",
        "hi": "hi",
        "ta": "ta",
        "kn": "kn",
        "ml": "ml",
        "mr": "mr",
        "bn": "bn",
        "gu": "gu",
    }
    return mapping.get(lang, "en")


def tts_pyttsx3(text: str, output_path: str, language: str = "en") -> bool:
    """Generate speech using pyttsx3"""
    if not PYTTSX3_AVAILABLE:
        return False
    
    try:
        engine = pyttsx3.init()
        
        # Set properties
        lang_config = LANGUAGE_VOICES.get(language, LANGUAGE_VOICES["en"])
        engine.setProperty('rate', lang_config["rate"])
        engine.setProperty('volume', lang_config["volume"])
        
        # Try to set voice for the language
        voices = engine.getProperty('voices')
        for voice in voices:
            if language in voice.languages or lang_config["name"] in voice.name.lower():
                engine.setProperty('voice', voice.id)
                break
        
        # Save to file
        engine.save_to_file(text, output_path)
        engine.runAndWait()
        
        return True
    except Exception as e:
        print(json.dumps({"warning": f"pyttsx3 error: {e}"}))
        return False


def tts_espeak(text: str, output_path: str, language: str = "en") -> bool:
    """Generate speech using espeak"""
    if not ESPEAK_AVAILABLE:
        return False
    
    try:
        lang_code = get_espeak_lang_code(language)
        
        # espeak can output to WAV
        cmd = [
            "espeak",
            "-w", output_path,
            "-v", lang_code,
            text
        ]
        
        result = subprocess.run(cmd, capture_output=True, text=True)
        
        if result.returncode == 0 and os.path.exists(output_path):
            return True
        
        return False
    except Exception as e:
        print(json.dumps({"warning": f"espeak error: {e}"}))
        return False


def tts_festival(text: str, output_path: str, language: str = "en") -> bool:
    """Generate speech using Festival (Linux TTS system)"""
    try:
        # Festival is a common Linux TTS
        cmd = [
            "text2wave",
            "-o", output_path
        ]
        
        # Write text to temp file
        with tempfile.NamedTemporaryFile(mode='w', suffix='.txt', delete=False) as f:
            f.write(text)
            temp_file = f.name
        
        result = subprocess.run(
            f"cat {temp_file} | {cmd[0]} -o {output_path}",
            shell=True,
            capture_output=True
        )
        
        os.unlink(temp_file)
        
        return os.path.exists(output_path)
    except Exception as e:
        print(json.dumps({"warning": f"Festival error: {e}"}))
        return False


def synthesize_speech(text: str, output_path: str, language: str = "en") -> bool:
    """Try multiple TTS backends"""
    
    if not text or not text.strip():
        raise ValueError("Text is empty")
    
    # Try pyttsx3 first (works on Windows)
    if PYTTSX3_AVAILABLE:
        if tts_pyttsx3(text, output_path, language):
            print(json.dumps({"status": "success", "backend": "pyttsx3"}))
            return True
    
    # Try espeak
    if ESPEAK_AVAILABLE:
        if tts_espeak(text, output_path, language):
            print(json.dumps({"status": "success", "backend": "espeak"}))
            return True
    
    # Try Festival (Linux)
    if tts_festival(text, output_path, language):
        print(json.dumps({"status": "success", "backend": "festival"}))
        return True
    
    return False


def main():
    if len(sys.argv) < 4:
        print(json.dumps({
            "error": "Usage: tts.py <input_text_file> <output_audio_file> <language>",
            "available": {
                "pyttsx3": PYTTSX3_AVAILABLE,
                "espeak": ESPEAK_AVAILABLE
            }
        }))
        sys.exit(1)
    
    input_file = sys.argv[1]
    output_file = sys.argv[2]
    language = sys.argv[3] if len(sys.argv) > 3 else "en"
    
    try:
        # Read input text
        with open(input_file, "r", encoding="utf-8") as f:
            text = f.read().strip()
        
        if not text:
            raise ValueError("Input text is empty")
        
        print(f"Generating speech for language: {language}")
        
        # Generate speech
        success = synthesize_speech(text, output_file, language)
        
        if success:
            file_size = os.path.getsize(output_file)
            print(json.dumps({
                "status": "success",
                "output": output_file,
                "size": file_size
            }))
        else:
            raise RuntimeError("All TTS backends failed")
        
    except Exception as e:
        error_msg = str(e)
        print(json.dumps({"error": error_msg}))
        sys.exit(1)


if __name__ == "__main__":
    main()

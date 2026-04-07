#!/usr/bin/env python3
"""
Offline Translation using mtranslate (Google Translate offline)
Works without internet - uses cached translations
"""

import sys
import os
import json
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
sys.stdin = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8')

MTRANSLATE_AVAILABLE = False
try:
    import mtranslate
    MTRANSLATE_AVAILABLE = True
except ImportError:
    print(json.dumps({"warning": "mtranslate not installed. Install with: pip install mtranslate"}))


def translate_text(text: str, from_code: str = "en", to_code: str = "en") -> str:
    if not text or not text.strip():
        return ""
    
    if from_code == to_code:
        return text
    
    if not MTRANSLATE_AVAILABLE:
        return f"[Translation library not available. Install: pip install mtranslate]"
    
    try:
        text_clean = text.strip()
        result = mtranslate.translate(text_clean, to_code, from_code)
        return result
    except Exception as e:
        return f"[Translation error: {str(e)}]"


def main():
    if len(sys.argv) < 4:
        print(json.dumps({"error": "Usage: translator.py <input_file> <output_file> <source_lang> <target_langs>"}))
        sys.exit(1)
    
    input_file = sys.argv[1]
    output_file = sys.argv[2]
    source_lang = sys.argv[3] if len(sys.argv) > 3 else "en"
    target_langs_str = sys.argv[4] if len(sys.argv) > 4 else "en,te"
    
    target_langs = [lang.strip() for lang in target_langs_str.split(",")]
    
    try:
        with open(input_file, "r", encoding="utf-8") as f:
            text = f.read().strip()
        
        if not text:
            raise ValueError("Input text is empty")
        
        print(f"Translating from {source_lang} to {target_langs}...")
        
        if not MTRANSLATE_AVAILABLE:
            print("WARNING: mtranslate not installed. Translation will not work.")
        
        results = {}
        
        for target in target_langs:
            try:
                results[target] = translate_text(text, source_lang, target)
            except Exception as e:
                results[target] = f"[Error: {str(e)}]"
        
        output_data = {
            "english": results.get("en", ""),
            "telugu": results.get("te", ""),
            "source": text,
            "targets": results,
        }
        
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump(output_data, f, ensure_ascii=False, indent=2)
        
        print(json.dumps({"status": "success", "results": output_data}))
        
    except Exception as e:
        error_msg = str(e)
        print(json.dumps({"error": error_msg}))
        
        with open(output_file, "w", encoding="utf-8") as f:
            json.dump({"error": error_msg}, f)
        
        sys.exit(1)


if __name__ == "__main__":
    main()
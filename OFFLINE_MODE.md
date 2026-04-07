# Offline Mode Setup

VaniBridge now supports an **Offline Mode** that works without internet connection. This mode uses local Python-based tools for speech recognition, translation, and text-to-speech.

## Features

| Feature | Online Mode | Offline Mode |
|---------|-------------|--------------|
| **Speech Recognition** | Azure Speech Services | Vosk |
| **Translation** | Azure OpenAI | Argos Translate |
| **Text-to-Speech** | Azure TTS | pyttsx3 / eSpeak |
| **Internet Required** | ✅ Yes | ❌ No |
| **Privacy** | Data sent to cloud | 100% local |
| **Accuracy** | Higher | Slightly lower |

## Setup Instructions

### 1. Install Python Dependencies

```bash
# Install the required Python packages
pip install -r requirements-offline.txt
```

Or run the setup script:
```bash
bash setup-offline.sh
```

### 2. Download Vosk Model (Optional)

For better offline speech recognition, download a Vosk model:

1. Visit: https://alphacephei.com/vosk/models
2. Download a model (recommended: `vosk-model-en-us-0.22` or `vosk-model-small-en-us-0.15`)
3. Extract to: `server/offline/model/`

### 3. Install Translation Languages

Argos Translate will automatically download language packages when first used. You can pre-download:

```python
import argos_translate.package
import argos_translate.translate

# Update package index
argos_translate.package.update_package_index()

# Install English to Telugu translation
# (will be downloaded on first use)
```

### 4. Verify Installation

```bash
python -c "import vosk; import argos_translate; import pyttsx3; print('All packages installed!')"
```

## Usage

### Starting the Server

```bash
npm run dev
```

The server will check for offline dependencies on startup. If they're not installed, you'll see a warning but the online mode will still work.

### Using Offline Mode

1. Open the VaniBridge web app
2. Click the **Mode** dropdown in the header
3. Select **Offline Mode**
4. The badge will change to show you're in offline mode
5. Record voice or type text as usual

### API Endpoints

- `GET /api/offline-status` - Check offline availability
- `POST /api/process-audio-offline` - Process audio in offline mode
- `POST /api/process-text-offline` - Process text in offline mode

## Troubleshooting

### "Python is not installed"
Install Python 3.8 or higher from https://python.org

### "Module not found"
Run: `pip install -r requirements-offline.txt`

### "Offline mode not available"
The offline status endpoint checks for:
- Python availability
- All required packages installed

Check server logs for specific errors.

### Poor Speech Recognition
- Download a Vosk model for your language
- Ensure audio is clear and not too noisy
- Consider using the text input for better accuracy

### Translation Issues
- Argos Translate needs to download language packages on first use
- Check your internet connection for initial download
- Some language pairs may not be available

## Architecture

```
┌─────────────────────────────────────────────┐
│              Client (React)                 │
│  ┌─────────────────────────────────────┐   │
│  │  Mode Switcher (Online/Offline)     │   │
│  └─────────────────────────────────────┘   │
└──────────────────┬──────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────┐
│              Server (Node.js)               │
│  ┌────────────────┐    ┌─────────────────┐   │
│  │ Online Routes │    │ Offline Routes  │   │
│  │ (Azure)       │    │ (Python Bridge) │   │
│  └────────────────┘    └────────┬────────┘   │
└─────────────────────────────────┼────────────┘
                                  │
                                  ▼
                    ┌─────────────────────────┐
                    │   Python Scripts        │
                    │  ┌──────┐ ┌──────────┐  │
                    │  │ Vosk │ │  Argos   │  │
                    │  │ STT  │ │ Translate│  │
                    │  └──────┘ └──────────┘  │
                    │  ┌──────────────────┐   │
                    │  │ pyttsx3 / espeak │   │
                    │  │ TTS              │   │
                    │  └──────────────────┘   │
                    └─────────────────────────┘
```

## License

This is part of the VaniBridge project. See main project license.

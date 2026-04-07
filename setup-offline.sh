#!/bin/bash
# Setup script for Offline Mode
# Run this script to install Python dependencies for offline processing

echo "Setting up Offline Mode dependencies..."

# Check Python
if ! command -v python &> /dev/null; then
    echo "Error: Python is not installed. Please install Python 3.8+ first."
    exit 1
fi

echo "Python found:"
python --version

# Install Python packages
echo "Installing Python packages..."
pip install -r requirements-offline.txt

# Download Vosk model (optional - for better offline STT)
echo ""
echo "Note: For offline speech recognition, you need to download a Vosk model."
echo "Visit: https://alphacephei.com/vosk/models"
echo ""
echo "Place the model in: server/offline/model/"
echo ""

# Download Argos Translate language packages
echo "Downloading translation languages..."
python -c "import argos_translate.package; argos_translate.package.update_package_index(); print('Package index updated')"

echo ""
echo "Offline mode setup complete!"
echo ""
echo "To verify the setup, run:"
echo "  python -c \"import vosk; import argos_translate; import pyttsx3; print('All packages installed!')\""

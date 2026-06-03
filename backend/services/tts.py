import os
import io
import wave
import requests
from pathlib import Path
from piper.voice import PiperVoice
from config import PIPER_VOICE_MODEL

# Resolve paths
SERVICE_DIR = Path(__file__).resolve().parent
BACKEND_DIR = SERVICE_DIR.parent
MODELS_DIR = BACKEND_DIR / "models" / "tts"

class TTSService:
    def __init__(self, model_name: str = PIPER_VOICE_MODEL):
        self.model_name = model_name
        self.model_path = MODELS_DIR / f"{model_name}.onnx"
        self.config_path = MODELS_DIR / f"{model_name}.onnx.json"
        self.voice = None

    def download_model_files(self):
        """Downloads the ONNX voice model and JSON config if they don't exist."""
        MODELS_DIR.mkdir(parents=True, exist_ok=True)
        
        # We target rhasspy/piper-voices v1.0.0 Hugging Face repository
        # Voice structure mapping: /en/en_US/ryan/medium/en_US-ryan-medium.onnx
        lang_group = self.model_name.split("-")[0]  # e.g., "en_US" -> "en" (first part before underscore)
        clean_lang = lang_group.split("_")[0]       # "en"
        voice_speaker = self.model_name.split("-")[1] # "ryan"
        voice_quality = self.model_name.split("-")[2] # "medium"
        
        base_hf_url = f"https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/{clean_lang}/{lang_group}/{voice_speaker}/{voice_quality}"
        
        model_url = f"{base_hf_url}/{self.model_name}.onnx"
        config_url = f"{base_hf_url}/{self.model_name}.onnx.json"

        for url, target_path in [(model_url, self.model_path), (config_url, self.config_path)]:
            if not target_path.exists():
                print(f"Downloading Piper TTS asset: {url} -> {target_path}...")
                try:
                    response = requests.get(url, stream=True)
                    response.raise_for_status()
                    with open(target_path, "wb") as f:
                        for chunk in response.iter_content(chunk_size=8192):
                            if chunk:
                                f.write(chunk)
                    print(f"Download complete: {target_path.name}")
                except Exception as e:
                    # Cleanup partial downloads
                    if target_path.exists():
                        target_path.unlink()
                    raise RuntimeError(f"Failed to download Piper TTS asset {url}: {e}")

    def load_model(self):
        """Lazy loads the Piper voice model into memory."""
        if self.voice is None:
            self.download_model_files()
            print(f"Loading Piper voice model {self.model_name}...")
            self.voice = PiperVoice.load(
                str(self.model_path),
                config_path=str(self.config_path)
            )
            print("Piper voice model loaded successfully.")

    def synthesize(self, text: str) -> bytes:
        """Synthesize text into WAV bytes in-memory."""
        if not text:
            return b""
        
        self.load_model()
        
        wav_buffer = io.BytesIO()
        with wave.open(wav_buffer, "wb") as wav_file:
            # Piper's voice.synthesize_wav automatically writes valid WAV header and PCM data
            self.voice.synthesize_wav(text, wav_file)
            
        return wav_buffer.getvalue()

# Singleton instance
tts_service = TTSService()

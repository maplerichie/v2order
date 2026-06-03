import numpy as np
import torch
from config import ASR_MODEL

# Try importing faster-whisper and funasr
try:
    from faster_whisper import WhisperModel
    HAS_FASTER_WHISPER = True
except ImportError:
    HAS_FASTER_WHISPER = False

try:
    from funasr import AutoModel
    HAS_FUNASR = True
except ImportError:
    HAS_FUNASR = False

def is_whisper_model(model_name: str) -> bool:
    name_lower = model_name.lower()
    whisper_keywords = ["whisper", "tiny", "base", "small", "medium", "large"]
    return any(kw in name_lower for kw in whisper_keywords)

class ASRService:
    def __init__(self):
        self.model = None
        self.model_type = None  # "whisper" or "funasr"

    def load_model(self):
        """Lazy load the selected ASR model (Whisper or Qwen3-ASR) to save startup time and RAM."""
        if self.model is not None:
            return

        device = "cpu"
        if torch.cuda.is_available():
            device = "cuda"

        if is_whisper_model(ASR_MODEL):
            if not HAS_FASTER_WHISPER:
                raise ImportError(
                    "faster-whisper package is not installed. Please run `pip install faster-whisper` "
                    "to use Whisper models."
                )
            
            compute_type = "float16" if device == "cuda" else "int8"
            print(f"Loading Whisper model '{ASR_MODEL}' on device: {device} (compute: {compute_type})...")
            self.model = WhisperModel(ASR_MODEL, device=device, compute_type=compute_type)
            self.model_type = "whisper"
            print(f"Whisper model ({ASR_MODEL}) loaded successfully.")
        else:
            if not HAS_FUNASR:
                raise ImportError(
                    "funasr package is not installed. Please run `pip install funasr` "
                    "to use Qwen3-ASR / FunASR models."
                )
            
            print(f"Loading FunASR model '{ASR_MODEL}' on device: {device}...")
            self.model = AutoModel(
                model=ASR_MODEL,
                hub="hf",
                trust_remote_code=True,
                device=device
            )
            self.model_type = "funasr"
            print(f"FunASR model ({ASR_MODEL}) loaded successfully.")

    def transcribe(self, audio_bytes: bytes) -> tuple[str, str, float]:
        """
        Transcribe raw 16-bit signed PCM audio bytes.
        Returns: (transcript, detected_language, confidence)
        """
        if not audio_bytes:
            return "", "en", 0.0

        self.load_model()

        # Convert 16-bit PCM to float32 normalized between -1.0 and 1.0
        audio_data = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0

        if self.model_type == "whisper":
            # Transcribe with WhisperModel
            segments, info = self.model.transcribe(
                audio_data,
                beam_size=5,
                task="transcribe"  # can use translate if desired
            )
            transcript = " ".join(seg.text for seg in segments).strip()
            detected_language = info.language
            confidence = info.language_probability
            return transcript, detected_language, confidence

        elif self.model_type == "funasr":
            # Transcribe with FunASR AutoModel
            res = self.model.generate(
                input=[audio_data],
                disable_update=True
            )
            if res and len(res) > 0:
                transcript = res[0].get("text", "").strip()
                detected_language = res[0].get("language", "auto")
                confidence = 1.0
                return transcript, detected_language, confidence

        return "", "en", 0.0

# Singleton instance
asr_service = ASRService()

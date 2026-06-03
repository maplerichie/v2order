import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env file from backend or root directory
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR}/../data/v2order.db")
OLLAMA_HOST = os.getenv("OLLAMA_HOST", "http://localhost:11434")
STALE_MINUTES = int(os.getenv("STALE_MINUTES", "30"))
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN", "admin123")
ASR_MODEL = os.getenv("ASR_MODEL", "Qwen/Qwen3-ASR-0.6B")
LLM_MODEL = os.getenv("LLM_MODEL", "qwen3.5:2b-mlx")
PIPER_VOICE_MODEL = os.getenv("PIPER_VOICE_MODEL", "en_US-ryan-medium")

# Ensure data directory exists
data_dir = Path(DATABASE_URL.replace("sqlite:///", "")).parent
data_dir.mkdir(parents=True, exist_ok=True)

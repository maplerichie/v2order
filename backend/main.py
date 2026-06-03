import asyncio
import numpy as np
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from db.database import init_db, SessionLocal
from db.seed import seed_db
from services.asr import asr_service
from services.llm import llm_service
from services.embeddings import embeddings_service
from services.tts import tts_service
from tasks import expire_stale_sessions_loop
from config import LLM_MODEL

from routers import sessions, products, voice, checkout, admin

# Setup logger
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("V2Order")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # --- Startup ---
    logger.info("Initializing SQLite database...")
    init_db()

    logger.info("Warming up AI models...")
    
    # 1. Warm up ASR (Qwen3-ASR)
    logger.info("Warming up Qwen3-ASR model...")
    try:
        # 0.1s of silence (1600 samples at 16kHz)
        silence = np.zeros(1600, dtype=np.int16)
        # Run transcribe in a separate thread because it loads weights synchronously
        await asyncio.to_thread(asr_service.transcribe, silence.tobytes())
        logger.info("ASR model ready.")
    except Exception as e:
        logger.error(f"ASR warm up failed: {e}")

    # 2. Warm up Embeddings
    logger.info("Warming up Embeddings model...")
    try:
        await asyncio.to_thread(embeddings_service.compute_embedding, "warmup")
        logger.info("Embeddings model ready.")
    except Exception as e:
        logger.error(f"Embeddings warm up failed: {e}")

    # 3. Seed Database products with embeddings
    logger.info("Seeding products database...")
    db = SessionLocal()
    try:
        # Pass embeddings service to generate embeddings for seeded items
        seed_db(db, embeddings_service)
    except Exception as e:
        logger.error(f"Database seeding failed: {e}")
    finally:
        db.close()

    # 4. Warm up LLM (Ollama)
    logger.info("Warming up LLM via Ollama...")
    try:
        # Ask a quick 1-token response to load model into memory
        await llm_service.chat(
            model=LLM_MODEL,
            messages=[{"role": "user", "content": "hi"}],
            options={"num_predict": 1}
        )
        logger.info("LLM model ready.")
    except Exception as e:
        logger.error(f"LLM warm up failed (make sure Ollama is running and {LLM_MODEL} is pulled): {e}")

    # 5. Warm up Piper TTS
    logger.info("Warming up Piper TTS model...")
    try:
        await asyncio.to_thread(tts_service.synthesize, "warmup")
        logger.info("Piper TTS model ready.")
    except Exception as e:
        logger.error(f"Piper TTS warm up failed: {e}")

    # 6. Start background task
    bg_task = asyncio.create_task(expire_stale_sessions_loop())
    
    logger.info("Startup complete. V2Order server ready.")
    yield
    # --- Shutdown ---
    logger.info("Stopping background tasks...")
    bg_task.cancel()
    try:
        await bg_task
    except asyncio.CancelledError:
        pass
    logger.info("Shutdown complete.")

app = FastAPI(
    title="V2Order API",
    description="Offline voice-ordering edge kiosk backend",
    version="0.2.0",
    lifespan=lifespan
)

# Enable CORS for local testing/LAN deployment
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(sessions.router)
app.include_router(products.router)
app.include_router(voice.router)
app.include_router(checkout.router)
app.include_router(admin.router)

# Healthcheck
@app.get("/health", tags=["Health"])
def healthcheck():
    return {"status": "ok", "app": "V2Order"}

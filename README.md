# V2Order — Voice Ordering Kiosk

Offline-first, voice-driven ordering kiosk application designed for edge devices.

## Setup & Running

### 1. Prerequisites
- **Python**: version 3.11+
- **Node.js**: version 20+
- **Ollama**: running locally on port 11434 with `qwen3.5:2b` pulled:
  ```bash
  ollama pull qwen3.5:2b
  ```

### 2. Backend Setup
1. Navigate to backend requirements:
   ```bash
   cd backend
   python3 -m venv .venv
   pip install -r requirements.txt
   ```
2. Create `.env` based on `.env.example` if you need custom settings.
```
# To run Qwen3-ASR (via funasr)
ASR_MODEL=Qwen/Qwen3-ASR-0.6B
# To run OpenAI Whisper (tiny/base/small) (via faster-whisper)
ASR_MODEL=small
```
3. Start the FastAPI backend:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
   *(On first launch, this will auto-download the `faster-whisper` and `sentence-transformers` models, warm them up, and seed SQLite with fast-food products)*

### 3. Frontend Setup
1. Install dependencies from the `client/` folder:
   ```bash
   cd client
   npm ci
   ```
2. Start the dev server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:5173` in a Chromium-based browser.
   - For User Kiosk: `http://localhost:5173/`
   - For Admin Dashboard: `http://localhost:5173/#/admin`

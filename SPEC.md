# V2Order — Product Specification
**Version:** 0.2 (Proof of Concept)
**Target Hardware:** Raspberry Pi 5 / Any device with ≥ 8GB RAM
**Document Status:** Draft

---

## Table of Contents

1. [Overview](#1-overview)
2. [Goals & Constraints](#2-goals--constraints)
3. [System Architecture](#3-system-architecture)
4. [Tech Stack & Model Selection](#4-tech-stack--model-selection)
5. [Data Models](#5-data-models)
6. [AI/ML Component Design](#6-aiml-component-design)
7. [Backend API Specification](#7-backend-api-specification)
8. [Frontend — User (/user)](#8-frontend--user-user)
9. [Frontend — Admin (/admin)](#9-frontend--admin-admin)
10. [Voice Processing Pipeline](#10-voice-processing-pipeline)
11. [Order Agent Design](#11-order-agent-design)
12. [Checkout & Payment Flow](#12-checkout--payment-flow)
13. [Non-Functional Requirements](#13-non-functional-requirements)
14. [Future Enhancements](#14-future-enhancements)
15. [Open Design Notes](#15-open-design-notes)

---

## 1. Overview

V2Order is a local-first, voice-driven ordering system for small retail or F&B contexts. It runs entirely on edge hardware (Raspberry Pi 5 or similar 8 GB RAM device) using only local AI models — no cloud APIs, no internet dependency at runtime. A customer creates a session, speaks their order, gets spoken and visual confirmation, then checks out by scanning a QR code.

**Core Value Proposition:** Offline-capable, privacy-preserving voice ordering with zero per-query API cost.

**This document reflects PoC scope.** Decisions favour working quickly over architectural purity.

---

## 2. Goals & Constraints

### Goals

- Prove the full loop: voice → agent → order → checkout runs on-device
- All inference (ASR, LLM) stays local; TTS runs in the browser
- Voice round-trip (button release → spoken reply) under 3 seconds (p90)
- Admin can manage products without touching code
- Sessions are logged and auditable

### Hard Constraints

| Constraint | Value |
|---|---|
| RAM budget | 8 GB total |
| CPU | ARM64 or x86_64, no GPU assumed |
| Network | LAN only at runtime (models pre-downloaded) |
| Storage | ≥ 16 GB (models + DB + logs) |
| Concurrent inference | 1 at a time (queue via asyncio lock) |

### Out of Scope (PoC)

- Real payment gateway
- Multi-language UI (English responses only; input accepts any language)
- Multi-device / distributed deployment
- User authentication on /user
- Thermal printer (noted as future)
- Voiceprint / speaker recognition (see §15.1)

---

## 3. System Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                     Edge Device (RPi 5)                       │
│                                                               │
│  ┌──────────┐  WebSocket (audio chunks)  ┌────────────────┐  │
│  │  /user   │ ◄────────────────────────► │  FastAPI       │  │
│  │ (React)  │  REST (sessions, checkout) │  Backend       │  │
│  └──────────┘                            │                │  │
│       │ Web Audio API / Web Speech (TTS) │  ┌──────────┐  │  │
│       │ (Piper backend with client fallbk)│  │ Session  │  │  │
│                                          │  │ Manager  │  │  │
│  ┌──────────┐  REST                      │  ├──────────┤  │  │
│  │  /admin  │ ◄────────────────────────► │  │ Product  │  │  │
│  │ (React)  │                            │  │ Manager  │  │  │
│  └──────────┘                            │  ├──────────┤  │  │
│                                          │  │  Order   │  │  │
│                                          │  │  Agent   │  │  │
│                                          │  ├──────────┤  │  │
│                                          │  │  ASR     │  │  │
│                                          │  │ Service  │  │  │
│                                          │  ├──────────┤  │  │
│                                          │  │  LLM     │  │  │
│                                          │  │ (Ollama) │  │  │
│                                          │  ├──────────┤  │  │
│                                          │  │ SQLite   │  │  │
│                                          │  └──────────┘  │  │
│                                          └────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

**TTS is generated on the backend using Piper** (defaults to `en_US-ryan-medium`). The backend synthesizes response text to audio bytes and sends them base64-encoded to the client over the WebSocket. If Piper TTS generation is unavailable or fails, the frontend falls back to browser-native `window.speechSynthesis` for robustness.

---

## 4. Tech Stack & Model Selection

### Backend

| Component | Choice | Reason |
|---|---|---|
| Framework | **FastAPI** (Python 3.11+) | Async, WebSocket, auto docs |
| Database | **SQLite** via SQLAlchemy | Zero setup, file backup, fine for PoC |
| LLM runtime | **Ollama** | Simple local LLM server with REST API |
| ASR | **Qwen3-ASR-0.6B** (funasr) | High-accuracy local ASR model; CPU optimized |
| Embeddings | **sentence-transformers** `all-MiniLM-L6-v2` | 22 MB; powers fuzzy product search (§6.3) |
| Config | **python-dotenv** | Simple env-based config |

### Frontend

| Component | Choice | Reason |
|---|---|---|
| Framework | **React + Vite** | Fast dev, static build |
| State | **Zustand** | Lightweight, minimal boilerplate |
| Styling | **Tailwind CSS** | Utility-first, small bundle |
| Audio capture | Web Audio API (native) | PCM capture, no extra lib |
| TTS | **Web Audio API + Web Speech API** | Plays backend base64 audio, falls back to browser-native |
| QR Scanning | **jsQR** | Lightweight, runs in-browser on camera frames |
| WebSocket | Native browser `WebSocket` | Built-in |

### LLM — Model Selection

| Model | Quant | RAM | Tool Calling | Verdict |
|---|---|---|---|---|
| **Qwen3.5-Instruct-2B (mlx)** | Q4_0 / MLX | ~1.6 GB | ✅ Native | **Use this.** Best performance/speed on CPU/MLX (`qwen3.5:2b-mlx`) |
| Qwen2.5-3B-Instruct | Q4_K_M | ~2.1 GB | ✅ Native | Standard fall-back option |
| NousHermes-2-Pro-8B | Q4_K_M | ~5.0 GB | ✅ Fine-tuned | Larger capacity option |

LLM selection is configurable via the `LLM_MODEL` environment variable.

### ASR — Model Selection

| Model | RAM | Quality | RPi 5 / CPU Speed |
|---|---|---|---|
| **Qwen3-ASR-0.6B** | ~1.2 GB | Excellent | Fast, CPU optimized |
| Qwen3-ASR-1.7B | ~3.4 GB | Best | Slower on CPU (needs MPS/CUDA) |

Use `0.6B` by default to ensure low latency and lower RAM consumption. Multilingual transcription is built-in.

### RAM Budget

```
OS + System                   ~1,500 MB
FastAPI + Python runtime         ~250 MB
Ollama daemon                    ~150 MB
qwen3.5:2b-mlx (Q4_K_M)       ~1,800 MB
Qwen3-ASR-0.6B (funasr)       ~1,200 MB
Piper TTS + voice models         ~120 MB
sentence-transformers MiniLM      ~100 MB
SQLite + app overhead             ~100 MB
─────────────────────────────────────────
Estimated total                ~5,220 MB
Headroom on 8 GB device        ~2,780 MB
```

---

## 5. Data Models

### `sessions`

```sql
CREATE TABLE sessions (
    id           TEXT PRIMARY KEY,          -- UUID v4
    slug         TEXT NOT NULL UNIQUE,      -- e.g. "lime-mango-torch"
    status       TEXT NOT NULL DEFAULT 'active',  -- active | ended | error
    created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,  -- updated on each voice request
    ended_at     DATETIME,
    receipt      TEXT,                      -- JSON receipt blob on checkout
    error_msg    TEXT
);
```

`last_seen_at` enables stale session detection. Sessions with no activity for > 30 min (configurable) can be auto-expired by a background task.

### `products`

```sql
CREATE TABLE products (
    code        TEXT PRIMARY KEY,           -- Alphanumeric, max 10 chars
    name        TEXT NOT NULL,              -- Alphanumeric, max 32 chars
    description TEXT,                       -- Alphanumeric, max 256 chars, optional
    price       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    available   BOOLEAN NOT NULL DEFAULT 1, -- false = excluded from agent search
    embedding   BLOB,                       -- serialised float32 vector for fuzzy search
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

`embedding` is computed once on product creation/update and stored. No vector DB needed at PoC scale.

### `order_items`

```sql
CREATE TABLE order_items (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id   TEXT NOT NULL REFERENCES sessions(id),
    product_code TEXT NOT NULL REFERENCES products(code),
    quantity     INTEGER NOT NULL DEFAULT 1,
    unit_price   DECIMAL(10,2) NOT NULL,    -- price snapshot at time of add
    added_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    removed_at   DATETIME,                  -- soft-delete; preserves audit trail
    UNIQUE(session_id, product_code)
);
```

### `session_logs`

Append-only event log. Every meaningful event in a session is written here.

```sql
CREATE TABLE session_logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  TEXT NOT NULL REFERENCES sessions(id),
    event_type  TEXT NOT NULL,
    -- Values: asr_result | agent_reply | tool_call | item_added | item_removed
    --         order_confirmed | checkout_initiated | checkout_success | error | session_ended
    payload     TEXT,           -- JSON blob; schema varies by event_type
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

**Log payload examples:**

```json
// asr_result
{ "raw_transcript": "I'd like a black coffee", "language_detected": "en", "confidence": 0.94 }

// tool_call  (one row per tool invocation)
{ "tool": "search_products", "args": { "query": "black coffee" }, "result_count": 2 }

// item_added
{ "product_code": "BLK001", "name": "Black Coffee", "quantity": 1, "unit_price": 4.50 }

// item_removed
{ "product_code": "BLK001", "quantity": 1, "reason": "user_request" }

// agent_reply
{ "reply_text": "Got it! One Black Coffee added. Total is RM 4.50." }

// order_confirmed  (after confirmation step)
{ "items": [...], "total": 4.50, "confirmed_by": "voice" }

// checkout_success
{ "qr_payload": "DEMO-REF-001", "total": 4.50, "item_count": 2 }
```

This log is the complete replay of what happened in any session — useful for admin review and debugging wrong orders.

---

## 6. AI/ML Component Design

### 6.1 LLM Agent — Approach

Use Qwen2.5-3B via Ollama with its native tool/function calling. Wrap a simple ReAct loop in Python. No agent framework (LangChain, AutoGen, etc.) — unnecessary complexity for this scope.

For order processing: LLM + tools.
For checkout verification: deterministic rule check only — no LLM in the payment path.

### 6.2 Order Agent Tools

```python
ORDER_TOOLS = [
    {
        "name": "search_products",
        "description": (
            "Find products matching the user's description. "
            "Always call this before add_item — never guess a product code. "
            "Returns up to 5 matches ranked by relevance."
        ),
        "parameters": {
            "query": {"type": "string", "description": "The product the user asked for"}
        }
    },
    {
        "name": "add_item",
        "description": "Add a product to the current order by its exact code.",
        "parameters": {
            "product_code": {"type": "string"},
            "quantity": {"type": "integer", "default": 1}
        }
    },
    {
        "name": "remove_item",
        "description": "Remove a product from the order. Pass quantity=-1 to remove all.",
        "parameters": {
            "product_code": {"type": "string"},
            "quantity": {"type": "integer", "default": 1}
        }
    },
    {
        "name": "get_order_summary",
        "description": "Get the current order contents and total price.",
        "parameters": {}
    },
    {
        "name": "clear_order",
        "description": "Remove all items from the order.",
        "parameters": {}
    }
]
```

**Tool call sequence for unrecognised product:**

```
User: "I want the spicy thing"
→ search_products("spicy thing") → returns: [Spicy Chicken Burger, Chilli Fries]
→ LLM reply: "I found Spicy Chicken Burger and Chilli Fries — which one would you like?"
→ User: "The burger"
→ search_products("spicy chicken burger") → returns: [Spicy Chicken Burger, code=SCB001]
→ add_item("SCB001", 1)
→ LLM reply: "Done! One Spicy Chicken Burger added."
```

### 6.3 Fuzzy Product Search

SQL `LIKE` alone fails on synonym matches ("americano" vs "black coffee") or partial words. Instead, embed product name + description with `all-MiniLM-L6-v2` (22 MB) at startup and store the vector in the `embedding` column. On `search_products`, compute cosine similarity between the query embedding and all available products, then merge with a SQL LIKE ranking.

```python
# At startup / product save
from sentence_transformers import SentenceTransformer
model = SentenceTransformer("all-MiniLM-L6-v2")

def compute_embedding(product: Product) -> bytes:
    text = f"{product.name} {product.description or ''}"
    vec = model.encode(text, normalize_embeddings=True)
    return vec.tobytes()

# At search time
def search_products(query: str, top_k: int = 5) -> list[Product]:
    q_vec = model.encode(query, normalize_embeddings=True)
    products = db.get_all_available_products()
    scored = []
    for p in products:
        p_vec = np.frombuffer(p.embedding, dtype=np.float32)
        score = float(np.dot(q_vec, p_vec))  # cosine sim (both L2-normalised)
        scored.append((score, p))
    scored.sort(reverse=True)
    return [p for _, p in scored[:top_k]]
```

No vector DB required. At PoC scale (< 500 products), in-memory numpy is fast enough.

Re-compute embeddings when a product is created or its name/description changes.

### 6.4 Multilingual Voice Input

`Qwen3-ASR` via `funasr` performs automatic speech recognition and language identification. It is highly optimized for multi-language input and transcribes audio directly:

```python
# Convert 16-bit PCM to float32 normalized between -1.0 and 1.0
audio_data = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0

# FunASR expects input audio list containing the speech array
res = self.model.generate(
    input=[audio_data],
    disable_update=True
)
transcript = res[0].get("text", "").strip()
detected_lang = res[0].get("language", "auto")
confidence = 1.0  # Log detected language for admin review
```

The agent processes the transcribed text directly. Log `detected_lang` and `confidence` in the `asr_result` event for admin audit logging.

### 6.5 Model Warm-Up at Startup

Cold-starts on first request add considerable latency. We eliminate it with dummy warm-up passes during the backend server startup:

```python
# 1. Warm up ASR (Qwen3-ASR)
silence = np.zeros(1600, dtype=np.int16)
await asyncio.to_thread(asr_service.transcribe, silence.tobytes())

# 2. Warm up Embeddings
await asyncio.to_thread(embeddings_service.compute_embedding, "warmup")

# 3. Warm up LLM (Ollama)
await llm_service.chat(
    model=LLM_MODEL,
    messages=[{"role": "user", "content": "hi"}],
    options={"num_predict": 1}
)

# 4. Warm up Piper TTS
await asyncio.to_thread(tts_service.synthesize, "warmup")
```
```

---

## 7. Backend API Specification

### Base URL: `http://[device-ip]:8000`

### 7.1 Session Endpoints

```
POST   /sessions                    Create new session
GET    /sessions/{id}               Get session detail + current order
GET    /sessions/{id}/logs          Full event log for session
PATCH  /sessions/{id}/end           Manually end session
```

**POST /sessions**

Request:
```json
{ "slug": "lime-mango-torch" }   // optional; auto-generated if omitted
```

Response:
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "slug": "lime-mango-torch",
  "status": "active",
  "created_at": "2025-06-01T10:00:00Z"
}
```

Slug generation if omitted: pick 3 random words from a seeded word list table in the format `[word]-[word]-[word]`, retry on collision (rare).

### 7.2 Product Endpoints

```
GET    /products                    List all (admin; includes unavailable)
GET    /products/available          List available only (used by frontend display)
POST   /products                    Create product
PUT    /products/{code}             Update product (recomputes embedding if name/desc changed)
DELETE /products/{code}             Soft delete (sets available=false)
```

**POST /products — validation**

| Field | Rule |
|---|---|
| `code` | Alphanumeric only, 1–10 chars, unique |
| `name` | Alphanumeric + spaces, 1–32 chars |
| `description` | Alphanumeric + basic punctuation, max 256 chars, optional |
| `price` | ≥ 0.00 |
| `available` | Boolean, default `true` |

### 7.3 Voice WebSocket

```
WS  /ws/voice/{session_id}
```

**Frame protocol:**

| Direction | Frame type | Content |
|---|---|---|
| Client → Server | Binary | PCM audio chunk (16-bit, 16kHz, mono) |
| Client → Server | Text | `"END"` — signals end of utterance |
| Server → Client | Text JSON | Reply payload (see below) |

**Server reply (success):**
```json
{
  "type": "agent_reply",
  "transcript": "I'd like a black coffee please",
  "detected_language": "en",
  "reply_text": "Got it! One Black Coffee added. Your total is RM 4.50.",
  "audio_base64": "UklGRi...",  // base64-encoded synthesized Piper TTS audio
  "order_summary": {
    "items": [
      { "code": "BLK001", "name": "Black Coffee", "quantity": 1, "subtotal": 4.50 }
    ],
    "total": 4.50,
    "item_count": 1
  },
  "requires_confirmation": false
}
```

**Server reply (confirmation required — see §8.3):**
```json
{
  "type": "confirmation_required",
  "reply_text": "You have Black Coffee × 1 and Butter Croissant × 1. Total is RM 8.50. Say 'yes' to confirm or 'change' to edit.",
  "audio_base64": "UklGRi...",  // base64-encoded synthesized Piper TTS audio
  "order_summary": { ... },
  "requires_confirmation": true
}
```

**Server reply (error):**
```json
{
  "type": "error",
  "reply_text": "Sorry, I didn't catch that — could you try again?"
}
```

Backend returns reply text, order summary, and base64-encoded Piper TTS audio. The browser decodes the audio and plays it back, falling back to browser-native `window.speechSynthesis` if `audio_base64` is empty.

### 7.4 Checkout Endpoint

```
POST /sessions/{session_id}/checkout
```

Request:
```json
{ "qr_payload": "DEMO-REF-001" }
```

Response (success):
```json
{
  "status": "success",
  "receipt": {
    "session_id": "...",
    "slug": "lime-mango-torch",
    "items": [ ... ],
    "total": 8.50,
    "payment_ref": "DEMO-REF-001",
    "timestamp": "2025-06-01T10:05:00Z"
  }
}
```

Response (failure):
```json
{ "status": "error", "reason": "Order is empty" }
```

### 7.5 Admin Endpoints

```
GET    /admin/sessions              List all sessions (?status=active|ended|error&date=YYYY-MM-DD)
GET    /admin/sessions/{id}/logs    Full event log
GET    /admin/stats                 Counts: sessions today, orders today, top products
```

---

## 8. Frontend — User (/user)

### 8.1 Layout

```
┌──────────────────────────────────────────────────────┐
│  ☰  V2Order   lime-mango-torch              🟢 Active  │  ← top bar
├──────────────────────────────────────────────────────┤
│                                                       │
│  ── Session started ─────────────────────────────    │
│                                                       │
│  10:02  You:    "I'd like a black coffee"             │
│  10:02  V2Order: Got it! One Black Coffee added.      │
│                  Total is RM 4.50.                    │
│                                                       │
│  10:04  You:    "And a croissant"                     │
│  10:04  V2Order: Added Butter Croissant. Total RM 8.50│
│                                                       │
│  ── Confirm your order ──────────────────────────    │
│  │ Black Coffee × 1        RM 4.50                  │ │
│  │ Butter Croissant × 1    RM 4.00                  │ │
│  │ Total                   RM 8.50                  │ │
│  │ [✓ Confirm Order]  [✗ Keep Editing]              │ │
│                                                       │
│                           ← auto-scrolls to bottom    │
├──────────────────────────────────────────────────────┤
│   [+ New Session]   [🎤 Hold to Speak]  [📷 Checkout]│  ← action bar
└──────────────────────────────────────────────────────┘
```

### 8.2 Drawer Menu

Slides from left. Contains:

- App name + version
- Sessions list — each entry: slug, status dot (🟢 Active / ⚫ Ended / 🔴 Error), relative time
- Tap a session → load its log into the scroll area
- Footer: device IP, server status indicator (ping /health)

### 8.3 Scroll Area — Message Types

| Type | Format | Visual |
|---|---|---|
| User transcript | `[HH:mm] You: "..."` | Muted |
| Assistant reply | `[HH:mm] V2Order: ...` | White |
| System event | `── Session started ──` | Centered, faded |
| Confirmation prompt | Boxed order summary + two buttons | Highlighted box |
| Receipt | Formatted text block | Monospace box |
| Error | `⚠ ...` | Red tint |

### 8.4 Order Confirmation Step

When the user says something resembling "checkout", "that's it", "done", "I'm ready", or "confirm order" (detected by the agent, not keyword matching — the LLM decides), the backend returns `type: "confirmation_required"` instead of a normal reply.

The frontend renders an inline confirmation box inside the scroll area:

```
┌─ Confirm your order ────────────────────────────────┐
│  Black Coffee × 1               RM 4.50              │
│  Butter Croissant × 1           RM 4.00              │
│  ─────────────────────────────────────────           │
│  Total                          RM 8.50              │
│                                                      │
│  [✓ Looks good — checkout]   [✗ Keep editing]        │
└──────────────────────────────────────────────────────┘
```

- **Confirm** → triggers the checkout camera flow
- **Keep editing** → dismisses the box, voice button re-enabled
- This step is also reachable by pressing the Checkout button directly (skips the voice confirmation, goes straight to camera)

### 8.5 Voice Button (Hold to Speak)

1. **Press:** Check microphone permission. If not granted, show explanation modal.
   - Button turns red with pulsing ring + live waveform bar
   - Open WebSocket to `/ws/voice/{session_id}` (keep alive for session duration)
   - Stream PCM chunks as binary frames
   - **Amplitude check:** only send frames above a minimum amplitude threshold (~200 / 32768). This passively filters background noise and distant cross-talk — the person pressing the button is typically loudest at the mic.
2. **Release:** Send `"END"` text frame. Button shows spinner.
3. **On reply:**
   - Append transcript + reply text to scroll area
   - Auto-scroll to bottom
   - If `audio_base64` is provided, play it using the Web Audio API (Piper neural voice).
   - Otherwise, fall back to browser-native `window.speechSynthesis` speaking `reply_text`.
   - If `type === "confirmation_required"`, render confirmation box instead
4. **On error:** Append error line; button immediately re-enabled
5. **While awaiting:** Button disabled (no double-send)
6. **Disabled when:** session is `ended` or `error`

**Audio playback & fallback TTS implementation:**

```javascript
// Play backend-synthesized Piper TTS audio
const playBase64Audio = async (base64Data, onEnd) => {
  try {
    const arrayBuffer = base64ToArrayBuffer(base64Data)
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer)
    const source = audioCtx.createBufferSource()
    source.buffer = audioBuffer
    source.connect(audioCtx.destination)
    source.onended = () => { onEnd(); audioCtx.close(); }
    source.start(0)
  } catch (e) {
    console.error("Failed to play audio, falling back:", e)
    speakFallback(text, onEnd)
  }
}

// Fallback to browser-native TTS
const speakFallback = (text, onEnd) => {
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.onend = onEnd
  speechSynthesis.speak(utterance)
}
```

Piper TTS provides a high-quality neural voice generated offline on the edge device. The Web Speech API acts as a seamless fallback.

### 8.6 Checkout Button

1. Opens full-screen camera overlay with scanning reticle
2. `jsQR` decodes frames continuously (~10 fps)
3. On QR detected: brief audio cue → overlay closes → `POST /sessions/{id}/checkout`
4. On success: render receipt in scroll area, disable Voice + Checkout buttons, session → Ended
5. On error: toast message, camera can retry
6. Disabled when session is `ended` or `error`

### 8.7 New Session Button

Opens bottom sheet:
- Slug text field (pre-filled with auto-generated slug)
- Regenerate icon (calls `/sessions/generate-slug` or generates client-side from a word list)
- Confirm → `POST /sessions` → switch to new session
- If active session exists: "You have an active session. Start a new one?" confirmation dialog

---

## 9. Frontend — Admin (/admin)

### Tab 1: Sessions

Table with columns: Status dot, Slug, Created, Item count, Total, Actions.

Filters: status dropdown, date picker.

"View Logs" opens a slide-over panel showing the full `session_logs` for that session in order. Each row shows:
- Timestamp
- Event type badge
- Payload rendered readably (transcript for ASR events, item name + qty for add/remove, etc.)

This gives a complete replay of the order conversation — what was said, what tools the agent called, what was added/removed, what the final receipt was.

### Tab 2: Products

CRUD table. Inline edit. Confirm-dialog delete (soft, sets `available=false`).

"Add Product" opens a modal form. On save, backend recomputes the product embedding automatically.

Admin auth: hardcoded token in `.env` for PoC (`ADMIN_TOKEN=...`), checked via a `Bearer` header on all `/admin` routes.

---

## 10. Voice Processing Pipeline

```
```
Browser mic (16-bit PCM, 16kHz mono)
    │
    │  Binary WebSocket frames (4096 samples / ~256 ms per chunk)
    │  Amplitude threshold filter: skip silent chunks client-side
    ▼
Backend: accumulate chunks into byte buffer
    │  On "END" signal from client:
    ▼
Qwen3-ASR-0.6B (funasr)
    │  Output: { transcript: str, detected_language: str, confidence: float }
    │  Time: ~0.3–1.0 s on RPi 5 / CPU
    ▼
Order Agent (ReAct loop, qwen3.5:2b-mlx via Ollama)
    │  Input: transcript + session context + tool definitions
    │  Max 5 tool-call iterations
    │  Output: reply_text + list of tool calls made
    │  Time: ~0.5–1.5 s
    ▼
Piper TTS Speech Generation
    │  Input: clean reply text
    │  Output: base64 WAV audio bytes
    │  Time: ~0.2–0.8 s
    ▼
Log all events to session_logs (including duration timings)
    ▼
WebSocket JSON response → browser
    │  { type, transcript, detected_language, reply_text, audio_base64, order_summary }
    ▼
Browser: append to scroll area + play audio_base64 (or fallback to Web Speech API)
```

**Audio spec:**
- Capture: 16-bit PCM, 16000 Hz, mono (ASR requirement)
- Chunk: 4096 samples (~256 ms)
- Max utterance: 30 s (hard buffer cap)
- Client-side silence filter: skip chunks with peak amplitude < 200/32768

---

## 11. Order Agent Design

### ReAct Loop & Conversational History

The order agent loads previous dialog logs (ASR transcripts and assistant replies) to build conversational memory, then runs a ReAct loop:

```python
async def run_order_agent(db: SqlSession, session_id: str, transcript: str) -> AgentResult:
    system_prompt = build_system_prompt(db, session_id)
    messages = [{"role": "system", "content": system_prompt}]

    # Load multi-turn history from DB session logs
    logs = crud.get_session_logs(db, session_id)
    history_messages = []
    for log in logs:
        # Reconstruct chat logs into memory
        if log.event_type == "asr_result":
            history_messages.append({"role": "user", "content": log.payload.get("raw_transcript")})
        elif log.event_type == "agent_reply":
            history_messages.append({"role": "assistant", "content": log.payload.get("reply_text")})
    
    # Append the new user transcript
    history_messages.append({"role": "user", "content": transcript})
    messages.extend(history_messages)

    tool_calls_history = []

    for _ in range(MAX_ITER := 5):
        resp = await llm_service.chat(model=LLM_MODEL, messages=messages, tools=ORDER_TOOLS)
        message = resp.get("message", {})
        content = message.get("content")
        tool_calls = message.get("tool_calls")

        if tool_calls:
            messages.append(message)
            for tc in tool_calls:
                name = tc.get("function", {}).get("name")
                args = tc.get("function", {}).get("arguments", {})
                result = await execute_tool(db, session_id, name, args)
                
                # Forward tool_call_id to remain Ollama-compliant
                tool_msg = {
                    "role": "tool",
                    "name": name,
                    "content": json.dumps(result)
                }
                if tc.get("id"):
                    tool_msg["tool_call_id"] = tc.get("id")
                messages.append(tool_msg)
        else:
            reply_text = content or "I didn't understand that."
            return AgentResult(reply_text, tool_calls_history)

    return AgentResult("Sorry, I had trouble with that. Could you repeat?", tool_calls_history)
```

### System Prompt

```
You are a friendly ordering assistant at a self-service kiosk.
Keep all replies to 1–2 short sentences — the customer will hear this spoken aloud.
You MUST call search_products before add_item — never invent or guess a product code.
If search_products returns no matches, ask the customer to clarify.
Do not mention tool names, JSON, or technical details.
When the customer signals they are done ordering (e.g. "that's it", "done", "checkout"),
  reply asking them to confirm the order by including [CONFIRM_ORDER] in the reply.
```

### Concurrency Lock

```python
from collections import defaultdict
import asyncio

_session_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)

async def handle_voice_request(session_id: str, audio: bytes) -> AgentResult:
    lock = _session_locks[session_id]
    if lock.locked():
        return AgentResult(reply_text="Just a moment...")  # still processing previous request
    async with lock:
        return await full_pipeline(session_id, audio)
```

One lock per session. Multiple sessions do not block each other (but Ollama itself still serializes at inference time).

---

## 12. Checkout & Payment Flow

```
User: press Checkout button  (or says "done" → confirmation box → confirm)
    │
    ▼
Frontend: open full-screen camera overlay
    │  jsQR scanning at ~10 fps
    ▼ (any QR detected)
Frontend: close overlay, show "Processing..." overlay
    │
    │  POST /sessions/{id}/checkout  { qr_payload: "..." }
    ▼
Backend: deterministic verifier (no LLM)
    │  1. Session exists + status == "active"
    │  2. order_items count > 0
    │  3. total > 0.00
    │  All pass → continue; any fail → return error with reason
    ▼
Mock payment processor
    │  PoC rule: any non-null qr_payload = payment success
    │  (future: call real payment API here)
    ▼
DB writes:
    │  - Insert receipt JSON into sessions.receipt
    │  - Set sessions.status = "ended", sessions.ended_at = now()
    │  - Log "checkout_success" event to session_logs
    ▼
Response: { status: "success", receipt: { ... } }
    ▼
Frontend:
    │  - Render formatted receipt in scroll area
    │  - Speak "Thank you! Your order is confirmed." via speechSynthesis
    │  - Disable Voice + Checkout buttons
    │  - Update session dot → ⚫ Ended
```

**Receipt block (rendered in scroll area):**

```
══════════════════════════════════
         V2ORDER RECEIPT
══════════════════════════════════
Session : lime-mango-torch
Date    : 01 Jun 2025  10:05 AM
──────────────────────────────────
Black Coffee × 1          RM 4.50
Butter Croissant × 1      RM 4.00
──────────────────────────────────
TOTAL                     RM 8.50
──────────────────────────────────
Payment : DEMO-REF-001
Status  : ✓ PAID
══════════════════════════════════
         Thank you!
══════════════════════════════════
```

---

## 13. Non-Functional Requirements

| Requirement | Target |
|---|---|
| Voice round-trip (button release → spoken reply) | < 3 s p90 |
| Checkout flow (QR scan → receipt rendered) | < 2 s |
| Server startup (including model warm-up) | < 30 s |
| Browser support | Chrome / Edge latest |
| Minimum display width | 375 px (mobile-first) |
| Audio SNR floor | ≥ 15 dB (below this, ASR degrades noticeably) |
| Concurrent voice sessions | 1 active inference; others return "Just a moment" |
| Session stale auto-expiry | After 30 min inactivity (configurable in .env) |

---

## 14. Future Enhancements

Items deferred from PoC scope, in rough priority order.

**VAD (Silence-triggered recording):** Replace hold-to-talk with `silero-vad` (ONNX, ~1 MB). Trigger on speech onset, stop on 800 ms silence. The single most impactful UX upgrade.

**Voiceprint / speaker isolation:** Out of scope for PoC. See §15.1 for reasoning. If genuinely needed later, `pyannote/speaker-diarization` is the standard library, but it's ~500 MB and slow on ARM without GPU. The pragmatic alternative is a directional mic + proximity assumption.

**Session QR for customer self-join:** On session creation, display a QR code containing `http://[device-ip]/user?session=[slug]`. Customer scans it to open the ordering UI on their own phone — no staff touchpoint.

**Thermal printer receipt:** `/sessions/{id}/receipt/print` endpoint using `python-escpos` to a USB thermal printer.

**Inventory tracking:** Add `stock_quantity` to products. Decrement on checkout. Agent excludes out-of-stock items from search.

**Multi-terminal:** Add `terminal_id` to sessions for multiple ordering stations sharing one backend.

**Streaming TTS Chunks (backend Piper):** Currently, the backend synthesizes the complete text before sending the audio. Future versions can stream synthesized audio chunks incrementally as they are generated to decrease the time-to-first-sound latency.

---

## 15. Open Design Notes

### 15.1 Voiceprint / Cross-Voice Problem

**Problem:** Multiple people talking near the mic during button press causes confused transcripts.

**Why voiceprint recognition is not in scope:** Speaker diarization (pyannote.audio) requires ~500 MB RAM plus significant CPU per inference. It would consume most of the remaining headroom and add ~1–2 s latency for a problem that physical design largely solves.

**Pragmatic mitigations (implement in PoC):**

1. **Push-to-talk is already a speaker selector.** The person pressing the button has implicitly claimed the turn.
2. **Amplitude threshold filtering** (already in §10): skip audio chunks below a minimum level client-side. The person at the mic is typically 10–15 dB louder than bystanders.
3. **Audio cue on press:** Play a short "beep" or "listening" tone when the button is pressed. This signals others to stop talking — a social cue that works in practice at kiosks.
4. **Max utterance cap** (30 s already set): short natural cap on accidental multi-speaker capture.

**If this remains a real problem in testing:** Add a server-side amplitude envelope check — compare RMS of the first 0.5 s of audio (when the speaker is close to the mic) against the rest of the buffer. If variance is too high, flag the transcript as potentially multi-speaker and ask the user to repeat.

### 15.2 Session Stale Expiry Implementation

A background asyncio task runs every 5 minutes:

```python
async def expire_stale_sessions():
    while True:
        await asyncio.sleep(300)
        cutoff = datetime.utcnow() - timedelta(minutes=STALE_MINUTES)
        stale = db.get_sessions_older_than(cutoff, status="active")
        for session in stale:
            db.update_session_status(session.id, "ended")
            db.log_event(session.id, "session_ended", {"reason": "stale_timeout"})
```

`STALE_MINUTES` defaults to 30; set in `.env`.

### 15.3 Q4 — Why Backend TTS with Frontend Fallback

Backend TTS using Piper was integrated to solve the inconsistency of client-side browser voices (which vary drastically by OS, vendor, and user settings). Running Piper locally on the backend ensures a consistent, high-quality, branded neural voice (`en_US-ryan-medium`). However, the frontend keeps the native Web Speech API (`window.speechSynthesis`) as a fallback in case backend TTS generation errors out, ensuring voice output is never completely lost.

---

## Appendix — File Structure

```
v2order/
├── backend/
│   ├── main.py                  # FastAPI app + startup warm-up
│   ├── routers/
│   │   ├── sessions.py
│   │   ├── products.py
│   │   ├── voice.py             # WebSocket handler
│   │   ├── checkout.py
│   │   └── admin.py
│   ├── services/
│   │   ├── asr.py               # Qwen3-ASR model transcription (via funasr)
│   │   ├── embeddings.py        # sentence-transformers wrapper + search
│   │   ├── llm.py               # Ollama async client
│   │   ├── tts.py               # Piper local TTS voice synthesis
│   │   └── agent.py             # ReAct loop + memory + tool execution
│   ├── db/
│   │   ├── models.py            # SQLAlchemy models
│   │   ├── crud.py              # DB operations
│   │   └── seed.py              # Slug word list
│   ├── tasks.py                 # Background tasks (stale session expiry loop)
│   └── config.py                # dotenv settings
│
├── client/
│   └── apps/web/src/
│       ├── pages/
│       │   ├── User.tsx         # User dual-pane UI (Chats | Orders)
│       │   └── Admin.tsx
│       ├── components/
│       │   ├── Drawer.tsx       # Session switching and status
│       │   ├── ScrollArea.tsx
│       │   ├── VoiceButton.tsx  # Push-to-talk recorder
│       │   ├── CheckoutButton.tsx
│       │   ├── ConfirmationBox.tsx
│       │   ├── NewSessionModal.tsx
│       │   ├── QRScanner.tsx
│       │   └── admin/
│       │       ├── SessionTable.tsx
│       │       ├── LogViewer.tsx  # Latency performance audit viewer
│       │       └── ProductTable.tsx
│       ├── hooks/
│       │   ├── useVoiceStream.ts  # Web Audio API + WebSocket with session isolation
│       │   ├── useTTS.ts          # Fallback Web Speech API wrapper
│       │   └── useSession.ts
│       └── store/
│           └── useAppStore.ts
│
├── data/
│   └── v2order.db
│
├── .env.example
├── requirements.txt
└── README.md
```

---

*V2Order Product Specification v0.2 — PoC scope*
import asyncio
import time
import base64
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from collections import defaultdict
from db.database import SessionLocal
from db import crud
from services.asr import asr_service
from services.agent import run_order_agent
from services.tts import tts_service

router = APIRouter(prefix="/ws/voice", tags=["Voice"])

# Concurrency locks: one lock per session
_session_locks = defaultdict(asyncio.Lock)

@router.websocket("/{session_id}")
async def websocket_voice_endpoint(websocket: WebSocket, session_id: str):
    await websocket.accept()

    db = SessionLocal()
    try:
        # 1. Validate session
        db_session = crud.get_session(db, session_id)
        if not db_session:
            await websocket.send_json({
                "type": "error",
                "reply_text": "Session not found."
            })
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        if db_session.status != "active":
            await websocket.send_json({
                "type": "error",
                "reply_text": f"Session is already closed (status: {db_session.status})."
            })
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        audio_buffer = bytearray()
        lock = _session_locks[session_id]

        while True:
            # Receive frame (could be binary PCM or text command like "END")
            message = await websocket.receive()
            
            if "bytes" in message:
                audio_buffer.extend(message["bytes"])
                
            elif "text" in message:
                text_cmd = message["text"].strip()
                if text_cmd == "END":
                    # Utterance finished, trigger processing pipeline
                    if len(audio_buffer) == 0:
                        await websocket.send_json({
                            "type": "error",
                            "reply_text": "No audio received."
                        })
                        continue

                    # Check concurrency lock
                    if lock.locked():
                        await websocket.send_json({
                            "type": "agent_reply",
                            "transcript": "",
                            "detected_language": "en",
                            "reply_text": "Just a moment, still processing your previous request...",
                            "order_summary": get_current_summary(db, session_id),
                            "requires_confirmation": False
                        })
                        # Keep audio buffer to retry or let client restart
                        continue

                    async with lock:
                        try:
                            # 1. Transcribe audio
                            audio_bytes = bytes(audio_buffer)
                            audio_buffer.clear()  # reset buffer for next phrase

                            # Transcribe (auto-translates to English)
                            t_start_asr = time.perf_counter()
                            transcript, lang, confidence = asr_service.transcribe(audio_bytes)
                            asr_ms = int((time.perf_counter() - t_start_asr) * 1000)
                            
                            # Log ASR event
                            crud.log_event(db, session_id, "asr_result", {
                                "raw_transcript": transcript,
                                "language_detected": lang,
                                "confidence": confidence,
                                "duration_ms": asr_ms
                            })

                            if not transcript:
                                await websocket.send_json({
                                    "type": "error",
                                    "reply_text": "Sorry, I didn't catch that — could you try speaking again?"
                                })
                                continue

                            # Update session activity timestamp
                            crud.update_session_last_seen(db, session_id)

                            # 2. Run LLM agent ReAct loop
                            t_start_llm = time.perf_counter()
                            agent_result = await run_order_agent(db, session_id, transcript)
                            llm_ms = int((time.perf_counter() - t_start_llm) * 1000)

                            # Get fresh order summary
                            summary = get_current_summary(db, session_id)

                            # 3. Generate speech audio via Piper TTS
                            audio_base64 = ""
                            tts_ms = 0
                            try:
                                t_start_tts = time.perf_counter()
                                speech_bytes = await asyncio.to_thread(tts_service.synthesize, agent_result.clean_reply_text)
                                tts_ms = int((time.perf_counter() - t_start_tts) * 1000)
                                if speech_bytes:
                                    audio_base64 = base64.b64encode(speech_bytes).decode("utf-8")
                            except Exception as tts_err:
                                print(f"TTS generation failed: {tts_err}")

                            # Log agent response
                            crud.log_event(db, session_id, "agent_reply", {
                                "reply_text": agent_result.reply_text,
                                "duration_ms": llm_ms,
                                "tts_duration_ms": tts_ms
                            })

                            # Send response back to user
                            await websocket.send_json({
                                "type": "confirmation_required" if agent_result.requires_confirmation else "agent_reply",
                                "transcript": transcript,
                                "detected_language": lang,
                                "reply_text": agent_result.clean_reply_text,
                                "audio_base64": audio_base64,
                                "order_summary": summary,
                                "requires_confirmation": agent_result.requires_confirmation
                            })

                        except Exception as e:
                            db.rollback()
                            import traceback
                            traceback.print_exc()
                            await websocket.send_json({
                                "type": "error",
                                "reply_text": f"Error during processing: {str(e)}"
                            })

    except WebSocketDisconnect:
        pass
    finally:
        db.close()

def get_current_summary(db, session_id: str) -> dict:
    """Helper to construct order details list and subtotal sum."""
    items = crud.get_active_order_items(db, session_id)
    summary_items = []
    total = 0.0
    for item in items:
        prod = crud.get_product(db, item.product_code)
        subtotal = float(item.unit_price) * item.quantity
        summary_items.append({
            "code": item.product_code,
            "name": prod.name if prod else item.product_code,
            "quantity": item.quantity,
            "subtotal": subtotal
        })
        total += subtotal
    return {
        "items": summary_items,
        "total": total,
        "item_count": sum(i["quantity"] for i in summary_items)
    }

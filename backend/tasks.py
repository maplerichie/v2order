import asyncio
from datetime import datetime, timedelta
from db.database import SessionLocal
from db import crud
from config import STALE_MINUTES

async def expire_stale_sessions_loop():
    """Background task loop checking for inactive sessions and auto-ending them."""
    print(f"Starting background stale session expiry task (threshold: {STALE_MINUTES}m)...")
    while True:
        try:
            # Sleep first or check immediately. Checking every 60 seconds is fine.
            await asyncio.sleep(60)

            db = SessionLocal()
            try:
                cutoff = datetime.utcnow() - timedelta(minutes=STALE_MINUTES)
                stale_sessions = crud.get_sessions_older_than(db, cutoff, status="active")
                
                for s in stale_sessions:
                    print(f"Expiring stale session: {s.slug} (ID: {s.id}, last seen: {s.last_seen_at})")
                    crud.update_session_status(db, s.id, "ended")
                    crud.log_event(db, s.id, "session_ended", {
                        "reason": "stale_timeout",
                        "inactive_minutes": STALE_MINUTES
                    })
            except Exception as e:
                print(f"Error checking stale sessions in DB: {e}")
            finally:
                db.close()
                
        except asyncio.CancelledError:
            print("Background stale session expiry task cancelled.")
            break
        except Exception as e:
            print(f"Error in background task runner: {e}")

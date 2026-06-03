import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as SqlSession
from db.database import get_db
from db import crud
from db.seed import generate_random_slug

router = APIRouter(prefix="/sessions", tags=["Sessions"])

@router.post("", response_model=dict, status_code=status.HTTP_201_CREATED)
def create_new_session(payload: dict = None, db: SqlSession = Depends(get_db)):
    """Creates a new ordering session. If slug is omitted, auto-generate it."""
    slug = None
    if payload:
        slug = payload.get("slug")
    
    if not slug:
        slug = generate_random_slug(db)
    
    # Check if custom slug already exists
    existing = crud.get_session_by_slug(db, slug)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Session slug already exists."
        )
    
    session_id = str(uuid.uuid4())
    db_session = crud.create_session(db, session_id, slug)
    crud.log_event(db, session_id, "session_started", {"slug": slug})
    
    return {
        "id": db_session.id,
        "slug": db_session.slug,
        "status": db_session.status,
        "created_at": db_session.created_at.isoformat() + "Z"
    }

@router.get("/{session_id}", response_model=dict)
def get_session_details(session_id: str, db: SqlSession = Depends(get_db)):
    """Retrieve details for a session and its active order items."""
    db_session = crud.get_session(db, session_id)
    if not db_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found."
        )
    
    items = crud.get_active_order_items(db, session_id)
    order_items = []
    total = 0.0
    for item in items:
        prod = crud.get_product(db, item.product_code)
        subtotal = float(item.unit_price) * item.quantity
        order_items.append({
            "product_code": item.product_code,
            "name": prod.name if prod else item.product_code,
            "quantity": item.quantity,
            "unit_price": float(item.unit_price),
            "subtotal": subtotal
        })
        total += subtotal
    
    return {
        "id": db_session.id,
        "slug": db_session.slug,
        "status": db_session.status,
        "created_at": db_session.created_at.isoformat() + "Z",
        "last_seen_at": db_session.last_seen_at.isoformat() + "Z",
        "ended_at": db_session.ended_at.isoformat() + "Z" if db_session.ended_at else None,
        "receipt": db_session.receipt,
        "error_msg": db_session.error_msg,
        "order": {
            "items": order_items,
            "total": total,
            "item_count": sum(i["quantity"] for i in order_items)
        }
    }

@router.get("/{session_id}/logs", response_model=list)
def get_session_logs(session_id: str, db: SqlSession = Depends(get_db)):
    """Retrieve append-only history of session events."""
    db_session = crud.get_session(db, session_id)
    if not db_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found."
        )
    
    logs = crud.get_session_logs(db, session_id)
    import json
    parsed_logs = []
    for log in logs:
        parsed_logs.append({
            "id": log.id,
            "session_id": log.session_id,
            "event_type": log.event_type,
            "payload": json.loads(log.payload) if log.payload else {},
            "created_at": log.created_at.isoformat() + "Z"
        })
    return parsed_logs

@router.patch("/{session_id}/end", response_model=dict)
def end_session_manually(session_id: str, db: SqlSession = Depends(get_db)):
    """Manually ends/closes an active session."""
    db_session = crud.get_session(db, session_id)
    if not db_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found."
        )
    
    if db_session.status != "active":
        return {
            "status": "success",
            "message": f"Session already ended in state: {db_session.status}"
        }
        
    crud.update_session_status(db, session_id, "ended")
    crud.log_event(db, session_id, "session_ended", {"reason": "manual_request"})
    
    return {
        "status": "success",
        "message": "Session ended successfully."
    }

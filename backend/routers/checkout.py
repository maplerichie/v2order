from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as SqlSession
from db.database import get_db
from db import crud
from datetime import datetime

router = APIRouter(prefix="/sessions", tags=["Checkout"])

@router.post("/{session_id}/checkout", response_model=dict)
def checkout_session(session_id: str, payload: dict, db: SqlSession = Depends(get_db)):
    """Verifies orders, records receipt, and transitions session status to ended."""
    qr_payload = payload.get("qr_payload")
    if not qr_payload:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing required 'qr_payload' for payment verification."
        )

    db_session = crud.get_session(db, session_id)
    if not db_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found."
        )

    if db_session.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot checkout. Session is currently '{db_session.status}'."
        )

    items = crud.get_active_order_items(db, session_id)
    if not items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot checkout an empty order."
        )

    # Compute totals and construct receipt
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

    if total <= 0.0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Order total must be greater than zero."
        )

    # Generate receipt JSON
    timestamp = datetime.utcnow().isoformat() + "Z"
    receipt = {
        "session_id": session_id,
        "slug": db_session.slug,
        "items": order_items,
        "total": total,
        "payment_ref": qr_payload,
        "timestamp": timestamp
    }

    # Save to database and end session
    crud.save_session_receipt(db, session_id, receipt)
    crud.log_event(db, session_id, "checkout_success", {
        "qr_payload": qr_payload,
        "total": total,
        "item_count": len(order_items)
    })

    return {
        "status": "success",
        "receipt": receipt
    }

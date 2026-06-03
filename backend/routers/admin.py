from fastapi import APIRouter, Depends, HTTPException, Header, status
from sqlalchemy.orm import Session as SqlSession
from sqlalchemy import func
from db.database import get_db
from db import crud
from db.models import Session, OrderItem, Product
from routers.products import verify_admin
from datetime import datetime, date, time
import json

router = APIRouter(prefix="/admin", tags=["Admin"])

@router.get("/sessions", response_model=list)
def list_sessions(
    status_filter: str = None, 
    date_filter: str = None, 
    db: SqlSession = Depends(get_db), 
    auth: None = Depends(verify_admin)
):
    """Retrieve filtered list of sessions for auditing (Admin only)."""
    query = db.query(Session)
    
    if status_filter:
        query = query.filter(Session.status == status_filter)
        
    if date_filter:
        try:
            target_date = datetime.strptime(date_filter, "%Y-%m-%d").date()
            start_dt = datetime.combine(target_date, time.min)
            end_dt = datetime.combine(target_date, time.max)
            query = query.filter(Session.created_at.between(start_dt, end_dt))
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid date format. Must be YYYY-MM-DD."
            )
            
    sessions = query.order_by(Session.created_at.desc()).all()
    
    result = []
    for s in sessions:
        items = crud.get_active_order_items(db, s.id)
        total = sum(float(i.unit_price) * i.quantity for i in items)
        item_count = sum(i.quantity for i in items)
        
        result.append({
            "id": s.id,
            "slug": s.slug,
            "status": s.status,
            "created_at": s.created_at.isoformat() + "Z",
            "last_seen_at": s.last_seen_at.isoformat() + "Z",
            "ended_at": s.ended_at.isoformat() + "Z" if s.ended_at else None,
            "item_count": item_count,
            "total": total
        })
    return result

@router.get("/sessions/{session_id}/logs", response_model=list)
def get_admin_session_logs(session_id: str, db: SqlSession = Depends(get_db), auth: None = Depends(verify_admin)):
    """Retrieve full audit log for a session (Admin only)."""
    db_session = crud.get_session(db, session_id)
    if not db_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found."
        )
    
    logs = crud.get_session_logs(db, session_id)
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

@router.get("/stats", response_model=dict)
def get_admin_stats(db: SqlSession = Depends(get_db), auth: None = Depends(verify_admin)):
    """Get system metrics (sales, session counts, popular items) for today (Admin only)."""
    today = date.today()
    start_dt = datetime.combine(today, time.min)
    end_dt = datetime.combine(today, time.max)
    
    # 1. Total sessions today
    total_sessions_today = db.query(Session).filter(Session.created_at.between(start_dt, end_dt)).count()
    
    # 2. Completed orders (ended status) today
    orders_today = db.query(Session).filter(
        Session.status == "ended",
        Session.created_at.between(start_dt, end_dt)
    ).all()
    
    orders_count = len(orders_today)
    
    # 3. Total revenue today
    total_sales = 0.0
    for order in orders_today:
        if order.receipt:
            try:
                receipt_data = json.loads(order.receipt)
                total_sales += float(receipt_data.get("total", 0.0))
            except:
                pass

    # 4. Top products today (from completed sessions)
    completed_session_ids = [order.id for order in orders_today]
    
    top_products = []
    if completed_session_ids:
        # Group active order items in completed sessions by product code
        items_query = db.query(
            OrderItem.product_code,
            func.sum(OrderItem.quantity).label("total_qty")
        ).filter(
            OrderItem.session_id.in_(completed_session_ids),
            OrderItem.removed_at.is_(None)
        ).group_by(OrderItem.product_code).order_by(func.sum(OrderItem.quantity).desc()).limit(5).all()
        
        for code, qty in items_query:
            prod = crud.get_product(db, code)
            top_products.append({
                "code": code,
                "name": prod.name if prod else code,
                "quantity": int(qty)
            })

    return {
        "sessions_today": total_sessions_today,
        "orders_today": orders_count,
        "revenue_today": total_sales,
        "top_products": top_products
    }

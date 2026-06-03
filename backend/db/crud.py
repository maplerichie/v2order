import json
from datetime import datetime
from sqlalchemy.orm import Session as SqlSession
from sqlalchemy import and_
from db.models import Session, Product, OrderItem, SessionLog

# --- Session CRUD ---

def create_session(db: SqlSession, session_id: str, slug: str) -> Session:
    db_session = Session(id=session_id, slug=slug, status="active")
    db.add(db_session)
    db.commit()
    db.refresh(db_session)
    return db_session

def get_session(db: SqlSession, session_id: str) -> Session:
    return db.query(Session).filter(Session.id == session_id).first()

def get_session_by_slug(db: SqlSession, slug: str) -> Session:
    return db.query(Session).filter(Session.slug == slug).first()

def get_active_sessions(db: SqlSession) -> list[Session]:
    return db.query(Session).filter(Session.status == "active").all()

def update_session_status(db: SqlSession, session_id: str, status: str, error_msg: str = None) -> Session:
    db_session = get_session(db, session_id)
    if db_session:
        db_session.status = status
        if status in ("ended", "error"):
            db_session.ended_at = datetime.utcnow()
        if error_msg:
            db_session.error_msg = error_msg
        db.commit()
        db.refresh(db_session)
    return db_session

def update_session_last_seen(db: SqlSession, session_id: str) -> Session:
    db_session = get_session(db, session_id)
    if db_session:
        db_session.last_seen_at = datetime.utcnow()
        db.commit()
        db.refresh(db_session)
    return db_session

def save_session_receipt(db: SqlSession, session_id: str, receipt_data: dict) -> Session:
    db_session = get_session(db, session_id)
    if db_session:
        db_session.receipt = json.dumps(receipt_data)
        db_session.status = "ended"
        db_session.ended_at = datetime.utcnow()
        db.commit()
        db.refresh(db_session)
    return db_session

def get_sessions_older_than(db: SqlSession, cutoff: datetime, status: str = "active") -> list[Session]:
    return db.query(Session).filter(
        and_(Session.status == status, Session.last_seen_at < cutoff)
    ).all()

# --- Product CRUD ---

def create_product(db: SqlSession, code: str, name: str, description: str, price: float, available: bool = True, embedding: bytes = None) -> Product:
    db_product = Product(
        code=code,
        name=name,
        description=description,
        price=price,
        available=available,
        embedding=embedding
    )
    db.add(db_product)
    db.commit()
    db.refresh(db_product)
    return db_product

def get_product(db: SqlSession, code: str) -> Product:
    return db.query(Product).filter(Product.code == code).first()

def get_all_products(db: SqlSession) -> list[Product]:
    return db.query(Product).all()

def get_available_products(db: SqlSession) -> list[Product]:
    return db.query(Product).filter(Product.available == True).all()

def update_product(db: SqlSession, code: str, name: str = None, description: str = None, price: float = None, available: bool = None, embedding: bytes = None) -> Product:
    p = get_product(db, code)
    if p:
        if name is not None:
            p.name = name
        if description is not None:
            p.description = description
        if price is not None:
            p.price = price
        if available is not None:
            p.available = available
        if embedding is not None:
            p.embedding = embedding
        p.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(p)
    return p

def soft_delete_product(db: SqlSession, code: str) -> Product:
    return update_product(db, code, available=False)

# --- OrderItem CRUD ---

def add_order_item(db: SqlSession, session_id: str, product_code: str, quantity: int, unit_price: float) -> OrderItem:
    # Check if item exists (active or soft-deleted)
    item = db.query(OrderItem).filter(
        and_(
            OrderItem.session_id == session_id,
            OrderItem.product_code == product_code
        )
    ).first()

    if item:
        if item.removed_at is not None:
            # Restore soft-deleted item with the new quantity and unit price
            item.removed_at = None
            item.quantity = quantity
            item.unit_price = unit_price
        else:
            # Increase quantity
            item.quantity += quantity
            if item.quantity <= 0:
                item.removed_at = datetime.utcnow()
    else:
        if quantity > 0:
            item = OrderItem(
                session_id=session_id,
                product_code=product_code,
                quantity=quantity,
                unit_price=unit_price
            )
            db.add(item)
    
    db.commit()
    if item:
        db.refresh(item)
    return item

def remove_order_item(db: SqlSession, session_id: str, product_code: str, quantity: int = 1) -> OrderItem:
    item = db.query(OrderItem).filter(
        and_(
            OrderItem.session_id == session_id,
            OrderItem.product_code == product_code,
            OrderItem.removed_at.is_(None)
        )
    ).first()

    if item:
        if quantity == -1 or item.quantity <= quantity:
            item.removed_at = datetime.utcnow()
        else:
            item.quantity -= quantity
        db.commit()
        db.refresh(item)
    return item

def get_active_order_items(db: SqlSession, session_id: str) -> list[OrderItem]:
    return db.query(OrderItem).filter(
        and_(
            OrderItem.session_id == session_id,
            OrderItem.removed_at.is_(None)
        )
    ).all()

def clear_order(db: SqlSession, session_id: str):
    items = get_active_order_items(db, session_id)
    now = datetime.utcnow()
    for item in items:
        item.removed_at = now
    db.commit()

# --- SessionLog CRUD ---

def log_event(db: SqlSession, session_id: str, event_type: str, payload: dict) -> SessionLog:
    db_log = SessionLog(
        session_id=session_id,
        event_type=event_type,
        payload=json.dumps(payload)
    )
    db.add(db_log)
    db.commit()
    db.refresh(db_log)
    return db_log

def get_session_logs(db: SqlSession, session_id: str) -> list[SessionLog]:
    return db.query(SessionLog).filter(SessionLog.session_id == session_id).order_by(SessionLog.created_at.asc()).all()

from sqlalchemy import Column, String, Integer, Numeric, Boolean, DateTime, LargeBinary, ForeignKey, UniqueConstraint
from sqlalchemy.orm import declarative_base, relationship
from sqlalchemy.sql import func

Base = declarative_base()

class Session(Base):
    __tablename__ = "sessions"

    id = Column(String, primary_key=True)
    slug = Column(String, nullable=False, unique=True)
    status = Column(String, nullable=False, default="active")  # active | ended | error
    created_at = Column(DateTime, nullable=False, default=func.now())
    last_seen_at = Column(DateTime, nullable=False, default=func.now(), onupdate=func.now())
    ended_at = Column(DateTime)
    receipt = Column(String)  # JSON receipt blob
    error_msg = Column(String)

    order_items = relationship("OrderItem", back_populates="session", cascade="all, delete-orphan")
    logs = relationship("SessionLog", back_populates="session", cascade="all, delete-orphan")

class Product(Base):
    __tablename__ = "products"

    code = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(String)
    price = Column(Numeric(10, 2), nullable=False, default=0.00)
    available = Column(Boolean, nullable=False, default=True)
    embedding = Column(LargeBinary)  # serialized float32 numpy vector
    created_at = Column(DateTime, nullable=False, default=func.now())
    updated_at = Column(DateTime, nullable=False, default=func.now(), onupdate=func.now())

class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String, ForeignKey("sessions.id"), nullable=False)
    product_code = Column(String, ForeignKey("products.code"), nullable=False)
    quantity = Column(Integer, nullable=False, default=1)
    unit_price = Column(Numeric(10, 2), nullable=False)
    added_at = Column(DateTime, nullable=False, default=func.now())
    removed_at = Column(DateTime)  # soft-delete

    __table_args__ = (
        UniqueConstraint("session_id", "product_code", name="uq_session_product"),
    )

    session = relationship("Session", back_populates="order_items")
    product = relationship("Product")

class SessionLog(Base):
    __tablename__ = "session_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String, ForeignKey("sessions.id"), nullable=False)
    event_type = Column(String, nullable=False)  # asr_result | agent_reply | tool_call | item_added | item_removed | etc.
    payload = Column(String)  # JSON string
    created_at = Column(DateTime, nullable=False, default=func.now())

    session = relationship("Session", back_populates="logs")

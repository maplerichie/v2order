from fastapi import APIRouter, Depends, HTTPException, Header, status
from sqlalchemy.orm import Session as SqlSession
from db.database import get_db
from db import crud
from services.embeddings import embeddings_service
from config import ADMIN_TOKEN

router = APIRouter(prefix="/products", tags=["Products"])

def verify_admin(authorization: str = Header(None)):
    """Simple Bearer token admin validator."""
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header."
        )
    try:
        scheme, token = authorization.split()
        if scheme.lower() != "bearer" or token != ADMIN_TOKEN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid admin authorization token."
            )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed Authorization header. Must be 'Bearer <token>'."
        )

@router.get("", response_model=list)
def list_all_products(db: SqlSession = Depends(get_db), auth: None = Depends(verify_admin)):
    """List all products in the catalog (Admin only)."""
    products = crud.get_all_products(db)
    return [{
        "code": p.code,
        "name": p.name,
        "description": p.description,
        "price": float(p.price),
        "available": p.available,
        "created_at": p.created_at.isoformat() + "Z",
        "updated_at": p.updated_at.isoformat() + "Z"
    } for p in products]

@router.get("/available", response_model=list)
def list_available_products(db: SqlSession = Depends(get_db)):
    """List available products only (Public)."""
    products = crud.get_available_products(db)
    return [{
        "code": p.code,
        "name": p.name,
        "description": p.description,
        "price": float(p.price),
        "available": p.available
    } for p in products]

@router.post("", response_model=dict, status_code=status.HTTP_201_CREATED)
def create_new_product(payload: dict, db: SqlSession = Depends(get_db), auth: None = Depends(verify_admin)):
    """Create a new product. Generates text embedding automatically."""
    code = payload.get("code")
    name = payload.get("name")
    description = payload.get("description", "")
    price = payload.get("price")
    available = payload.get("available", True)

    if not code or not name or price is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing required fields: 'code', 'name', 'price'."
        )

    # Validate alphanumeric code
    if not code.isalnum() or len(code) > 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Code must be alphanumeric and max 10 characters."
        )

    existing = crud.get_product(db, code)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Product with code '{code}' already exists."
        )

    # Compute embedding
    embedding = None
    try:
        text = f"{name} {description}"
        embedding = embeddings_service.compute_embedding(text)
    except Exception as e:
        print(f"Failed to generate embedding: {e}")

    p = crud.create_product(
        db=db,
        code=code,
        name=name,
        description=description,
        price=price,
        available=available,
        embedding=embedding
    )

    return {
        "status": "success",
        "product": {
            "code": p.code,
            "name": p.name,
            "description": p.description,
            "price": float(p.price),
            "available": p.available
        }
    }

@router.put("/{code}", response_model=dict)
def update_existing_product(code: str, payload: dict, db: SqlSession = Depends(get_db), auth: None = Depends(verify_admin)):
    """Update a product. Recomputes embedding if name/description is updated."""
    p = crud.get_product(db, code)
    if not p:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product '{code}' not found."
        )

    name = payload.get("name")
    description = payload.get("description")
    price = payload.get("price")
    available = payload.get("available")

    # Determine if embedding update is needed
    recompute = False
    new_name = p.name
    new_description = p.description

    if name is not None and name != p.name:
        new_name = name
        recompute = True
    if description is not None and description != p.description:
        new_description = description
        recompute = True

    embedding = None
    if recompute:
        try:
            text = f"{new_name} {new_description or ''}"
            embedding = embeddings_service.compute_embedding(text)
        except Exception as e:
            print(f"Failed to update embedding: {e}")

    updated = crud.update_product(
        db=db,
        code=code,
        name=name,
        description=description,
        price=price,
        available=available,
        embedding=embedding
    )

    return {
        "status": "success",
        "product": {
            "code": updated.code,
            "name": updated.name,
            "description": updated.description,
            "price": float(updated.price),
            "available": updated.available
        }
    }

@router.delete("/{code}", response_model=dict)
def soft_delete_existing_product(code: str, db: SqlSession = Depends(get_db), auth: None = Depends(verify_admin)):
    """Soft delete a product by setting available = False."""
    p = crud.get_product(db, code)
    if not p:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Product '{code}' not found."
        )
    
    crud.soft_delete_product(db, code)
    return {
        "status": "success",
        "message": f"Product '{code}' disabled (soft deleted)."
    }

import random
from sqlalchemy.orm import Session as SqlSession
from db import crud

WORDS = [
    "lime", "mango", "torch", "apple", "burger", "fries", "shake", "coffee",
    "lemon", "iced", "mint", "sweet", "spicy", "crispy", "golden", "cheese",
    "bacon", "sauce", "onion", "double", "triple", "veggie", "chili", "hot",
    "cold", "fresh", "chilled", "soda", "cola", "tea", "berry", "fruit"
]

def generate_random_slug(db: SqlSession) -> str:
    """Generates a random unique 3-word slug."""
    for _ in range(100):
        slug_parts = random.sample(WORDS, 3)
        slug = "-".join(slug_parts)
        if not crud.get_session_by_slug(db, slug):
            return slug
    # Fallback with random number if collisions are high
    slug_parts = random.sample(WORDS, 2)
    return "-".join(slug_parts) + f"-{random.randint(100, 999)}"

SEED_PRODUCTS = [
    # Burgers
    {
        "code": "B-CLASSIC",
        "name": "Classic Beef Burger",
        "price": 8.50,
        "description": "Juicy beef patty, lettuce, tomato, cheese, special sauce."
    },
    {
        "code": "B-SPICY",
        "name": "Spicy Chicken Burger",
        "price": 9.00,
        "description": "Crispy spicy chicken breast, lettuce, spicy mayo, toasted bun."
    },
    {
        "code": "B-VEGGIE",
        "name": "Veggie Burger",
        "price": 7.50,
        "description": "Plant-based patty, fresh lettuce, tomato, avocado spread."
    },
    # Sides
    {
        "code": "S-FRIES",
        "name": "French Fries",
        "price": 3.50,
        "description": "Golden, crispy salted thin-cut potatoes."
    },
    {
        "code": "S-ONION",
        "name": "Onion Rings",
        "price": 4.00,
        "description": "Crispy beer-battered onion rings with dipping sauce."
    },
    {
        "code": "S-MOZZA",
        "name": "Mozzarella Sticks",
        "price": 5.00,
        "description": "Melty mozzarella cheese sticks breaded and fried, served with marinara."
    },
    # Drinks
    {
        "code": "D-COKE",
        "name": "Coca-Cola",
        "price": 2.00,
        "description": "Ice cold refreshing classic cola."
    },
    {
        "code": "D-LEMON",
        "name": "Iced Lemon Tea",
        "price": 2.50,
        "description": "House-brewed sweet black tea with fresh lemon slices."
    },
    {
        "code": "D-WATER",
        "name": "Mineral Water",
        "price": 1.50,
        "description": "Bottled pure mineral drinking water."
    },
    # Desserts
    {
        "code": "DE-SUNDAE",
        "name": "Chocolate Sundae",
        "price": 3.00,
        "description": "Creamy vanilla soft serve topped with rich chocolate syrup."
    },
    {
        "code": "DE-APPLE",
        "name": "Apple Pie",
        "price": 2.50,
        "description": "Warm flaky pastry filled with spiced apple filling."
    }
]

def seed_db(db: SqlSession, embeddings_service=None):
    """Seeds the database with standard products if empty."""
    existing = crud.get_all_products(db)
    if existing:
        return  # already seeded

    print("Seeding products database...")
    for item in SEED_PRODUCTS:
        embedding = None
        if embeddings_service:
            try:
                text = f"{item['name']} {item['description']}"
                embedding = embeddings_service.compute_embedding(text)
            except Exception as e:
                print(f"Failed to generate embedding for {item['name']}: {e}")

        crud.create_product(
            db=db,
            code=item["code"],
            name=item["name"],
            description=item["description"],
            price=item["price"],
            available=True,
            embedding=embedding
        )
    print("Seeding finished successfully.")

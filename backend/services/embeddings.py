import numpy as np
from sentence_transformers import SentenceTransformer
from db.models import Product

class EmbeddingsService:
    def __init__(self, model_name: str = "all-MiniLM-L6-v2"):
        self.model_name = model_name
        self.model = None

    def load_model(self):
        """Lazy load model to save startup time / RAM until needed."""
        if self.model is None:
            self.model = SentenceTransformer(self.model_name)

    def compute_embedding(self, text: str) -> bytes:
        self.load_model()
        vec = self.model.encode(text, normalize_embeddings=True)
        return vec.astype(np.float32).tobytes()

    def search_products(self, query: str, products: list[Product], top_k: int = 5) -> list[dict]:
        """
        Rank products based on a hybrid similarity score (70% semantic vector, 30% keyword overlap).
        Filters out matches with score < 0.35.
        Returns a list of dicts with score, code, name, description, price.
        """
        if not products:
            return []

        self.load_model()
        q_vec = self.model.encode(query, normalize_embeddings=True).astype(np.float32)

        # Batch-extract and compute dot products in a single vectorized NumPy call
        valid_indices = []
        vectors = []
        for i, p in enumerate(products):
            if p.embedding:
                p_vec = np.frombuffer(p.embedding, dtype=np.float32)
                if p_vec.shape == q_vec.shape:
                    vectors.append(p_vec)
                    valid_indices.append(i)

        scores = [0.0] * len(products)
        if vectors:
            matrix = np.stack(vectors)
            dot_products = np.dot(matrix, q_vec)
            for idx, score in zip(valid_indices, dot_products):
                scores[idx] = float(score)

        # Compute keyword overlap and hybrid score
        scored = []
        q_words = set(w for w in query.lower().split() if len(w) >= 2)

        for i, p in enumerate(products):
            vec_score = scores[i]
            
            # If product doesn't have an embedding, fallback to basic text similarity
            if not p.embedding:
                vec_score = 0.5 if (query.lower() in p.name.lower() or (p.description and query.lower() in p.description.lower())) else 0.0

            # Compute keyword overlap score (Jaccard-like term matching name + description)
            keyword_score = 0.0
            if q_words:
                p_text = f"{p.name} {p.description or ''}".lower()
                p_words = set(w for w in p_text.split() if len(w) >= 2)
                if p_words:
                    keyword_score = len(q_words.intersection(p_words)) / len(q_words)

            # Combined hybrid score
            hybrid_score = 0.7 * vec_score + 0.3 * keyword_score

            # Keep only semantically relevant matches
            if hybrid_score >= 0.35:
                scored.append((hybrid_score, p))

        # Sort descending by hybrid score
        scored.sort(key=lambda x: x[0], reverse=True)

        results = []
        for score, p in scored[:top_k]:
            results.append({
                "code": p.code,
                "name": p.name,
                "description": p.description,
                "price": float(p.price),
                "score": score
            })
        return results

# Singleton instance
embeddings_service = EmbeddingsService()

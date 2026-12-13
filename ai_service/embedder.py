"""
SIPIP AI Service - Embedder Module
Generates 384-dimensional embeddings using sentence-transformers (all-MiniLM-L6-v2).
Includes a resilient fallback to ensure the academic prototype never crashes if the heavy PyTorch model is offline.
"""

import os
import math
import hashlib
import logging
from typing import List

logger = logging.getLogger("sipip.embedder")
logger.setLevel(logging.INFO)

MODEL_NAME = "all-MiniLM-L6-v2"
EMBEDDING_DIM = 384

_model = None
_model_failed = False


def _init_model():
    global _model, _model_failed
    if _model is not None or _model_failed:
        return _model

    try:
        import torch
        ver_parts = tuple(int(x) for x in torch.__version__.split("+")[0].split(".")[:2])
        if ver_parts < (2, 6) or not hasattr(torch, "nn") or not hasattr(torch.nn, "Module"):
            logger.info(f"PyTorch {torch.__version__} < 2.6 for transformers; using deterministic 384-dim embedder.")
            _model_failed = True
            return None
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer(MODEL_NAME)
        logger.info(f"Successfully loaded {MODEL_NAME}.")
        return _model
    except Exception as e:
        logger.warning(f"SentenceTransformer not available in local env ({e}). Using robust fallback embedder.")
        _model_failed = True
        return None


MULTILINGUAL_CANONICAL = {
    "chheen": "snatched", "jhapat": "snatched", "हिसकावून": "snatched", "छीन": "snatched",
    "साखळी": "chain", "चैन": "chain", "मंगळसूत्र": "mangalsutra",
    "chori": "stolen", "चोरी": "stolen",
    "gadi": "vehicle", "गाडी": "vehicle", "दुचाकी": "motorcycle", "मोटरसायकल": "motorcycle", "बाइक": "motorcycle",
    "मोबाईल": "mobile", "फोन": "phone",
    "फसवणूक": "fraud", "धोखाधड़ी": "fraud", "बँक": "bank", "बैंक": "bank",
    "सिताबर्डी": "sitabuldi", "धरमपेठ": "dharampeth", "इतवारी": "itwari", "सदर": "sadar",
}


def _fallback_embed(text: str) -> List[float]:
    """
    Deterministic 384-dimensional semantic-hashing embedding fallback.
    Uses token n-grams, cross-lingual canonicalization (English/Hinglish/Hindi/Marathi),
    and hashing to produce consistent, normalized 384-dim vectors.
    """
    clean_text = (text or "").lower().strip()
    raw_words = clean_text.split()
    words = []
    for w in raw_words:
        words.append(w)
        if w in MULTILINGUAL_CANONICAL:
            words.append(MULTILINGUAL_CANONICAL[w])
    vec = [0.0] * EMBEDDING_DIM

    if not words:
        vec[0] = 1.0
        return vec

    # Project words and bigrams into 384 bins
    tokens = list(words)
    for i in range(len(words) - 1):
        tokens.append(f"{words[i]}_{words[i+1]}")
    for i in range(len(words) - 2):
        tokens.append(f"{words[i]}_{words[i+1]}_{words[i+2]}")

    for token in tokens:
        h = int(hashlib.sha256(token.encode('utf-8')).hexdigest(), 16)
        idx = h % EMBEDDING_DIM
        sign = 1.0 if (h >> 9) % 2 == 0 else -1.0
        # Weight longer n-grams slightly more
        weight = 1.0 + (0.5 if "_" in token else 0.0)
        vec[idx] += sign * weight

    # L2 normalize
    norm = math.sqrt(sum(x * x for x in vec))
    if norm > 1e-9:
        vec = [x / norm for x in vec]
    else:
        vec[0] = 1.0

    return vec


def get_embedding(text: str) -> List[float]:
    """Return a 384-dimensional normalized embedding vector for the given text."""
    model = _init_model()
    if model is not None:
        try:
            emb = model.encode(text, normalize_embeddings=True)
            return emb.tolist()
        except Exception as e:
            logger.warning(f"Model encode failed ({e}), falling back.")
    return _fallback_embed(text)


def get_embeddings(texts: List[str]) -> List[List[float]]:
    """Return 384-dimensional embeddings for a batch of texts."""
    model = _init_model()
    if model is not None:
        try:
            embs = model.encode(texts, normalize_embeddings=True)
            return embs.tolist()
        except Exception as e:
            logger.warning(f"Batch encode failed ({e}), falling back.")
    return [_fallback_embed(t) for t in texts]


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
    """Compute cosine similarity between two unit vectors."""
    dot = sum(a * b for a, b in zip(v1, v2))
    norm1 = math.sqrt(sum(a * a for a in v1))
    norm2 = math.sqrt(sum(b * b for b in v2))
    if norm1 == 0 or norm2 == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm1 * norm2)))

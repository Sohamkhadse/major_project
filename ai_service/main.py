"""
SIPIP AI Service - FastAPI Application
Provides endpoints for:
1. Smart Complaint Draft Assistant (/extract-draft)
2. Vector Embeddings (/embed)
3. Similar Complaint Reason Explainer (/similarity-explanation)
4. Phase-I Evaluation Benchmark (/benchmark)
"""

import os
import re
import base64
import logging
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from embedder import get_embedding, get_embeddings, cosine_similarity
from extractor import extract_complaint_draft, summarize_complaint
from cctv_analyzer import analyze_cctv_frame
from chatbot import generate_chat_reply
from benchmark import run_full_benchmark

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("sipip.api")

app = FastAPI(
    title="SIPIP AI Service",
    description="Smart Integrated Police Intelligence Platform - Phase I AI Microservice",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Request & Response Models
class ExtractDraftRequest(BaseModel):
    raw_text: str = Field(..., description="Raw unstructured natural language complaint text from citizen")


class MissingFieldPrompt(BaseModel):
    field: str
    label: str
    prompt: str
    priority: str = "HIGH"


class StructuredDraft(BaseModel):
    incident_type: str
    incident_datetime: str
    location: str
    persons_involved: List[str]
    items_stolen_or_damaged: List[str]
    modus_operandi: str
    missing_fields: List[str]
    missing_field_prompts: Optional[List[MissingFieldPrompt]] = None
    detected_language: Optional[str] = None
    is_ai_draft: bool = True
    ai_model_used: str


class SummarizeRequest(BaseModel):
    raw_text: str
    structured: Optional[Dict[str, Any]] = None


class CctvAnalyzeBase64Request(BaseModel):
    image_base64: str
    filename: str = "frame.jpg"
    camera_id: str = "CAM-NGP-GEN-01"
    location: str = "Nagpur"
    hint_description: str = ""


class EmbedRequest(BaseModel):
    text: Optional[str] = None
    texts: Optional[List[str]] = None


class EmbedResponse(BaseModel):
    dimension: int = 384
    embedding: Optional[List[float]] = None
    embeddings: Optional[List[List[float]]] = None


class SimilarityExplainRequest(BaseModel):
    source_complaint: Dict[str, Any]
    target_complaint: Dict[str, Any]


class SimilarityExplainResponse(BaseModel):
    similarity_score: float
    reason: str
    shared_location: bool
    shared_modus_operandi: bool
    shared_object: bool
    time_proximity: str


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "SIPIP AI Service",
        "version": "1.0.0",
        "model": "all-MiniLM-L6-v2",
        "environment": "academic-demo"
    }


@app.post("/extract-draft", response_model=StructuredDraft)
def extract_draft(req: ExtractDraftRequest):
    if not req.raw_text or not req.raw_text.strip():
        raise HTTPException(status_code=400, detail="raw_text cannot be empty")
    
    result = extract_complaint_draft(req.raw_text.strip())
    return result


@app.post("/embed", response_model=EmbedResponse)
def embed_text(req: EmbedRequest):
    if req.text:
        vec = get_embedding(req.text)
        return EmbedResponse(dimension=len(vec), embedding=vec)
    elif req.texts:
        vecs = get_embeddings(req.texts)
        return EmbedResponse(dimension=len(vecs[0]) if vecs else 384, embeddings=vecs)
    else:
        raise HTTPException(status_code=400, detail="Must provide either 'text' or 'texts'")


@app.post("/similarity-explanation", response_model=SimilarityExplainResponse)
def explain_similarity(req: SimilarityExplainRequest):
    c1 = req.source_complaint
    c2 = req.target_complaint

    text1 = f"{c1.get('incident_type', '')} {c1.get('location', '')} {c1.get('raw_description', '')}"
    text2 = f"{c2.get('incident_type', '')} {c2.get('location', '')} {c2.get('raw_description', '')}"

    vec1 = get_embedding(text1)
    vec2 = get_embedding(text2)
    score = round(cosine_similarity(vec1, vec2), 3)

    # Analyze shared facets
    loc1 = (c1.get("location") or "").lower()
    loc2 = (c2.get("location") or "").lower()
    type1 = (c1.get("incident_type") or "").upper()
    type2 = (c2.get("incident_type") or "").upper()
    desc1 = (c1.get("raw_description") or "").lower()
    desc2 = (c2.get("raw_description") or "").lower()

    # Check shared location
    nagpur_areas = ["sitabuldi", "dharampeth", "sadar", "itwari", "lakadganj", "mahal", "wardha road", "besa", "manish nagar"]
    shared_loc = False
    matching_area = ""
    for area in nagpur_areas:
        if area in loc1 and area in loc2:
            shared_loc = True
            matching_area = area.title()
            break

    # Check shared MO / vehicle
    shared_mo = False
    mo_details = []
    if type1 == type2 and type1 != "OTHER":
        mo_details.append(f"Matching incident type ({type1})")

    if ("pulsar" in desc1 and "pulsar" in desc2) or ("activa" in desc1 and "activa" in desc2):
        shared_mo = True
        mo_details.append("Identical suspect getaway vehicle make")
    if "two" in desc1 and "two" in desc2 and ("bike" in desc1 or "motorcycle" in desc1):
        shared_mo = True
        mo_details.append("Duo suspects on motorcycle")
    if "apk" in desc1 and "apk" in desc2:
        shared_mo = True
        mo_details.append("Identical fraudulent APK distribution vector")

    # Check shared object
    shared_obj = False
    if ("chain" in desc1 or "mangalsutra" in desc1) and ("chain" in desc2 or "mangalsutra" in desc2):
        shared_obj = True
    elif ("phone" in desc1 or "mobile" in desc1) and ("phone" in desc2 or "mobile" in desc2):
        shared_obj = True
    elif ("bike" in desc1 or "motorcycle" in desc1) and ("bike" in desc2 or "motorcycle" in desc2):
        shared_obj = True

    # Construct plain-language reason
    reason_parts = []
    if shared_loc:
        reason_parts.append(f"Shared jurisdictional cluster in {matching_area}")
    if mo_details:
        reason_parts.append(" & ".join(mo_details))
    if shared_obj:
        reason_parts.append("Targeting similar personal property")

    if not reason_parts:
        if score > 0.65:
            reason = f"High semantic similarity ({int(score * 100)}%) across incident narrative and reported circumstances"
        else:
            reason = "Moderate contextual overlap in reported incident circumstances"
    else:
        reason = ", ".join(reason_parts) + f" (semantic alignment: {int(score * 100)}%)"

    return SimilarityExplainResponse(
        similarity_score=score,
        reason=reason,
        shared_location=shared_loc,
        shared_modus_operandi=shared_mo or (type1 == type2),
        shared_object=shared_obj,
        time_proximity="Within recent reporting period"
    )


@app.post("/summarize")
def summarize_text(req: SummarizeRequest):
    if not req.raw_text or not req.raw_text.strip():
        raise HTTPException(status_code=400, detail="raw_text cannot be empty")
    return summarize_complaint(req.raw_text.strip(), req.structured)


@app.post("/cctv/analyze")
async def analyze_cctv_upload(
    file: Optional[UploadFile] = File(default=None),
    camera_id: str = Form(default="CAM-NGP-GEN-01"),
    location: str = Form(default="Nagpur"),
    hint_description: str = Form(default=""),
):
    if file is None:
        raise HTTPException(status_code=400, detail="CCTV media file is required")
    content = await file.read()
    return analyze_cctv_frame(
        file_bytes=content,
        filename=file.filename or "frame.jpg",
        camera_id=camera_id,
        location=location,
        hint_description=hint_description,
    )


@app.post("/cctv/analyze-base64")
def analyze_cctv_base64(req: CctvAnalyzeBase64Request):
    try:
        raw_bytes = base64.b64decode(req.image_base64)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 payload")
    return analyze_cctv_frame(
        file_bytes=raw_bytes,
        filename=req.filename,
        camera_id=req.camera_id,
        location=req.location,
        hint_description=req.hint_description,
    )


class ChatRequest(BaseModel):
    message: str
    history: List[Dict[str, str]] = []
    role: str
    user_name: str
    intent: str
    grounded_context: Dict[str, Any] = {}
    blocked_notice: Optional[str] = None


@app.post("/chat")
def chat_endpoint(req: ChatRequest):
    if not req.message or not req.message.strip():
        raise HTTPException(status_code=400, detail="message cannot be empty")
    return generate_chat_reply(
        message=req.message.strip(),
        history=req.history,
        role=req.role,
        user_name=req.user_name,
        intent=req.intent,
        grounded_context=req.grounded_context,
        blocked_notice=req.blocked_notice,
    )


@app.get("/benchmark")
def get_benchmark():
    try:
        results = run_full_benchmark()
        return results
    except Exception as e:
        logger.error(f"Benchmark run failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)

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
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from embedder import get_embedding, get_embeddings, cosine_similarity
from extractor import extract_complaint_draft, summarize_complaint
from cctv_analyzer import analyze_cctv_frame, analyze_video_file_segments
from chatbot import generate_chat_reply
from benchmark import run_full_benchmark
import evidence_store as ev_store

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


# ---------------------------------------------------------------------------
# CCTV CAMERA & DIGITAL EVIDENCE MANAGEMENT MODULE (SQLite + hashlib SHA-256)
# ---------------------------------------------------------------------------
INTERNAL_AUTH_KEY = os.environ.get("SIPIP_INTERNAL_KEY", "sipip-internal-dev-2026")


def require_authorized_officer(request: Request) -> Dict[str, str]:
    key = request.headers.get("x-sipip-internal-key", "")
    role = request.headers.get("x-sipip-officer-role", "").upper()
    officer_id = request.headers.get("x-sipip-officer-id", "")
    officer_name = request.headers.get("x-sipip-officer-name", "")

    if key != INTERNAL_AUTH_KEY or not officer_id:
        raise HTTPException(status_code=401, detail="Officer authentication required")
    if role not in ("INVESTIGATOR", "ADMIN"):
        raise HTTPException(status_code=403, detail="Forbidden: Authorized police officer role required")
    return {"id": officer_id, "name": officer_name or "Officer", "role": role}


class CameraCreateRequest(BaseModel):
    camera_id: str
    camera_name: str
    location: str
    description: str = ""
    status: str = "Active"


class CameraUpdateRequest(BaseModel):
    camera_name: Optional[str] = None
    location: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None


class EvidenceUpdateRequest(BaseModel):
    description: Optional[str] = None
    tags: Optional[str] = None
    status: Optional[str] = None


class AttachCaseRequest(BaseModel):
    evidence_id: str
    case_number: str = ""
    notes: str = ""


class VerifyAiRequest(BaseModel):
    decision: str


@app.on_event("startup")
def _startup_init():
    ev_store.init_db()


@app.get("/api/v1/cctv/dashboard")
def api_cctv_dashboard(officer: Dict[str, str] = Depends(require_authorized_officer)):
    return ev_store.get_dashboard_stats()


@app.get("/api/v1/cctv/cameras")
def api_list_cameras(
    search: str = "",
    status: str = "ALL",
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    return {"cameras": ev_store.list_cameras(search=search, status=status)}


@app.post("/api/v1/cctv/cameras", status_code=201)
def api_create_camera(
    req: CameraCreateRequest,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        cam = ev_store.create_camera(
            camera_id=req.camera_id,
            camera_name=req.camera_name,
            location=req.location,
            description=req.description,
            status=req.status,
            officer=officer,
        )
        return {"camera": cam}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.patch("/api/v1/cctv/cameras/{camera_id}")
def api_update_camera(
    camera_id: str,
    req: CameraUpdateRequest,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        cam = ev_store.update_camera(camera_id, req.model_dump(exclude_none=True), officer)
        return {"camera": cam}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.delete("/api/v1/cctv/cameras/{camera_id}")
def api_delete_camera(
    camera_id: str,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        ev_store.delete_camera(camera_id, officer)
        return {"success": True, "camera_id": camera_id}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))


@app.get("/api/v1/cctv/recordings")
def api_search_recordings(
    q: str = "",
    camera_id: str = "",
    location: str = "",
    date_from: str = "",
    date_to: str = "",
    time_filter: str = "",
    case_id: str = "",
    evidence_id: str = "",
    tags: str = "",
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    recs = ev_store.search_recordings(
        q=q,
        camera_id=camera_id,
        location=location,
        date_from=date_from,
        date_to=date_to,
        time_filter=time_filter,
        case_id=case_id,
        evidence_id=evidence_id,
        tags=tags,
    )
    return {"recordings": recs}


@app.post("/api/v1/cctv/recordings", status_code=201)
async def api_upload_recording(
    file: UploadFile = File(...),
    camera_id: str = Form(...),
    recording_date: str = Form(...),
    recording_time: str = Form(...),
    camera_location: str = Form(""),
    description: str = Form(""),
    tags: str = Form(""),
    case_id: str = Form(""),
    case_number: str = Form(""),
    duration_seconds: Optional[float] = Form(None),
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        file_bytes = await file.read()
        rec = ev_store.upload_cctv_recording(
            file_name=file.filename or "recording.mp4",
            file_bytes=file_bytes,
            mime_type=file.content_type or "video/mp4",
            camera_id=camera_id,
            recording_date=recording_date,
            recording_time=recording_time,
            camera_location=camera_location,
            description=description,
            tags=tags,
            case_id=case_id or None,
            case_number=case_number or None,
            duration_seconds=duration_seconds,
            officer=officer,
        )
        return {"recording": rec}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/v1/cctv/recordings/{evidence_id}/analyze")
def api_analyze_recording(
    evidence_id: str,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        info = ev_store.get_evidence_file_info(evidence_id)
        analysis = analyze_video_file_segments(info["file_path"])
        updated = ev_store.save_recording_ai_analysis(evidence_id, analysis, officer)
        return {"recording": updated, "analysis": analysis}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.patch("/api/v1/cctv/recordings/{evidence_id}/verify-ai")
def api_verify_recording_ai(
    evidence_id: str,
    req: VerifyAiRequest,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        updated = ev_store.verify_recording_ai_results(evidence_id, req.decision, officer)
        return {"recording": updated}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/v1/evidence")
def api_list_evidence(
    q: str = "",
    status: str = "ALL",
    source_type: str = "ALL",
    case_id: str = "",
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    items = ev_store.list_digital_evidence(q=q, status=status, source_type=source_type, case_id=case_id)
    return {"evidence": items}


@app.post("/api/v1/evidence", status_code=201)
async def api_upload_digital_evidence(
    file: UploadFile = File(...),
    description: str = Form(""),
    tags: str = Form(""),
    case_id: str = Form(""),
    case_number: str = Form(""),
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        file_bytes = await file.read()
        item = ev_store.upload_digital_evidence(
            file_name=file.filename or "evidence.bin",
            file_bytes=file_bytes,
            mime_type=file.content_type or "application/octet-stream",
            description=description,
            tags=tags,
            case_id=case_id or None,
            case_number=case_number or None,
            officer=officer,
        )
        return {"evidence": item}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/v1/evidence/verification-history")
def api_verification_history(
    evidence_id: Optional[str] = None,
    limit: int = 100,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    return {"history": ev_store.list_verification_history(evidence_id=evidence_id, limit=limit)}


@app.get("/api/v1/evidence/audit-logs")
def api_evidence_audit_logs(
    limit: int = 100,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    return {"audit_logs": ev_store.list_evidence_audit_logs(limit=limit)}


@app.get("/api/v1/evidence/{evidence_id}")
def api_get_evidence_detail(
    evidence_id: str,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        return {"evidence": ev_store.get_evidence_detail(evidence_id)}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.patch("/api/v1/evidence/{evidence_id}")
def api_update_evidence(
    evidence_id: str,
    req: EvidenceUpdateRequest,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        updated = ev_store.update_evidence_metadata(evidence_id, req.model_dump(exclude_none=True), officer)
        return {"evidence": updated}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/v1/evidence/{evidence_id}/verify")
def api_verify_evidence_sha256(
    evidence_id: str,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        result = ev_store.verify_evidence_sha256(evidence_id, officer)
        return result
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/v1/cases/{case_id}/evidence")
def api_attach_evidence_to_case(
    case_id: str,
    req: AttachCaseRequest,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        ev = ev_store.attach_evidence_to_case(
            case_id=case_id,
            case_number=req.case_number or case_id,
            evidence_id=req.evidence_id,
            notes=req.notes,
            officer=officer,
        )
        return {"evidence": ev}
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.get("/api/v1/files/{evidence_id}")
def api_stream_evidence_file(
    evidence_id: str,
    request: Request,
    officer: Dict[str, str] = Depends(require_authorized_officer),
):
    try:
        info = ev_store.get_evidence_file_info(evidence_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e))

    file_path = info["file_path"]
    if not file_path or not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="Stored evidence file is missing on disk")

    file_size = os.path.getsize(file_path)
    mime_type = info.get("mime_type") or "application/octet-stream"
    range_header = request.headers.get("range")

    if range_header:
        m = re.match(r"bytes=(\d*)-(\d*)", range_header)
        start = int(m.group(1)) if m and m.group(1) else 0
        end = min(int(m.group(2)), file_size - 1) if m and m.group(2) else file_size - 1
        if start >= file_size or end < start:
            return Response(status_code=416, headers={"Content-Range": f"bytes */{file_size}"})
        chunk_len = end - start + 1

        def iter_range():
            with open(file_path, "rb") as f:
                f.seek(start)
                remaining = chunk_len
                while remaining > 0:
                    data = f.read(min(65536, remaining))
                    if not data:
                        break
                    remaining -= len(data)
                    yield data

        return StreamingResponse(
            iter_range(),
            status_code=206,
            media_type=mime_type,
            headers={
                "Content-Range": f"bytes {start}-{end}/{file_size}",
                "Accept-Ranges": "bytes",
                "Content-Length": str(chunk_len),
                "Content-Disposition": f'inline; filename="{info["file_name"]}"',
            },
        )

    def iter_full():
        with open(file_path, "rb") as f:
            while True:
                data = f.read(65536)
                if not data:
                    break
                yield data

    return StreamingResponse(
        iter_full(),
        status_code=200,
        media_type=mime_type,
        headers={
            "Accept-Ranges": "bytes",
            "Content-Length": str(file_size),
            "Content-Disposition": f'inline; filename="{info["file_name"]}"',
        },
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

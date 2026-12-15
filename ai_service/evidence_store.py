"""
SIPIP CCTV Camera & Digital Evidence Management Store (SQLite + Python hashlib)
Manages:
- cctv_cameras
- digital_evidence
- cctv_recordings
- evidence_hashes (SHA-256 via hashlib)
- case_evidence_links
- evidence_verification_history
- evidence_audit_logs
"""

import os
import re
import json
import uuid
import shutil
import hashlib
import sqlite3
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger("sipip.evidence_store")
logger.setLevel(logging.INFO)

BASE_DIR = os.path.dirname(__file__)
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.environ.get("SIPIP_SQLITE_PATH", os.path.join(DATA_DIR, "sipip_evidence.db"))
UPLOAD_ROOT = os.path.join(BASE_DIR, "uploads")
CCTV_UPLOAD_DIR = os.path.join(UPLOAD_ROOT, "cctv")
DIGITAL_UPLOAD_DIR = os.path.join(UPLOAD_ROOT, "evidence")

MAX_UPLOAD_BYTES = 200 * 1024 * 1024  # 200 MB

ALLOWED_VIDEO_EXTS = {".mp4", ".webm", ".mov", ".avi", ".mkv"}
ALLOWED_EVIDENCE_EXTS = ALLOWED_VIDEO_EXTS | {
    ".jpg", ".jpeg", ".png", ".webp", ".pdf", ".txt", ".csv", ".json", ".log"
}

CAMERA_STATUSES = {"Active", "Inactive"}
EVIDENCE_STATUSES = {"ACTIVE", "UNDER_REVIEW", "VERIFIED", "FLAGGED", "ARCHIVED"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_conn() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def calculate_sha256_file(file_path: str) -> Optional[str]:
    """Read an actual file in 64KB chunks and compute its SHA-256 hex digest using hashlib."""
    if not file_path or not os.path.isfile(file_path):
        return None
    sha256 = hashlib.sha256()
    with open(file_path, "rb") as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            sha256.update(chunk)
    return sha256.hexdigest()


def calculate_sha256_bytes(data: bytes) -> str:
    """Compute SHA-256 hex digest of raw bytes using hashlib."""
    return hashlib.sha256(data).hexdigest()


def sanitize_filename(name: str) -> str:
    base = os.path.basename(name or "evidence_file")
    return re.sub(r"[^a-zA-Z0-9._-]", "_", base)


def init_db() -> None:
    """Create SQLite tables if missing and seed non-destructively."""
    os.makedirs(DATA_DIR, exist_ok=True)
    os.makedirs(CCTV_UPLOAD_DIR, exist_ok=True)
    os.makedirs(DIGITAL_UPLOAD_DIR, exist_ok=True)

    conn = _get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS cctv_cameras (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                camera_id TEXT UNIQUE NOT NULL,
                camera_name TEXT NOT NULL,
                location TEXT NOT NULL,
                description TEXT DEFAULT '',
                status TEXT NOT NULL CHECK(status IN ('Active', 'Inactive')),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS digital_evidence (
                evidence_id TEXT PRIMARY KEY,
                source_type TEXT NOT NULL CHECK(source_type IN ('CCTV_RECORDING', 'DIGITAL_FILE')),
                file_name TEXT NOT NULL,
                stored_filename TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                mime_type TEXT NOT NULL,
                description TEXT DEFAULT '',
                tags TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                uploaded_by_id TEXT NOT NULL,
                uploaded_by_name TEXT NOT NULL,
                uploaded_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS cctv_recordings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evidence_id TEXT UNIQUE NOT NULL,
                camera_id TEXT NOT NULL,
                camera_name TEXT NOT NULL,
                camera_location TEXT NOT NULL,
                recording_date TEXT NOT NULL,
                recording_time TEXT NOT NULL,
                duration_seconds REAL,
                ai_analysis_status TEXT NOT NULL DEFAULT 'NOT_RUN',
                ai_analysis_json TEXT,
                ai_human_verified TEXT NOT NULL DEFAULT 'PENDING',
                ai_verified_by TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY(evidence_id) REFERENCES digital_evidence(evidence_id) ON DELETE CASCADE,
                FOREIGN KEY(camera_id) REFERENCES cctv_cameras(camera_id) ON UPDATE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evidence_hashes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evidence_id TEXT UNIQUE NOT NULL,
                sha256_hash TEXT NOT NULL,
                algorithm TEXT NOT NULL DEFAULT 'SHA-256',
                recorded_at TEXT NOT NULL,
                FOREIGN KEY(evidence_id) REFERENCES digital_evidence(evidence_id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS case_evidence_links (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                case_id TEXT NOT NULL,
                case_number TEXT NOT NULL,
                evidence_id TEXT NOT NULL,
                attached_by_id TEXT NOT NULL,
                attached_by_name TEXT NOT NULL,
                notes TEXT DEFAULT '',
                attached_at TEXT NOT NULL,
                UNIQUE(case_id, evidence_id),
                FOREIGN KEY(evidence_id) REFERENCES digital_evidence(evidence_id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evidence_verification_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                evidence_id TEXT NOT NULL,
                original_hash TEXT NOT NULL,
                calculated_hash TEXT,
                result TEXT NOT NULL CHECK(result IN ('Verified', 'Failed', 'File Not Found')),
                verified_by_id TEXT NOT NULL,
                verified_by_name TEXT NOT NULL,
                verified_at TEXT NOT NULL,
                notes TEXT DEFAULT '',
                FOREIGN KEY(evidence_id) REFERENCES digital_evidence(evidence_id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evidence_audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                officer_id TEXT NOT NULL,
                officer_name TEXT NOT NULL,
                officer_role TEXT NOT NULL,
                evidence_id TEXT,
                action TEXT NOT NULL,
                details TEXT DEFAULT '',
                timestamp TEXT NOT NULL
            );
            """
        )

        # Seed cameras if empty (never overwrite user data)
        cam_count = conn.execute("SELECT COUNT(*) FROM cctv_cameras").fetchone()[0]
        if cam_count == 0:
            now = _now_iso()
            seed_cameras = [
                ("CAM-NGP-SBD-01", "Sitabuldi Bata Chowk Pole-01", "Near Bata Showroom, Sitabuldi Main Road, Nagpur", "Municipal street pole camera facing northbound traffic towards Munje Square (archive upload only).", "Active"),
                ("CAM-NGP-VAR-04", "Variety Square Signal Mast-04", "Variety Square Junction, Sitabuldi, Nagpur", "High-angle junction camera monitoring signal crossing towards Maharajbagh Road.", "Active"),
                ("CAM-NGP-DHP-02", "Dharampeth Market West Gate-02", "Dharampeth Main Market Parking, Nagpur", "Market entry/exit lane camera covering two-wheeler parking bays.", "Active"),
                ("CAM-NGP-ITW-07", "Itwari Shahid Chowk IR Cam-07", "Shahid Chowk Wholesale Grain Market, Itwari, Nagpur", "Night-vision IR dome camera covering commercial shutter corridor.", "Active"),
                ("CAM-NGP-SDR-03", "Sadar Liberty Square Cam-03", "Liberty Square, Residency Road, Sadar, Nagpur", "Junction camera under scheduled maintenance (offline archive only).", "Inactive"),
            ]
            for cid, cname, loc, desc, st in seed_cameras:
                conn.execute(
                    """INSERT INTO cctv_cameras (camera_id, camera_name, location, description, status, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (cid, cname, loc, desc, st, now, now),
                )

        # Seed real digital evidence files from web/public/uploads/evidence if empty
        ev_count = conn.execute("SELECT COUNT(*) FROM digital_evidence").fetchone()[0]
        if ev_count == 0:
            repo_ev_dir = os.path.abspath(os.path.join(BASE_DIR, "..", "web", "public", "uploads", "evidence"))
            seed_files = [
                (
                    "EVD-2026-00001",
                    "sitabuldi_bata_cctv_frame_1942.jpg",
                    "image/jpeg",
                    "Still frame extracted from Sitabuldi Bata Chowk municipal DVR showing black two-wheeler at 19:42 hrs.",
                    "sitabuldi, pulsar, chain-snatching, reference-still",
                    "cas-001",
                    "CAS/2026/00001",
                ),
                (
                    "EVD-2026-00002",
                    "flat202_crowbar_toolmark_forensic.jpg",
                    "image/jpeg",
                    "Forensic photograph of latch compression toolmarks on teak main door at Shanti Heights.",
                    "dharampeth, burglary, toolmark, forensic",
                    "cas-002",
                    "CAS/2026/00002",
                ),
            ]
            now = _now_iso()
            for ev_id, fname, mime, desc, tags, case_id, case_num in seed_files:
                src = os.path.join(repo_ev_dir, fname)
                if os.path.isfile(src):
                    stored_name = f"seed_{fname}"
                    dst = os.path.join(DIGITAL_UPLOAD_DIR, stored_name)
                    shutil.copy2(src, dst)
                    fhash = calculate_sha256_file(dst) or ""
                    fsize = os.path.getsize(dst)
                    conn.execute(
                        """INSERT INTO digital_evidence
                           (evidence_id, source_type, file_name, stored_filename, file_path, file_size, mime_type, description, tags, status, uploaded_by_id, uploaded_by_name, uploaded_at)
                           VALUES (?, 'DIGITAL_FILE', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'usr-investigator-01', 'Sub-Inspector Rajesh V. Kadam', ?)""",
                        (ev_id, fname, stored_name, dst, fsize, mime, desc, tags, now),
                    )
                    conn.execute(
                        """INSERT INTO evidence_hashes (evidence_id, sha256_hash, algorithm, recorded_at)
                           VALUES (?, ?, 'SHA-256', ?)""",
                        (ev_id, fhash, now),
                    )
                    conn.execute(
                        """INSERT INTO case_evidence_links (case_id, case_number, evidence_id, attached_by_id, attached_by_name, notes, attached_at)
                           VALUES (?, ?, ?, 'usr-investigator-01', 'Sub-Inspector Rajesh V. Kadam', 'Initial seeded custody linkage', ?)""",
                        (case_id, case_num, ev_id, now),
                    )
                    conn.execute(
                        """INSERT INTO evidence_audit_logs (officer_id, officer_name, officer_role, evidence_id, action, details, timestamp)
                           VALUES ('usr-investigator-01', 'Sub-Inspector Rajesh V. Kadam', 'INVESTIGATOR', ?, 'EVIDENCE_UPLOADED', ?, ?)""",
                        (ev_id, json.dumps({"file_name": fname, "sha256_hash": fhash, "case_number": case_num}), now),
                    )

        conn.commit()
    finally:
        conn.close()


def _log_audit(
    conn: sqlite3.Connection,
    officer_id: str,
    officer_name: str,
    officer_role: str,
    evidence_id: Optional[str],
    action: str,
    details: Dict[str, Any],
) -> None:
    conn.execute(
        """INSERT INTO evidence_audit_logs (officer_id, officer_name, officer_role, evidence_id, action, details, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?)""",
        (officer_id, officer_name, officer_role, evidence_id, action, json.dumps(details), _now_iso()),
    )


def _generate_evidence_id(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT COUNT(*) FROM digital_evidence").fetchone()
    seq = (row[0] if row else 0) + 1
    while True:
        candidate = f"EVD-2026-{seq:05d}"
        exists = conn.execute("SELECT 1 FROM digital_evidence WHERE evidence_id = ?", (candidate,)).fetchone()
        if not exists:
            return candidate
        seq += 1


# ---------------------------------------------------------------------------
# DASHBOARD STATS
# ---------------------------------------------------------------------------
def get_dashboard_stats() -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        total_cameras = conn.execute("SELECT COUNT(*) FROM cctv_cameras").fetchone()[0]
        active_cameras = conn.execute("SELECT COUNT(*) FROM cctv_cameras WHERE status = 'Active'").fetchone()[0]
        inactive_cameras = conn.execute("SELECT COUNT(*) FROM cctv_cameras WHERE status = 'Inactive'").fetchone()[0]
        total_recordings = conn.execute("SELECT COUNT(*) FROM cctv_recordings").fetchone()[0]
        total_evidence = conn.execute("SELECT COUNT(*) FROM digital_evidence").fetchone()[0]
        return {
            "total_cameras": total_cameras,
            "active_cameras": active_cameras,
            "inactive_cameras": inactive_cameras,
            "total_recordings": total_recordings,
            "total_evidence_files": total_evidence,
        }
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# CCTV CAMERAS CRUD
# ---------------------------------------------------------------------------
def list_cameras(search: str = "", status: str = "ALL") -> List[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        sql = """
            SELECT c.*,
                   (SELECT COUNT(*) FROM cctv_recordings r WHERE r.camera_id = c.camera_id) AS recording_count
            FROM cctv_cameras c
            WHERE 1=1
        """
        params: List[Any] = []
        if status in CAMERA_STATUSES:
            sql += " AND c.status = ?"
            params.append(status)
        if search.strip():
            like = f"%{search.strip()}%"
            sql += " AND (c.camera_id LIKE ? OR c.camera_name LIKE ? OR c.location LIKE ?)"
            params.extend([like, like, like])
        sql += " ORDER BY c.created_at DESC"
        rows = conn.execute(sql, params).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def create_camera(
    camera_id: str,
    camera_name: str,
    location: str,
    description: str,
    status: str,
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    cid = camera_id.strip().upper()
    if not cid or not camera_name.strip() or not location.strip():
        raise ValueError("camera_id, camera_name, and location are required")
    if status not in CAMERA_STATUSES:
        raise ValueError("status must be 'Active' or 'Inactive'")

    conn = _get_conn()
    try:
        now = _now_iso()
        conn.execute(
            """INSERT INTO cctv_cameras (camera_id, camera_name, location, description, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (cid, camera_name.strip(), location.strip(), description.strip(), status, now, now),
        )
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            None,
            "CAMERA_REGISTERED",
            {"camera_id": cid, "camera_name": camera_name.strip(), "status": status},
        )
        conn.commit()
        row = conn.execute("SELECT *, 0 AS recording_count FROM cctv_cameras WHERE camera_id = ?", (cid,)).fetchone()
        return dict(row)
    except sqlite3.IntegrityError:
        raise ValueError(f"Camera ID '{cid}' already exists")
    finally:
        conn.close()


def update_camera(
    camera_id: str,
    updates: Dict[str, Any],
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        existing = conn.execute("SELECT * FROM cctv_cameras WHERE camera_id = ?", (camera_id,)).fetchone()
        if not existing:
            raise KeyError(f"Camera '{camera_id}' not found")

        new_name = (updates.get("camera_name") or existing["camera_name"]).strip()
        new_loc = (updates.get("location") or existing["location"]).strip()
        new_desc = updates["description"].strip() if updates.get("description") is not None else existing["description"]
        new_status = updates.get("status") or existing["status"]
        if new_status not in CAMERA_STATUSES:
            raise ValueError("status must be 'Active' or 'Inactive'")

        now = _now_iso()
        conn.execute(
            """UPDATE cctv_cameras
               SET camera_name = ?, location = ?, description = ?, status = ?, updated_at = ?
               WHERE camera_id = ?""",
            (new_name, new_loc, new_desc, new_status, now, camera_id),
        )
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            None,
            "CAMERA_UPDATED",
            {"camera_id": camera_id, "status": new_status, "location": new_loc},
        )
        conn.commit()
        row = conn.execute(
            """SELECT c.*, (SELECT COUNT(*) FROM cctv_recordings r WHERE r.camera_id = c.camera_id) AS recording_count
               FROM cctv_cameras c WHERE c.camera_id = ?""",
            (camera_id,),
        ).fetchone()
        return dict(row)
    finally:
        conn.close()


def delete_camera(camera_id: str, officer: Dict[str, str]) -> None:
    init_db()
    conn = _get_conn()
    try:
        existing = conn.execute("SELECT * FROM cctv_cameras WHERE camera_id = ?", (camera_id,)).fetchone()
        if not existing:
            raise KeyError(f"Camera '{camera_id}' not found")

        rec_count = conn.execute("SELECT COUNT(*) FROM cctv_recordings WHERE camera_id = ?", (camera_id,)).fetchone()[0]
        if rec_count > 0:
            raise ValueError(
                f"Cannot delete camera '{camera_id}': {rec_count} uploaded recording(s) are linked to this camera. Set status to Inactive instead."
            )

        conn.execute("DELETE FROM cctv_cameras WHERE camera_id = ?", (camera_id,))
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            None,
            "CAMERA_DELETED",
            {"camera_id": camera_id, "camera_name": existing["camera_name"]},
        )
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# CCTV RECORDINGS & DIGITAL EVIDENCE UPLOAD (WITH REAL hashlib SHA-256)
# ---------------------------------------------------------------------------
def _validate_upload(file_name: str, file_bytes: bytes, allowed_exts: set) -> Tuple[str, str]:
    if not file_name:
        raise ValueError("File name is missing")
    ext = os.path.splitext(file_name.lower())[1]
    if ext not in allowed_exts:
        raise ValueError(
            f"Unsupported file type '{ext}'. Allowed types: {', '.join(sorted(allowed_exts))}"
        )
    if not file_bytes or len(file_bytes) == 0:
        raise ValueError("Uploaded file is empty (0 bytes)")
    if len(file_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError(f"File exceeds maximum allowed size of {MAX_UPLOAD_BYTES // (1024*1024)} MB")
    return sanitize_filename(file_name), ext


def upload_cctv_recording(
    file_name: str,
    file_bytes: bytes,
    mime_type: str,
    camera_id: str,
    recording_date: str,
    recording_time: str,
    camera_location: str,
    description: str,
    tags: str,
    case_id: Optional[str],
    case_number: Optional[str],
    duration_seconds: Optional[float],
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    clean_name, _ = _validate_upload(file_name, file_bytes, ALLOWED_VIDEO_EXTS)
    if not recording_date.strip() or not recording_time.strip():
        raise ValueError("recording_date and recording_time are required")

    conn = _get_conn()
    try:
        cam = conn.execute("SELECT * FROM cctv_cameras WHERE camera_id = ?", (camera_id.strip().upper(),)).fetchone()
        if not cam:
            raise ValueError(f"Registered camera '{camera_id}' not found")

        evidence_id = _generate_evidence_id(conn)
        stored_name = f"{evidence_id}_{clean_name}"
        os.makedirs(CCTV_UPLOAD_DIR, exist_ok=True)
        disk_path = os.path.join(CCTV_UPLOAD_DIR, stored_name)

        with open(disk_path, "wb") as f:
            f.write(file_bytes)

        # Calculate SHA-256 directly from the saved file on disk using Python hashlib
        sha256_hash = calculate_sha256_file(disk_path)
        if not sha256_hash:
            raise RuntimeError("Failed to compute SHA-256 hash of stored video")

        now = _now_iso()
        loc = camera_location.strip() or cam["location"]

        conn.execute(
            """INSERT INTO digital_evidence
               (evidence_id, source_type, file_name, stored_filename, file_path, file_size, mime_type, description, tags, status, uploaded_by_id, uploaded_by_name, uploaded_at)
               VALUES (?, 'CCTV_RECORDING', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)""",
            (
                evidence_id,
                file_name,
                stored_name,
                disk_path,
                len(file_bytes),
                mime_type or "video/mp4",
                description.strip(),
                tags.strip(),
                officer["id"],
                officer["name"],
                now,
            ),
        )

        conn.execute(
            """INSERT INTO evidence_hashes (evidence_id, sha256_hash, algorithm, recorded_at)
               VALUES (?, ?, 'SHA-256', ?)""",
            (evidence_id, sha256_hash, now),
        )

        conn.execute(
            """INSERT INTO cctv_recordings
               (evidence_id, camera_id, camera_name, camera_location, recording_date, recording_time, duration_seconds, ai_analysis_status, ai_human_verified, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'NOT_RUN', 'PENDING', ?)""",
            (
                evidence_id,
                cam["camera_id"],
                cam["camera_name"],
                loc,
                recording_date.strip(),
                recording_time.strip(),
                duration_seconds,
                now,
            ),
        )

        if case_id and case_id.strip():
            conn.execute(
                """INSERT OR IGNORE INTO case_evidence_links
                   (case_id, case_number, evidence_id, attached_by_id, attached_by_name, notes, attached_at)
                   VALUES (?, ?, ?, ?, ?, 'Attached during CCTV recording upload', ?)""",
                (case_id.strip(), (case_number or case_id).strip(), evidence_id, officer["id"], officer["name"], now),
            )

        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "CCTV_RECORDING_UPLOADED",
            {
                "camera_id": cam["camera_id"],
                "recording_date": recording_date.strip(),
                "recording_time": recording_time.strip(),
                "file_name": file_name,
                "file_size": len(file_bytes),
                "sha256_hash": sha256_hash,
                "case_id": case_id,
            },
        )
        conn.commit()
        return get_recording_by_evidence_id(evidence_id)
    finally:
        conn.close()


def upload_digital_evidence(
    file_name: str,
    file_bytes: bytes,
    mime_type: str,
    description: str,
    tags: str,
    case_id: Optional[str],
    case_number: Optional[str],
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    clean_name, _ = _validate_upload(file_name, file_bytes, ALLOWED_EVIDENCE_EXTS)

    conn = _get_conn()
    try:
        evidence_id = _generate_evidence_id(conn)
        stored_name = f"{evidence_id}_{clean_name}"
        os.makedirs(DIGITAL_UPLOAD_DIR, exist_ok=True)
        disk_path = os.path.join(DIGITAL_UPLOAD_DIR, stored_name)

        with open(disk_path, "wb") as f:
            f.write(file_bytes)

        sha256_hash = calculate_sha256_file(disk_path)
        if not sha256_hash:
            raise RuntimeError("Failed to compute SHA-256 hash")

        now = _now_iso()
        conn.execute(
            """INSERT INTO digital_evidence
               (evidence_id, source_type, file_name, stored_filename, file_path, file_size, mime_type, description, tags, status, uploaded_by_id, uploaded_by_name, uploaded_at)
               VALUES (?, 'DIGITAL_FILE', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)""",
            (
                evidence_id,
                file_name,
                stored_name,
                disk_path,
                len(file_bytes),
                mime_type or "application/octet-stream",
                description.strip(),
                tags.strip(),
                officer["id"],
                officer["name"],
                now,
            ),
        )
        conn.execute(
            """INSERT INTO evidence_hashes (evidence_id, sha256_hash, algorithm, recorded_at)
               VALUES (?, ?, 'SHA-256', ?)""",
            (evidence_id, sha256_hash, now),
        )

        if case_id and case_id.strip():
            conn.execute(
                """INSERT OR IGNORE INTO case_evidence_links
                   (case_id, case_number, evidence_id, attached_by_id, attached_by_name, notes, attached_at)
                   VALUES (?, ?, ?, ?, ?, 'Attached during digital evidence upload', ?)""",
                (case_id.strip(), (case_number or case_id).strip(), evidence_id, officer["id"], officer["name"], now),
            )

        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "DIGITAL_EVIDENCE_UPLOADED",
            {
                "file_name": file_name,
                "file_size": len(file_bytes),
                "sha256_hash": sha256_hash,
                "case_id": case_id,
            },
        )
        conn.commit()
        return get_evidence_detail(evidence_id)
    finally:
        conn.close()


def _hydrate_evidence_row(conn: sqlite3.Connection, row: sqlite3.Row) -> Dict[str, Any]:
    item = dict(row)
    ev_id = item["evidence_id"]
    links = conn.execute(
        "SELECT case_id, case_number, attached_by_name, notes, attached_at FROM case_evidence_links WHERE evidence_id = ? ORDER BY attached_at DESC",
        (ev_id,),
    ).fetchall()
    item["linked_cases"] = [dict(l) for l in links]

    latest_ver = conn.execute(
        "SELECT original_hash, calculated_hash, result, verified_by_name, verified_at, notes FROM evidence_verification_history WHERE evidence_id = ? ORDER BY id DESC LIMIT 1",
        (ev_id,),
    ).fetchone()
    item["latest_verification"] = dict(latest_ver) if latest_ver else None
    item["stream_url"] = f"/api/evidence/digital/stream/{ev_id}"
    return item


def search_recordings(
    q: str = "",
    camera_id: str = "",
    location: str = "",
    date_from: str = "",
    date_to: str = "",
    time_filter: str = "",
    case_id: str = "",
    evidence_id: str = "",
    tags: str = "",
) -> List[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        sql = """
            SELECT r.*, e.file_name, e.stored_filename, e.file_path, e.file_size, e.mime_type,
                   e.description, e.tags, e.status AS evidence_status, e.uploaded_by_id, e.uploaded_by_name, e.uploaded_at,
                   e.source_type, h.sha256_hash
            FROM cctv_recordings r
            JOIN digital_evidence e ON e.evidence_id = r.evidence_id
            LEFT JOIN evidence_hashes h ON h.evidence_id = r.evidence_id
            WHERE 1=1
        """
        params: List[Any] = []

        if camera_id.strip() and camera_id.upper() != "ALL":
            sql += " AND UPPER(r.camera_id) LIKE ?"
            params.append(f"%{camera_id.strip().upper()}%")
        if location.strip() and location.upper() != "ALL":
            sql += " AND LOWER(r.camera_location) LIKE ?"
            params.append(f"%{location.strip().lower()}%")
        if date_from.strip():
            sql += " AND r.recording_date >= ?"
            params.append(date_from.strip())
        if date_to.strip():
            sql += " AND r.recording_date <= ?"
            params.append(date_to.strip())
        if time_filter.strip():
            sql += " AND r.recording_time LIKE ?"
            params.append(f"%{time_filter.strip()}%")
        if evidence_id.strip():
            sql += " AND UPPER(r.evidence_id) LIKE ?"
            params.append(f"%{evidence_id.strip().upper()}%")
        if tags.strip():
            sql += " AND LOWER(e.tags) LIKE ?"
            params.append(f"%{tags.strip().lower()}%")
        if case_id.strip():
            sql += """ AND EXISTS (
                SELECT 1 FROM case_evidence_links l
                WHERE l.evidence_id = r.evidence_id AND (LOWER(l.case_id) LIKE ? OR LOWER(l.case_number) LIKE ?)
            )"""
            c_like = f"%{case_id.strip().lower()}%"
            params.extend([c_like, c_like])
        if q.strip():
            like = f"%{q.strip().lower()}%"
            sql += """ AND (
                LOWER(r.evidence_id) LIKE ? OR LOWER(r.camera_id) LIKE ? OR LOWER(r.camera_name) LIKE ?
                OR LOWER(r.camera_location) LIKE ? OR LOWER(e.description) LIKE ? OR LOWER(e.tags) LIKE ?
                OR LOWER(e.file_name) LIKE ?
                OR EXISTS (
                    SELECT 1 FROM case_evidence_links l
                    WHERE l.evidence_id = r.evidence_id AND (LOWER(l.case_id) LIKE ? OR LOWER(l.case_number) LIKE ?)
                )
            )"""
            params.extend([like] * 9)

        sql += " ORDER BY r.recording_date DESC, r.recording_time DESC, r.created_at DESC"
        rows = conn.execute(sql, params).fetchall()
        results = []
        for row in rows:
            item = _hydrate_evidence_row(conn, row)
            if item.get("ai_analysis_json"):
                try:
                    item["ai_analysis"] = json.loads(item["ai_analysis_json"])
                except Exception:
                    item["ai_analysis"] = None
            else:
                item["ai_analysis"] = None
            results.append(item)
        return results
    finally:
        conn.close()


def get_recording_by_evidence_id(evidence_id: str) -> Dict[str, Any]:
    results = search_recordings(evidence_id=evidence_id)
    for r in results:
        if r["evidence_id"] == evidence_id:
            return r
    raise KeyError(f"Recording '{evidence_id}' not found")


def list_digital_evidence(
    q: str = "",
    status: str = "ALL",
    source_type: str = "ALL",
    case_id: str = "",
) -> List[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        sql = """
            SELECT e.*, h.sha256_hash,
                   r.camera_id, r.camera_name, r.camera_location, r.recording_date, r.recording_time, r.duration_seconds
            FROM digital_evidence e
            LEFT JOIN evidence_hashes h ON h.evidence_id = e.evidence_id
            LEFT JOIN cctv_recordings r ON r.evidence_id = e.evidence_id
            WHERE 1=1
        """
        params: List[Any] = []
        if status and status != "ALL":
            sql += " AND e.status = ?"
            params.append(status)
        if source_type and source_type != "ALL":
            sql += " AND e.source_type = ?"
            params.append(source_type)
        if case_id.strip():
            sql += """ AND EXISTS (
                SELECT 1 FROM case_evidence_links l
                WHERE l.evidence_id = e.evidence_id AND (LOWER(l.case_id) = ? OR LOWER(l.case_number) = ?)
            )"""
            params.extend([case_id.strip().lower(), case_id.strip().lower()])
        if q.strip():
            like = f"%{q.strip().lower()}%"
            sql += """ AND (
                LOWER(e.evidence_id) LIKE ? OR LOWER(e.file_name) LIKE ?
                OR LOWER(e.description) LIKE ? OR LOWER(e.tags) LIKE ?
                OR LOWER(COALESCE(r.camera_id, '')) LIKE ? OR LOWER(COALESCE(r.camera_location, '')) LIKE ?
            )"""
            params.extend([like] * 6)
        sql += " ORDER BY e.uploaded_at DESC"
        rows = conn.execute(sql, params).fetchall()
        return [_hydrate_evidence_row(conn, r) for r in rows]
    finally:
        conn.close()


def get_evidence_detail(evidence_id: str) -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        row = conn.execute(
            """SELECT e.*, h.sha256_hash,
                      r.camera_id, r.camera_name, r.camera_location, r.recording_date, r.recording_time, r.duration_seconds
               FROM digital_evidence e
               LEFT JOIN evidence_hashes h ON h.evidence_id = e.evidence_id
               LEFT JOIN cctv_recordings r ON r.evidence_id = e.evidence_id
               WHERE e.evidence_id = ?""",
            (evidence_id,),
        ).fetchone()
        if not row:
            raise KeyError(f"Evidence '{evidence_id}' not found")
        detail = _hydrate_evidence_row(conn, row)
        history = conn.execute(
            "SELECT * FROM evidence_verification_history WHERE evidence_id = ? ORDER BY id DESC",
            (evidence_id,),
        ).fetchall()
        detail["verification_history"] = [dict(h) for h in history]
        return detail
    finally:
        conn.close()


def update_evidence_metadata(
    evidence_id: str,
    updates: Dict[str, Any],
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM digital_evidence WHERE evidence_id = ?", (evidence_id,)).fetchone()
        if not row:
            raise KeyError(f"Evidence '{evidence_id}' not found")

        new_desc = updates["description"].strip() if updates.get("description") is not None else row["description"]
        new_tags = updates["tags"].strip() if updates.get("tags") is not None else row["tags"]
        new_status = updates.get("status") or row["status"]
        if new_status not in EVIDENCE_STATUSES:
            raise ValueError(f"Invalid status '{new_status}'")

        conn.execute(
            "UPDATE digital_evidence SET description = ?, tags = ?, status = ? WHERE evidence_id = ?",
            (new_desc, new_tags, new_status, evidence_id),
        )
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "EVIDENCE_UPDATED",
            {"status": new_status, "tags": new_tags},
        )
        conn.commit()
        return get_evidence_detail(evidence_id)
    finally:
        conn.close()


def attach_evidence_to_case(
    case_id: str,
    case_number: str,
    evidence_id: str,
    notes: str,
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        ev = conn.execute("SELECT * FROM digital_evidence WHERE evidence_id = ?", (evidence_id,)).fetchone()
        if not ev:
            raise KeyError(f"Evidence '{evidence_id}' not found")

        now = _now_iso()
        conn.execute(
            """INSERT INTO case_evidence_links (case_id, case_number, evidence_id, attached_by_id, attached_by_name, notes, attached_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(case_id, evidence_id) DO UPDATE SET notes = excluded.notes, attached_at = excluded.attached_at""",
            (case_id, case_number, evidence_id, officer["id"], officer["name"], notes.strip(), now),
        )
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "CASE_EVIDENCE_ATTACHED",
            {"case_id": case_id, "case_number": case_number, "notes": notes.strip()},
        )
        conn.commit()
        return get_evidence_detail(evidence_id)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# REAL SHA-256 INTEGRITY VERIFICATION (hashlib)
# ---------------------------------------------------------------------------
def verify_evidence_sha256(evidence_id: str, officer: Dict[str, str]) -> Dict[str, Any]:
    """
    Read the actual file on disk, recalculate SHA-256 via Python hashlib,
    compare with originally stored hash in evidence_hashes, and record history.
    Returns exact status: 'Verified', 'Failed', or 'File Not Found'.
    """
    init_db()
    conn = _get_conn()
    try:
        ev = conn.execute("SELECT * FROM digital_evidence WHERE evidence_id = ?", (evidence_id,)).fetchone()
        if not ev:
            raise KeyError(f"Evidence '{evidence_id}' not found")

        hash_row = conn.execute("SELECT * FROM evidence_hashes WHERE evidence_id = ?", (evidence_id,)).fetchone()
        original_hash = hash_row["sha256_hash"] if hash_row else ""

        file_path = ev["file_path"]
        calculated_hash = calculate_sha256_file(file_path)
        now = _now_iso()

        if calculated_hash is None:
            result = "File Not Found"
            notes = "Original evidence file is unavailable at stored custody path."
        elif not original_hash:
            result = "Failed"
            notes = "Stored baseline SHA-256 hash missing in database."
        elif calculated_hash == original_hash:
            result = "Verified"
            notes = "Current SHA-256 matches stored hash. Confirms file has not changed relative to stored hash (does not prove original source authenticity)."
        else:
            result = "Failed"
            notes = "SHA-256 mismatch! Current file contents differ from originally stored hash."

        conn.execute(
            """INSERT INTO evidence_verification_history
               (evidence_id, original_hash, calculated_hash, result, verified_by_id, verified_by_name, verified_at, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (evidence_id, original_hash, calculated_hash, result, officer["id"], officer["name"], now, notes),
        )

        # Update status on digital_evidence conservatively
        if result == "Verified":
            conn.execute("UPDATE digital_evidence SET status = 'VERIFIED' WHERE evidence_id = ?", (evidence_id,))
        else:
            conn.execute("UPDATE digital_evidence SET status = 'FLAGGED' WHERE evidence_id = ?", (evidence_id,))

        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "EVIDENCE_SHA256_VERIFIED",
            {
                "result": result,
                "original_hash": original_hash,
                "calculated_hash": calculated_hash or "FILE_NOT_FOUND",
            },
        )
        conn.commit()
        return {
            "evidence_id": evidence_id,
            "file_name": ev["file_name"],
            "original_hash": original_hash,
            "calculated_hash": calculated_hash,
            "verification_datetime": now,
            "result": result,
            "verified_by": officer["name"],
            "notes": notes,
        }
    finally:
        conn.close()


def list_verification_history(evidence_id: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        if evidence_id:
            rows = conn.execute(
                """SELECT vh.*, e.file_name
                   FROM evidence_verification_history vh
                   JOIN digital_evidence e ON e.evidence_id = vh.evidence_id
                   WHERE vh.evidence_id = ?
                   ORDER BY vh.id DESC LIMIT ?""",
                (evidence_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT vh.*, e.file_name
                   FROM evidence_verification_history vh
                   JOIN digital_evidence e ON e.evidence_id = vh.evidence_id
                   ORDER BY vh.id DESC LIMIT ?""",
                (limit,),
            ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_evidence_file_info(evidence_id: str) -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        row = conn.execute("SELECT * FROM digital_evidence WHERE evidence_id = ?", (evidence_id,)).fetchone()
        if not row:
            raise KeyError(f"Evidence '{evidence_id}' not found")
        return dict(row)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# AI VIDEO ANALYSIS STORAGE & MANDATORY HUMAN VERIFICATION
# ---------------------------------------------------------------------------
def save_recording_ai_analysis(
    evidence_id: str,
    analysis_payload: Dict[str, Any],
    officer: Dict[str, str],
) -> Dict[str, Any]:
    init_db()
    conn = _get_conn()
    try:
        rec = conn.execute("SELECT * FROM cctv_recordings WHERE evidence_id = ?", (evidence_id,)).fetchone()
        if not rec:
            raise KeyError(f"CCTV recording '{evidence_id}' not found")

        conn.execute(
            """UPDATE cctv_recordings
               SET ai_analysis_status = 'EXECUTED', ai_analysis_json = ?, ai_human_verified = 'PENDING'
               WHERE evidence_id = ?""",
            (json.dumps(analysis_payload), evidence_id),
        )
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "CCTV_AI_ANALYSIS_EXECUTED",
            {"engine": analysis_payload.get("engine"), "detections_count": len(analysis_payload.get("segments", []))},
        )
        conn.commit()
        return get_recording_by_evidence_id(evidence_id)
    finally:
        conn.close()


def verify_recording_ai_results(
    evidence_id: str,
    decision: str,
    officer: Dict[str, str],
) -> Dict[str, Any]:
    if decision not in ("VERIFIED", "REJECTED"):
        raise ValueError("decision must be 'VERIFIED' or 'REJECTED'")
    init_db()
    conn = _get_conn()
    try:
        rec = conn.execute("SELECT * FROM cctv_recordings WHERE evidence_id = ?", (evidence_id,)).fetchone()
        if not rec:
            raise KeyError(f"CCTV recording '{evidence_id}' not found")

        conn.execute(
            """UPDATE cctv_recordings
               SET ai_human_verified = ?, ai_verified_by = ?
               WHERE evidence_id = ?""",
            (decision, officer["name"], evidence_id),
        )
        _log_audit(
            conn,
            officer["id"],
            officer["name"],
            officer["role"],
            evidence_id,
            "CCTV_AI_HUMAN_VERIFIED",
            {"decision": decision},
        )
        conn.commit()
        return get_recording_by_evidence_id(evidence_id)
    finally:
        conn.close()


def list_evidence_audit_logs(limit: int = 100) -> List[Dict[str, Any]]:
    init_db()
    conn = _get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM evidence_audit_logs ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


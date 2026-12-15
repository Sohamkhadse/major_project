"""
Unit tests for SIPIP AI service (Extractor & Embedder)
"""

import sys
import os

# Add ai_service to path
sys.path.insert(0, os.path.dirname(__file__))

from extractor import extract_complaint_draft, summarize_complaint
from embedder import get_embedding, cosine_similarity
from cctv_analyzer import analyze_cctv_frame
from chatbot import generate_chat_reply
from benchmark import run_full_benchmark


def test_chain_snatching_extraction():
    complaint = (
        "Yesterday around 7:45 PM near Sitabuldi market Bata showroom, I was walking with my mother. "
        "Two boys on a black pulsar without number plate came from behind and snatched my mother's 15 gram gold chain. "
        "They wore helmets and drove away towards Variety Square."
    )
    draft = extract_complaint_draft(complaint)
    assert draft["is_ai_draft"] is True
    assert draft["incident_type"] == "CHAIN_SNATCHING"
    assert "Sitabuldi" in draft["location"]
    assert any("chain" in item.lower() for item in draft["items_stolen_or_damaged"])
    assert len(draft["missing_fields"]) > 0
    print("[PASS] test_chain_snatching_extraction passed")


def test_hinglish_typo_extraction():
    complaint = (
        "mera activa bike sadar market parking me khada kiya tha shaam 6 baje. "
        "8 baje wapas aaya to dekha gadi chori ho gaya. Lock toda hua tha. Reg no MH 31 AB 4421."
    )
    draft = extract_complaint_draft(complaint)
    assert draft["incident_type"] == "VEHICLE_THEFT"
    assert "Sadar" in draft["location"]
    assert any("MH" in item.upper() or "Activa" in item for item in draft["items_stolen_or_damaged"])
    print("[PASS] test_hinglish_typo_extraction passed")


def test_cyber_fraud_extraction():
    complaint = (
        "Received a message on WhatsApp stating electricity power will be disconnected tonight. "
        "Called the number, they told me to download an APK file called Mahavitaran_Update.apk. "
        "After clicking, ₹45,000 debited from SBI account immediately."
    )
    draft = extract_complaint_draft(complaint)
    assert draft["incident_type"] == "CYBER_FRAUD"
    assert len(draft["missing_fields"]) > 0
    print("[PASS] test_cyber_fraud_extraction passed")


def test_embeddings_and_similarity():
    text1 = "Two men on black pulsar motorcycle snatched gold chain in Sitabuldi"
    text2 = "Gale se gold chain chheen li pulsar motorcycle pe Sitabuldi me"
    text3 = "House burglary locked flat almirah broken in Dharampeth cash missing"

    v1 = get_embedding(text1)
    v2 = get_embedding(text2)
    v3 = get_embedding(text3)

    assert len(v1) == 384
    assert len(v2) == 384
    assert len(v3) == 384

    sim_related = cosine_similarity(v1, v2)
    sim_unrelated = cosine_similarity(v1, v3)

    print(f"Similarity (related chain snatching in Sitabuldi): {sim_related:.3f}")
    print(f"Similarity (unrelated burglary): {sim_unrelated:.3f}")
    assert sim_related > sim_unrelated
    print("[PASS] test_embeddings_and_similarity passed")


def test_multilingual_marathi_and_exact_weight():
    complaint = "काल सायंकाळी 7:30 वाजता सिताबर्डी मेन रोड जवळ दुचाकीवरून आलेल्या दोन तरुणांनी गळ्यातून 15 ग्राम सोन्याची साखळी हिसकावून नेली."
    draft = extract_complaint_draft(complaint)
    assert draft["incident_type"] == "CHAIN_SNATCHING"
    assert "Sitabuldi" in draft["location"]
    assert "Marathi" in draft["detected_language"]
    assert any("15" in item for item in draft["items_stolen_or_damaged"])
    assert len(draft["missing_field_prompts"]) > 0
    print("[PASS] test_multilingual_marathi_and_exact_weight passed")


def test_complaint_summarizer():
    complaint = "Yesterday around 7:45 PM near Sitabuldi Bata showroom, two boys on a black Bajaj Pulsar snatched my 15g gold chain."
    summary = summarize_complaint(complaint)
    assert summary["isAiGenerated"] is True
    assert "CHAIN SNATCHING" in summary["headline"].upper()
    assert len(summary["recommendedSteps"]) >= 2
    print("[PASS] test_complaint_summarizer passed")


def test_cctv_frame_analysis_and_benchmark():
    sample_frame = os.path.join(
        os.path.dirname(__file__), "..", "web", "public", "uploads", "cctv", "cam_sitabuldi_bata_1942.jpg"
    )
    with open(sample_frame, "rb") as f:
        frame_bytes = f.read()
    res = analyze_cctv_frame(frame_bytes, "cam_sitabuldi_bata_1942.jpg", "CAM-NGP-SBD-01", "Sitabuldi")
    assert len(res["detected_objects"]) >= 1
    assert res["lighting_condition"] in ["DAYLIGHT", "LOW_LIGHT", "NIGHT_IR"]
    assert 0.0 < res["quality_score"] <= 1.0

    bench = run_full_benchmark()
    assert "extraction_evaluation" in bench
    assert "cctv_retrieval_evaluation" in bench
    assert bench["extraction_evaluation"]["missing_field_recall"] > 0

    blocked = generate_chat_reply("Show cases", [], "CITIZEN", "Sunita", "CASE_DETAIL", {}, "Blocked for CITIZEN")
    assert blocked["rbac_blocked"] is True
    allowed = generate_chat_reply(
        "Highest crime area?",
        [],
        "INVESTIGATOR",
        "SI Kadam",
        "CRIME_HEATMAP",
        {"heatmap": {"totalComplaints": 60, "topStation": {"station": "Sitabuldi (demo)", "count": 14, "sharePct": 23.3, "dominantCrime": "CHAIN_SNATCHING"}}},
    )
    assert allowed["rbac_blocked"] is False
    assert "Sitabuldi" in allowed["reply"]
    print("[PASS] test_cctv_frame_analysis_and_benchmark passed")


def test_cctv_and_digital_evidence_sqlite_hashlib():
    import hashlib
    import tempfile
    from fastapi.testclient import TestClient
    import evidence_store
    import main as app_main

    orig_db = evidence_store.DB_PATH
    orig_cctv = evidence_store.CCTV_UPLOAD_DIR
    orig_dig = evidence_store.DIGITAL_UPLOAD_DIR

    with tempfile.TemporaryDirectory() as tmpdir:
        evidence_store.DB_PATH = os.path.join(tmpdir, "test_evidence.db")
        evidence_store.CCTV_UPLOAD_DIR = os.path.join(tmpdir, "uploads", "cctv")
        evidence_store.DIGITAL_UPLOAD_DIR = os.path.join(tmpdir, "uploads", "evidence")
        evidence_store.init_db()

        headers = {
            "x-sipip-internal-key": app_main.INTERNAL_AUTH_KEY,
            "x-sipip-officer-id": "usr-investigator-01",
            "x-sipip-officer-name": "SI Rajesh V. Kadam",
            "x-sipip-officer-role": "INVESTIGATOR",
        }

        try:
            client = TestClient(app_main.app)

            # 1. Unauthorized / Citizen denied
            assert client.get("/api/v1/cctv/dashboard").status_code == 401
            citizen_headers = {**headers, "x-sipip-officer-role": "CITIZEN"}
            assert client.get("/api/v1/cctv/dashboard", headers=citizen_headers).status_code == 403

            # 2. Dashboard stats & camera CRUD
            dash = client.get("/api/v1/cctv/dashboard", headers=headers)
            assert dash.status_code == 200
            assert dash.json()["total_cameras"] >= 5

            cam_create = client.post(
                "/api/v1/cctv/cameras",
                headers=headers,
                json={
                    "camera_id": "CAM-TEST-99",
                    "camera_name": "Test Junction North",
                    "location": "Wardha Square Gate 2",
                    "description": "Test PTZ unit",
                    "status": "Active",
                },
            )
            assert cam_create.status_code == 201
            cam_empty = client.post(
                "/api/v1/cctv/cameras",
                headers=headers,
                json={
                    "camera_id": "CAM-TEST-EMPTY",
                    "camera_name": "Disposable Camera",
                    "location": "Sector 9",
                    "status": "Inactive",
                },
            )
            assert cam_empty.status_code == 201

            cam_patch = client.patch(
                "/api/v1/cctv/cameras/CAM-TEST-99",
                headers=headers,
                json={"status": "Inactive", "description": "Updated maintenance note"},
            )
            assert cam_patch.status_code == 200
            assert cam_patch.json()["camera"]["status"] == "Inactive"

            assert client.delete("/api/v1/cctv/cameras/CAM-TEST-EMPTY", headers=headers).status_code == 200

            # 3. Upload CCTV recording + real hashlib SHA-256
            fake_mp4 = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"CCTV-PAYLOAD-FRAME-DATA" * 12
            expected_sha256 = hashlib.sha256(fake_mp4).hexdigest()

            up_res = client.post(
                "/api/v1/cctv/recordings",
                headers=headers,
                files={"file": ("junction_clip.mp4", fake_mp4, "video/mp4")},
                data={
                    "camera_id": "CAM-TEST-99",
                    "recording_date": "2026-12-10",
                    "recording_time": "21:45",
                    "camera_location": "Wardha Square Gate 2",
                    "description": "Vehicle passing gate 2 at night",
                    "tags": "night, gate2, sedan",
                    "case_id": "case-01",
                    "case_number": "CAS/2026/001",
                },
            )
            assert up_res.status_code == 201
            rec = up_res.json()["recording"]
            ev_id = rec["evidence_id"]
            assert rec["sha256_hash"] == expected_sha256

            # Camera with recording cannot be deleted
            assert client.delete("/api/v1/cctv/cameras/CAM-TEST-99", headers=headers).status_code == 409

            # 4. Search recordings by metadata & date range
            srch = client.get(
                "/api/v1/cctv/recordings",
                headers=headers,
                params={
                    "camera_id": "CAM-TEST-99",
                    "date_from": "2026-12-09",
                    "date_to": "2026-12-11",
                    "tags": "sedan",
                },
            )
            assert srch.status_code == 200
            assert any(r["evidence_id"] == ev_id for r in srch.json()["recordings"])

            # 5. Range-capable playback stream
            full_stream = client.get(f"/api/v1/files/{ev_id}", headers=headers)
            assert full_stream.status_code == 200
            assert full_stream.content == fake_mp4

            partial = client.get(
                f"/api/v1/files/{ev_id}",
                headers={**headers, "Range": "bytes=0-15"},
            )
            assert partial.status_code == 206
            assert partial.content == fake_mp4[:16]

            # 6. AI analysis honest fallback on non-decodable synthetic bytes + human review
            ai_res = client.post(f"/api/v1/cctv/recordings/{ev_id}/analyze", headers=headers)
            assert ai_res.status_code == 200
            assert ai_res.json()["analysis"]["model_status"] in ("UNSUPPORTED_CODEC", "NO_DETECTIONS", "EXECUTED_DEMO")
            ver_ai = client.patch(
                f"/api/v1/cctv/recordings/{ev_id}/verify-ai",
                headers=headers,
                json={"decision": "VERIFIED"},
            )
            assert ver_ai.status_code == 200
            assert ver_ai.json()["recording"]["ai_human_verified"] == "VERIFIED"

            # 7. Real SHA-256 verification: Verified -> Failed (disk tamper) -> File Not Found
            ver_ok = client.post(f"/api/v1/evidence/{ev_id}/verify", headers=headers)
            assert ver_ok.status_code == 200
            assert ver_ok.json()["result"] == "Verified"
            assert ver_ok.json()["calculated_hash"] == expected_sha256

            # Tamper stored file directly on disk
            stored_files = os.listdir(evidence_store.CCTV_UPLOAD_DIR)
            assert len(stored_files) >= 1
            disk_file = os.path.join(evidence_store.CCTV_UPLOAD_DIR, stored_files[0])
            with open(disk_file, "ab") as f:
                f.write(b"TAMPER")

            ver_fail = client.post(f"/api/v1/evidence/{ev_id}/verify", headers=headers)
            assert ver_fail.status_code == 200
            assert ver_fail.json()["result"] == "Failed"
            assert ver_fail.json()["original_hash"] == expected_sha256
            assert ver_fail.json()["calculated_hash"] != expected_sha256

            # Delete file -> File Not Found
            os.remove(disk_file)
            ver_missing = client.post(f"/api/v1/evidence/{ev_id}/verify", headers=headers)
            assert ver_missing.status_code == 200
            assert ver_missing.json()["result"] == "File Not Found"
            assert ver_missing.json()["calculated_hash"] is None

            # 8. Audit & Verification History persisted
            hist = client.get(
                "/api/v1/evidence/verification-history",
                headers=headers,
                params={"evidence_id": ev_id},
            )
            assert hist.status_code == 200
            results = [h["result"] for h in hist.json()["history"]]
            assert "Verified" in results and "Failed" in results and "File Not Found" in results

            aud = client.get("/api/v1/evidence/audit-logs", headers=headers)
            assert aud.status_code == 200
            assert len(aud.json()["audit_logs"]) >= 4

            print("[PASS] test_cctv_and_digital_evidence_sqlite_hashlib passed")
        finally:
            evidence_store.DB_PATH = orig_db
            evidence_store.CCTV_UPLOAD_DIR = orig_cctv
            evidence_store.DIGITAL_UPLOAD_DIR = orig_dig


if __name__ == "__main__":
    test_chain_snatching_extraction()
    test_hinglish_typo_extraction()
    test_cyber_fraud_extraction()
    test_embeddings_and_similarity()
    test_multilingual_marathi_and_exact_weight()
    test_complaint_summarizer()
    test_cctv_frame_analysis_and_benchmark()
    test_cctv_and_digital_evidence_sqlite_hashlib()
    print("ALL AI TESTS PASSED!")

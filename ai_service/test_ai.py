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


if __name__ == "__main__":
    test_chain_snatching_extraction()
    test_hinglish_typo_extraction()
    test_cyber_fraud_extraction()
    test_embeddings_and_similarity()
    test_multilingual_marathi_and_exact_weight()
    test_complaint_summarizer()
    test_cctv_frame_analysis_and_benchmark()
    print("ALL AI TESTS PASSED!")

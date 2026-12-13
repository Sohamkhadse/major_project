"""
SIPIP AI Service - Smart Complaint Draft Extractor & Summarizer
Extracts structured incident attributes from raw natural-language citizen reports.
Supports English, Hinglish, Hindi (Devanagari), and Marathi (Devanagari).
Supports Google Gemini via LLM_API_KEY with a comprehensive rule-based/regex fallback
to ensure academic demonstrations never fail if API keys or network are unavailable.
"""

import os
import re
import json
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone

logger = logging.getLogger("sipip.extractor")
logger.setLevel(logging.INFO)

# Nagpur localities and landmarks (English + Hindi/Marathi transliterations)
NAGPUR_LOCALITIES = [
    "Sitabuldi", "Dharampeth", "Sadar", "Gandhibagh", "Itwari", "Mahal",
    "Lakadganj", "Wardha Road", "Mankapur", "Sakkardara", "Pratap Nagar",
    "Trimurti Nagar", "Jaripatka", "Panchpaoli", "Dhantoli", "Civil Lines",
    "Reshimbagh", "Ganeshpeth", "Nandanvan", "Besa", "Manish Nagar",
    "Khamla", "Ramdaspeth", "Bajaj Nagar", "Medical Square", "Cotton Market",
    "Futala", "Ambazari", "Koradi Road", "Hingna Road", "Kamptee Road",
    "Variety Square", "Munje Square", "Jhansi Rani Square", "Shahid Chowk",
]

DEVANAGARI_LOCALITY_MAP = {
    "सिताबर्डी": "Sitabuldi",
    "सीताबर्डी": "Sitabuldi",
    "धरमपेठ": "Dharampeth",
    "सदर": "Sadar",
    "इतवारी": "Itwari",
    "महल": "Mahal",
    "लकडगंज": "Lakadganj",
    "वर्धा रोड": "Wardha Road",
    "प्रताप नगर": "Pratap Nagar",
    "मनीष नगर": "Manish Nagar",
    "बेसा": "Besa",
    "फुटाळा": "Futala",
    "अंबाझरी": "Ambazari",
}

INCIDENT_KEYWORDS = {
    "CHAIN_SNATCHING": [
        "chain", "mangalsutra", "gold chain", "gale se", "snatched", "chheen",
        "bike pe aaye", "motorcycle snatch", "pillion", "jhapat", "two boys on bike",
        "साखळी", "मंगळसूत्र", "मंगलसूत्र", "चैन", "गळ्यातून", "गले से", "हिसकावून", "छीन",
    ],
    "VEHICLE_THEFT": [
        "bike", "motorcycle", "scooter", "activa", "pulsar", "splendor", "bullet",
        "car", "vehicle", "parking", "chori", "stolen vehicle", "gadi", "two-wheeler", "handle lock",
        "दुचाकी", "मोटरसायकल", "गाडी", "चोरी", "पार्किंग", "स्कूटर", "बाइक",
    ],
    "MOBILE_THEFT": [
        "mobile", "phone", "iphone", "samsung", "oneplus", "redmi", "pocket",
        "bus", "crowd", "pocketmaar", "purse", "wallet", "handset", "imei",
        "मोबाईल", "मोबाइल", "फोन", "खिशातून", "जेब", "पर्स",
    ],
    "HOUSE_BREAK_IN": [
        "house", "flat", "burglary", "tala", "lock broken", "almirah", "tijori",
        "jewelry", "break-in", "shutter cut", "grill", "stolen from house", "residence", "kundi",
        "घरफोडी", "कुलूप", "ताला", "घर", "तिजोरी", "कपाट", "शटर",
    ],
    "CYBER_FRAUD": [
        "otp", "link", "bank", "electricity", "bijli", "apk", "telegram",
        "kyc", "credit card", "debit card", "upi", "qr code", "fraud", "scam",
        "debited", "account", "phishing", "whatsapp message", "whatsapp", "call", "download",
        "cyber", "transaction", "amount cut", "transfer",
        "ओटीपी", "फसवणूक", "धोखाधड़ी", "बँक", "बैंक", "सायबर", "लिंक", "खात्यातून",
    ],
    "ASSAULT": [
        "marpeet", "assault", "fight", "beaten", "threat", "dhamki", "weapon",
        "knife", "lathi", "attack", "injured", "beating",
        "मारहाण", "मारपीट", "धमकी", "हल्ला", "चाकू", "जखमी",
    ],
}

HINGLISH_MARKERS = [
    "ke paas", "ke bahar", "chori", "chheen", "gaya", "gaye", "shaam", "baje",
    "mera", "meri", "ladke", "peeche", "gale se", "bhag", "toda", "wapas", "aaya", "kal", "aaj",
]

MARATHI_MARKERS = ["साखळी", "मंगळसूत्र", "दुचाकी", "गाडी", "हिसकावून", "वाजता", "सायंकाळी", "येथे", "झाली", "फसवणूक"]
HINDI_MARKERS = ["छीन", "बाइक", "बजे", "शाम", "रात", "चोरी", "धोखाधड़ी", "हुई", "गया"]


def detect_language(raw_text: str) -> str:
    """Detect whether complaint narrative is English, Hinglish, Hindi, Marathi, or Mixed."""
    has_devanagari = bool(re.search(r"[\u0900-\u097F]", raw_text))
    text_lower = raw_text.lower()
    has_hinglish = any(marker in text_lower for marker in HINGLISH_MARKERS)

    if has_devanagari:
        is_marathi = any(m in raw_text for m in MARATHI_MARKERS)
        is_hindi = any(m in raw_text for m in HINDI_MARKERS)
        has_latin = bool(re.search(r"[a-zA-Z]{3,}", raw_text))
        if is_marathi and not is_hindi:
            return "Marathi (Code-Mixed)" if has_latin else "Marathi (Devanagari)"
        if is_hindi and not is_marathi:
            return "Hindi (Code-Mixed)" if has_latin else "Hindi (Devanagari)"
        return "Hindi/Marathi (Devanagari)"
    if has_hinglish:
        return "Hinglish (Code-Mixed)"
    return "English"


def _extract_with_gemini(raw_text: str, api_key: str) -> Optional[Dict[str, Any]]:
    """Call Google Gemini API to extract structured fields."""
    try:
        from google import genai
        client = genai.Client(api_key=api_key)

        prompt = f"""You are a specialized Police Complaint Assistant for SIPIP (Smart Integrated Police Intelligence Platform).
Analyze the following citizen complaint (which may be in English, Hinglish, Hindi, or Marathi) and extract structured details into valid JSON:
Complaint text:
\"\"\"{raw_text}\"\"\"

Required JSON Schema:
{{
  "incident_type": "CHAIN_SNATCHING | VEHICLE_THEFT | MOBILE_THEFT | HOUSE_BREAK_IN | CYBER_FRAUD | ASSAULT | OTHER",
  "incident_datetime": "Exact date/time mentioned in text (do not round or alter numbers)",
  "location": "Specific location and landmark in Nagpur if mentioned",
  "persons_involved": ["Specific suspect descriptions mentioned in text"],
  "items_stolen_or_damaged": ["Exact items, weights/values, make, model, registration number"],
  "modus_operandi": "One-sentence summary of criminal method used",
  "missing_fields": ["List critical missing details that police need"],
  "detected_language": "English | Hinglish | Hindi | Marathi | Mixed"
}}
Return ONLY the raw JSON object, without markdown code fences or conversational text."""

        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )

        text = response.text.strip()
        if text.startswith("```"):
            text = re.sub(r"^```[a-z]*\n?", "", text)
            text = re.sub(r"\n?```$", "", text)
        data = json.loads(text.strip())
        data["is_ai_draft"] = True
        data["ai_model_used"] = "Google Gemini 2.5 Flash"
        if "detected_language" not in data:
            data["detected_language"] = detect_language(raw_text)
        return data
    except Exception as e:
        logger.warning(f"Gemini API extraction failed ({e}), switching to rule-based fallback.")
        return None


def _extract_with_rules(raw_text: str) -> Dict[str, Any]:
    """
    Multilingual heuristic & regex extractor tailored for Nagpur police complaints.
    Handles English, Hinglish, Hindi/Marathi Devanagari, exact weights/times, suspect descriptors,
    and generates field-specific missing-information prompts.
    """
    text_lower = raw_text.lower()
    detected_lang = detect_language(raw_text)

    # 1. Determine Incident Type
    detected_type = "OTHER"
    max_matches = 0
    for inc_type, kws in INCIDENT_KEYWORDS.items():
        count = sum(1 for kw in kws if (kw in text_lower or kw in raw_text))
        if count > max_matches:
            max_matches = count
            detected_type = inc_type

    # 2. Extract Location (English + Devanagari)
    detected_location = "Nagpur area (Specific landmark unverified)"
    found_loc = False
    for loc in NAGPUR_LOCALITIES:
        if re.search(rf"\b{re.escape(loc.lower())}\b", text_lower):
            match = re.search(
                rf"((?:near|at|in|opp|opposite|behind|beside)\s+[\w\s]{{1,35}}?{re.escape(loc)}[\w\s,]{{0,30}})",
                raw_text,
                re.IGNORECASE,
            )
            if match:
                detected_location = match.group(1).strip().rstrip(",")
            else:
                detected_location = f"{loc}, Nagpur"
            found_loc = True
            break

    if not found_loc:
        for dev_loc, eng_loc in DEVANAGARI_LOCALITY_MAP.items():
            if dev_loc in raw_text:
                detected_location = f"{eng_loc}, Nagpur"
                found_loc = True
                break

    # 3. Extract Date / Time (preserving exact reported time without rounding)
    time_match = re.search(
        r"(\b\d{1,2}[:.]\d{2}\s*(?:am|pm|hrs|baje|वाजता)?|\b\d{1,2}\s*(?:am|pm|baje|वाजता)\b|evening|morning|afternoon|night|shaam|dopahar|raat|सायंकाळी|रात्री|दुपारी|सकाळी)",
        raw_text,
        re.IGNORECASE,
    )
    date_match = re.search(
        r"(\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*\d{0,4}|\byesterday\b|\btoday\b|\blast night\b|\bkal\b|\baaj\b|काल|आज|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4})",
        raw_text,
        re.IGNORECASE,
    )

    dt_parts = []
    if date_match:
        dt_parts.append(date_match.group(0).strip())
    if time_match:
        dt_parts.append(time_match.group(0).strip())

    if dt_parts:
        detected_datetime = " ".join(dt_parts)
    else:
        detected_datetime = "Approximate time not specified"

    # 4. Extract Items Stolen / Damaged (exact weight/value, no fabricated range!)
    items: List[str] = []
    if any(k in text_lower or k in raw_text for k in ["chain", "mangalsutra", "साखळी", "मंगळसूत्र", "चैन"]):
        val_match = re.search(
            r"(\d+(?:\.\d+)?\s*(?:-|\s*)?(?:gram|grams|gm|g|tola|carat|ग्राम|तोला)\b)",
            raw_text,
            re.IGNORECASE,
        )
        item_str = "Gold chain / Mangalsutra"
        if val_match:
            item_str += f" ({val_match.group(1).strip()})"
        items.append(item_str)

    if any(k in text_lower or k in raw_text for k in ["pulsar", "pulsur", "activa", "splendor", "bullet", "bike", "motorcycle", "scooter", "दुचाकी", "मोटरसायकल"]):
        bike_match = re.search(
            r"(?:black|red|white|blue|grey|dark)?\s*(?:bajaj\s*)?(?:pulsar|pulsur|activa|splendor\s*\+?|bullet|honda\s*\w+|hero\s*\w+)(?:\s*\d{2,3})?",
            raw_text,
            re.IGNORECASE,
        )
        num_plate = re.search(r"(mh[- ]?\d{2}[- ]?[a-z]{1,2}[- ]?\d{1,4})", raw_text, re.IGNORECASE)
        bike_desc = bike_match.group(0).strip().title() if bike_match else "Two-wheeler motorcycle"
        if num_plate:
            bike_desc += f" [Reg: {num_plate.group(0).upper()}]"
        if detected_type == "VEHICLE_THEFT" or num_plate or "activa" in text_lower or "splendor" in text_lower:
            items.append(bike_desc)

    if any(k in text_lower or k in raw_text for k in ["phone", "mobile", "iphone", "samsung", "oneplus", "redmi", "realme", "मोबाईल", "फोन"]):
        phone_match = re.search(
            r"(iphone\s*\d*\s*(?:pro|max)?|samsung\s*[\w\d]+|oneplus\s*[\w\d]+|redmi\s*[\w\d]+|realme\s*[\w\d]+|mobile\s*phone)",
            raw_text,
            re.IGNORECASE,
        )
        phone_name = phone_match.group(0).strip().title() if phone_match else "Mobile smartphone"
        items.append(phone_name)

    if any(k in text_lower or k in raw_text for k in ["cash", "rupees", "rs", "inr", "lakh", "thousand", "debited", "रुपये"]):
        cash_match = re.search(
            r"(?:rs\.?|inr|₹)\s*([\d,]+)|([\d,]+)\s*(?:rupees|rs|lakh|thousand|रुपये)",
            raw_text,
            re.IGNORECASE,
        )
        if cash_match:
            amt = cash_match.group(1) or cash_match.group(2)
            items.append(f"Currency / Bank debit (₹{amt})")

    if not items:
        items.append("Personal belongings as detailed in complaint text")

    # 5. Extract Specific Persons / Suspect Descriptors & Modus Operandi
    persons: List[str] = []
    descriptor_clues: List[str] = []
    if any(k in text_lower for k in ["two boys", "two men", "two young", "two individuals", "do ladke", "दो लड़के", "दोन तरुण"]):
        descriptor_clues.append("two male suspects")
    if "pillion" in text_lower:
        descriptor_clues.append("pillion rider")
    if "helmet" in text_lower:
        descriptor_clues.append("wearing helmet")
    if "scarf" in text_lower or "mask" in text_lower:
        descriptor_clues.append("face covered with scarf/mask")
    if "jacket" in text_lower:
        j_match = re.search(r"(black|dark|red|blue|brown)\s+jacket", text_lower)
        descriptor_clues.append(j_match.group(0) if j_match else "jacket worn")
    if "red cap" in text_lower:
        descriptor_clues.append("red cap")
    if any(k in text_lower for k in ["pulsar", "pulsur"]):
        descriptor_clues.append("on black Bajaj Pulsar" if "black" in text_lower else "on Bajaj Pulsar")

    if descriptor_clues:
        persons.append("Suspects described: " + ", ".join(descriptor_clues))
    elif detected_type == "VEHICLE_THEFT":
        persons.append("Unidentified vehicle thief")
    elif detected_type == "MOBILE_THEFT":
        persons.append("Unidentified pickpocket / transit thief")
    elif detected_type == "HOUSE_BREAK_IN":
        persons.append("Unidentified burglars")
    elif detected_type == "CYBER_FRAUD":
        persons.append("Unidentified cyber fraudster / caller")
    else:
        persons.append("Unidentified person(s)")

    if detected_type == "CHAIN_SNATCHING":
        mo = "Two-wheeler riders approached victim and snatched gold chain/mangalsutra before fleeing"
    elif detected_type == "VEHICLE_THEFT":
        mo = "Theft of parked two-wheeler using master key or handle-lock tampering"
    elif detected_type == "MOBILE_THEFT":
        mo = "Pickpocketing or distraction theft in crowded public transit or market"
    elif detected_type == "HOUSE_BREAK_IN":
        mo = "Forced entry through broken padlock, shutter, or latch during absence of occupants"
    elif detected_type == "CYBER_FRAUD":
        mo = "Social engineering via fraudulent link, APK file installation, or fake customer-care call"
    elif detected_type == "ASSAULT":
        mo = "Physical assault or criminal intimidation as described in complainant statement"
    else:
        mo = "Incident reported as described in citizen narrative"

    # 6. Identify Missing Fields + Field-Specific Prompts
    missing: List[str] = []
    missing_prompts: List[Dict[str, str]] = []

    if "not specified" in detected_datetime.lower() or not any(ch.isdigit() for ch in detected_datetime):
        msg = "Exact time window of the incident (e.g. 19:15 - 19:30 hrs)"
        missing.append(msg)
        missing_prompts.append({
            "field": "incident_datetime",
            "label": "Date / Time Occurrence",
            "prompt": "Specify exact clock time or narrow 15-minute window to correlate nearby CCTV feeds.",
            "priority": "HIGH",
        })

    if not found_loc:
        msg = "Specific landmark or street name in Nagpur"
        missing.append(msg)
        missing_prompts.append({
            "field": "location",
            "label": "Specific Incident Location & Landmark",
            "prompt": "Provide nearest shop, chowk, metro pillar, or street landmark for jurisdictional mapping.",
            "priority": "HIGH",
        })

    if not re.search(r"mh[- ]?\d{2}", text_lower) and detected_type in ["VEHICLE_THEFT", "CHAIN_SNATCHING"]:
        msg = "Vehicle registration plate number or partial letters"
        missing.append(msg)
        missing_prompts.append({
            "field": "items_stolen_or_damaged",
            "label": "Vehicle Registration Number",
            "prompt": "Add full or partial registration plate (e.g. MH-31-XX-1234) or mention 'without number plate' if absent.",
            "priority": "HIGH",
        })

    if detected_type == "MOBILE_THEFT" and "imei" not in text_lower:
        msg = "Handset IMEI number (15 digits) or purchase invoice"
        missing.append(msg)
        missing_prompts.append({
            "field": "items_stolen_or_damaged",
            "label": "IMEI & Device Identifiers",
            "prompt": "Provide 15-digit IMEI number (found on phone box or *#06#) for CEIR telecom blocking.",
            "priority": "HIGH",
        })

    if detected_type in ["CHAIN_SNATCHING", "ASSAULT"] and len(descriptor_clues) < 2:
        msg = "Physical description of suspects (approx age, clothing, helmet/scarf)"
        missing.append(msg)
        missing_prompts.append({
            "field": "persons_involved",
            "label": "Suspect Descriptors",
            "prompt": "Include clothing color, helmet/mask details, build, or direction of escape.",
            "priority": "MEDIUM",
        })

    if detected_type == "CYBER_FRAUD" and not re.search(r"\b\d{10}\b", text_lower) and "utr" not in text_lower:
        msg = "Fraudulent phone number, transaction UTR, or bank account details"
        missing.append(msg)
        missing_prompts.append({
            "field": "modus_operandi",
            "label": "Transaction UTR & Fraudulent Number",
            "prompt": "Enter caller phone number, UPI ID, or 12-digit UTR reference for 1930 cyber freeze.",
            "priority": "HIGH",
        })

    if detected_type == "HOUSE_BREAK_IN" and "cctv" not in text_lower:
        msg = "Availability of building or street CCTV footage"
        missing.append(msg)
        missing_prompts.append({
            "field": "modus_operandi",
            "label": "CCTV Availability",
            "prompt": "Note whether society entrance or neighboring shop cameras cover the entry point.",
            "priority": "MEDIUM",
        })

    if not missing:
        msg = "Identification of any eye-witnesses at the scene"
        missing.append(msg)
        missing_prompts.append({
            "field": "persons_involved",
            "label": "Witness Details",
            "prompt": "Optionally add names or contact details of bystanders who witnessed the incident.",
            "priority": "MEDIUM",
        })

    return {
        "incident_type": detected_type,
        "incident_datetime": detected_datetime,
        "location": detected_location,
        "persons_involved": persons,
        "items_stolen_or_damaged": items,
        "modus_operandi": mo,
        "missing_fields": missing,
        "missing_field_prompts": missing_prompts,
        "detected_language": detected_lang,
        "is_ai_draft": True,
        "ai_model_used": "SIPIP Multilingual Heuristic Rule-Engine (v2)",
    }


def extract_complaint_draft(raw_text: str) -> Dict[str, Any]:
    """
    Main entry point for smart complaint draft extraction.
    Attempts Gemini LLM if LLM_API_KEY is present; automatically falls back to heuristic engine.
    """
    api_key = os.environ.get("LLM_API_KEY", "").strip()
    if api_key:
        draft = _extract_with_gemini(raw_text, api_key)
        if draft:
            return draft

    return _extract_with_rules(raw_text)


def summarize_complaint(raw_text: str, structured: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Generate an investigator-ready structured briefing summary of a complaint.
    Uses Gemini if configured; otherwise constructs a transparent extractive briefing.
    """
    now = datetime.now(timezone.utc).isoformat()
    api_key = os.environ.get("LLM_API_KEY", "").strip()
    if api_key:
        try:
            from google import genai
            client = genai.Client(api_key=api_key)
            prompt = f"""Summarize the following police complaint into an objective investigator briefing JSON (do not speculate beyond the text):
Complaint: \"\"\"{raw_text}\"\"\"
Structured Context: {json.dumps(structured or {})}

Return JSON with keys:
- headline (string, max 18 words)
- keyFacts (array of 3-4 concise factual bullet strings)
- timeline (string)
- suspectProfile (string)
- propertyAndLoss (string)
- recommendedSteps (array of 3 actionable police steps)
Return ONLY raw JSON."""
            resp = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
            txt = re.sub(r"^```[a-z]*\n?|\n?```$", "", resp.text.strip())
            parsed = json.loads(txt)
            parsed["isAiGenerated"] = True
            parsed["modelUsed"] = "Google Gemini 2.5 Flash"
            parsed["generatedAt"] = now
            return parsed
        except Exception as e:
            logger.warning(f"Gemini summarization fallback triggered: {e}")

    draft = _extract_with_rules(raw_text)
    inc_type = (structured or {}).get("incident_type") or draft["incident_type"]
    location = (structured or {}).get("location") or draft["location"]
    dt = (structured or {}).get("incident_datetime") or draft["incident_datetime"]
    items = (structured or {}).get("items_stolen_or_damaged") or draft["items_stolen_or_damaged"]
    persons = (structured or {}).get("persons_involved") or draft["persons_involved"]
    mo = (structured or {}).get("modus_operandi") or draft["modus_operandi"]

    steps_map = {
        "CHAIN_SNATCHING": [
            "Query CCTV index for black/dark two-wheelers in adjacent junctions within ±30 mins.",
            "Check similar chain-snatching clusters in the same station circle.",
            "Record supplementary complainant statement on escape route and suspect clothing.",
        ],
        "VEHICLE_THEFT": [
            "Circulate vehicle registration/chassis alert to traffic ANPR checkpoints.",
            "Inspect market/parking entry-exit CCTV frames around reported window.",
            "Cross-check recent two-wheeler master-key lifting series.",
        ],
        "MOBILE_THEFT": [
            "Obtain 15-digit IMEI invoice and initiate CEIR blocking/tracing request.",
            "Check transit corridor pickpocketing series complaints.",
        ],
        "HOUSE_BREAK_IN": [
            "Dispatch forensic unit for toolmark/fingerprint preservation before repair.",
            "Canvas neighboring residential/commercial CCTV cameras for suspicious vans/persons.",
        ],
        "CYBER_FRAUD": [
            "Verify transaction UTR and file 1930 NCRP freeze request immediately.",
            "Preserve APK package/caller metadata as SHA-256 hashed digital evidence.",
        ],
    }

    return {
        "headline": f"{inc_type.replace('_', ' ').title()} reported at {location} ({dt})",
        "keyFacts": [
            f"Classification: {inc_type} ({draft['detected_language']} narrative)",
            f"Location & Jurisdiction: {location}",
            f"Modus Operandi: {mo}",
            f"Missing Details Flagged: {len(draft['missing_fields'])} item(s)",
        ],
        "timeline": f"Reported occurrence: {dt}",
        "suspectProfile": "; ".join(persons),
        "propertyAndLoss": "; ".join(items),
        "recommendedSteps": steps_map.get(
            inc_type,
            [
                "Verify complainant particulars and confirm missing fields.",
                "Cross-reference similar complaints and nearby CCTV camera feeds.",
                "Deposit collected digital records with SHA-256 integrity hashing.",
            ],
        ),
        "isAiGenerated": True,
        "modelUsed": "SIPIP Extractive Summarizer (Offline)",
        "generatedAt": now,
    }

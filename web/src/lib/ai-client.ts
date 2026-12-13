/**
 * SIPIP AI Service Client
 * Interacts with Python FastAPI microservice (or uses robust local fallback if service is offline)
 */

import {
  StructuredDraft,
  IncidentType,
  MissingFieldPrompt,
  ComplaintAiSummary,
  CctvDetectedObject,
} from "./types";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

const NAGPUR_AREAS = [
  "Sitabuldi", "Dharampeth", "Sadar", "Gandhibagh", "Itwari", "Mahal",
  "Lakadganj", "Wardha Road", "Mankapur", "Sakkardara", "Pratap Nagar",
  "Trimurti Nagar", "Jaripatka", "Panchpaoli", "Dhantoli", "Civil Lines",
  "Besa", "Manish Nagar", "Khamla", "Ramdaspeth", "Cotton Market",
  "Futala", "Ambazari", "Variety Square", "Munje Square", "Shahid Chowk"
];

const DEVANAGARI_AREAS: Record<string, string> = {
  "सिताबर्डी": "Sitabuldi",
  "सीताबर्डी": "Sitabuldi",
  "धरमपेठ": "Dharampeth",
  "सदर": "Sadar",
  "इतवारी": "Itwari",
  "महल": "Mahal",
  "लकडगंज": "Lakadganj",
  "वर्धा रोड": "Wardha Road",
  "अंबाझरी": "Ambazari",
};

function detectLanguageLocal(rawText: string): string {
  const hasDevanagari = /[\u0900-\u097F]/.test(rawText);
  const lower = rawText.toLowerCase();
  const hinglishMarkers = [
    "ke paas", "ke bahar", "chori", "chheen", "gaya", "gaye", "shaam", "baje",
    "mera", "meri", "ladke", "gale se", "bhag", "toda", "kal", "aaj"
  ];
  const marathiMarkers = ["साखळी", "मंगळसूत्र", "दुचाकी", "गाडी", "हिसकावून", "वाजता", "सायंकाळी", "फसवणूक"];
  const hindiMarkers = ["छीन", "बाइक", "बजे", "शाम", "रात", "चोरी", "धोखाधड़ी"];

  if (hasDevanagari) {
    const isMr = marathiMarkers.some((m) => rawText.includes(m));
    const isHi = hindiMarkers.some((m) => rawText.includes(m));
    const hasLatin = /[a-zA-Z]{3,}/.test(rawText);
    if (isMr && !isHi) return hasLatin ? "Marathi (Code-Mixed)" : "Marathi (Devanagari)";
    if (isHi && !isMr) return hasLatin ? "Hindi (Code-Mixed)" : "Hindi (Devanagari)";
    return "Hindi/Marathi (Devanagari)";
  }
  if (hinglishMarkers.some((m) => lower.includes(m))) {
    return "Hinglish (Code-Mixed)";
  }
  return "English";
}

function localRuleEngineExtract(rawText: string): StructuredDraft {
  const text = (rawText || "").toLowerCase();
  const detectedLanguage = detectLanguageLocal(rawText);

  // Detect incident type (English + Hinglish + Hindi/Marathi Devanagari)
  let type: IncidentType = "OTHER";
  if (
    text.includes("chain") || text.includes("mangalsutra") || text.includes("gale se") ||
    text.includes("chheen") || text.includes("jhapat") ||
    rawText.includes("साखळी") || rawText.includes("मंगळसूत्र") || rawText.includes("चैन") || rawText.includes("हिसकावून") || rawText.includes("छीन")
  ) {
    type = "CHAIN_SNATCHING";
  } else if (
    text.includes("bike") || text.includes("activa") || text.includes("pulsar") ||
    text.includes("pulsur") || text.includes("splendor") || text.includes("vehicle") || text.includes("gadi") ||
    rawText.includes("दुचाकी") || rawText.includes("मोटरसायकल") || rawText.includes("गाडी")
  ) {
    type = "VEHICLE_THEFT";
  } else if (
    text.includes("mobile") || text.includes("phone") || text.includes("iphone") ||
    text.includes("samsung") || text.includes("pocket") ||
    rawText.includes("मोबाईल") || rawText.includes("मोबाइल") || rawText.includes("फोन")
  ) {
    type = "MOBILE_THEFT";
  } else if (
    text.includes("flat") || text.includes("burglary") || text.includes("tala") ||
    text.includes("lock broken") || text.includes("shutter") ||
    rawText.includes("घरफोडी") || rawText.includes("कुलूप") || rawText.includes("शटर")
  ) {
    type = "HOUSE_BREAK_IN";
  } else if (
    text.includes("otp") || text.includes("apk") || text.includes("electricity") ||
    text.includes("bank") || text.includes("upi") || text.includes("qr code") || text.includes("fraud") ||
    rawText.includes("ओटीपी") || rawText.includes("फसवणूक") || rawText.includes("धोखाधड़ी") || rawText.includes("बँक")
  ) {
    type = "CYBER_FRAUD";
  } else if (
    text.includes("marpeet") || text.includes("assault") || text.includes("fight") ||
    text.includes("beaten") || text.includes("threat") ||
    rawText.includes("मारहाण") || rawText.includes("मारपीट") || rawText.includes("धमकी")
  ) {
    type = "ASSAULT";
  }

  // Detect location
  let location = "Nagpur Metropolitan Area (Specific landmark pending verification)";
  let foundLoc = false;
  for (const area of NAGPUR_AREAS) {
    if (text.includes(area.toLowerCase())) {
      location = `${area}, Nagpur`;
      foundLoc = true;
      break;
    }
  }
  if (!foundLoc) {
    for (const [dev, eng] of Object.entries(DEVANAGARI_AREAS)) {
      if (rawText.includes(dev)) {
        location = `${eng}, Nagpur`;
        foundLoc = true;
        break;
      }
    }
  }

  // Detect Date/Time without rounding or losing exact text
  let datetime = "Approximate incident time not fully specified";
  const dateMatch = rawText.match(/\b(yesterday|today|last night|kal|aaj|काल|आज|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b/i);
  const timeMatch = rawText.match(/(\d{1,2}[:.]\d{2}\s*(?:am|pm|hrs|baje|वाजता)?|\d{1,2}\s*(?:am|pm|baje|वाजता)\b|evening|morning|night|afternoon|shaam|dopahar|raat|सायंकाळी|रात्री|दुपारी)/i);
  if (dateMatch || timeMatch) {
    datetime = [dateMatch?.[0], timeMatch?.[0]].filter(Boolean).join(" ");
  }

  // Exact Items (fixing the Phase-I hardcoded 15-20g approximation noted in Report 8.3)
  const items: string[] = [];
  if (type === "CHAIN_SNATCHING") {
    const wtMatch = rawText.match(/(\d+(?:\.\d+)?\s*(?:-|\s*)?(?:gram|grams|gm|g|tola|ग्राम|तोला)\b)/i);
    items.push(wtMatch ? `Gold Chain / Mangalsutra (${wtMatch[1].trim()})` : "Gold Chain / Mangalsutra");
  }
  if (type === "VEHICLE_THEFT") {
    const bikeMatch = rawText.match(/(?:black|red|white|blue)?\s*(?:bajaj\s*)?(?:pulsar|activa|splendor\s*\+?|bullet|honda\s*\w+|hero\s*\w+)/i);
    const regMatch = rawText.match(/mh[- ]?\d{2}[- ]?[a-z]{1,2}[- ]?\d{1,4}/i);
    const label = bikeMatch ? bikeMatch[0].trim() : "Motorcycle / Two-wheeler";
    items.push(`${label}${regMatch ? ` [Reg: ${regMatch[0].toUpperCase()}]` : ""}`);
  }
  if (type === "MOBILE_THEFT") {
    const phoneMatch = rawText.match(/(iphone\s*\d*\s*(?:pro|max)?|samsung\s*[\w\d]+|oneplus\s*[\w\d]+|redmi\s*[\w\d]+)/i);
    items.push(phoneMatch ? phoneMatch[0].trim() : "Smartphone handset");
  }
  if (type === "CYBER_FRAUD") {
    const amtMatch = rawText.match(/(?:rs\.?|inr|₹)\s*([\d,]+)|([\d,]+)\s*(?:rupees|rs|रुपये)/i);
    const amt = amtMatch ? amtMatch[1] || amtMatch[2] : "";
    items.push(amt ? `Unauthorized bank debit (₹${amt})` : "Unauthorized bank debit / digital funds");
  }
  if (type === "HOUSE_BREAK_IN") items.push("Jewelry and cash from residence");
  if (items.length === 0) items.push("Personal articles detailed in citizen statement");

  // Specific suspect descriptors
  const clues: string[] = [];
  if (/two boys|two men|two young|do ladke|दोन तरुण|दो लड़के/i.test(rawText)) clues.push("two male suspects");
  if (/pillion/i.test(rawText)) clues.push("pillion rider");
  if (/helmet/i.test(rawText)) clues.push("wearing helmet");
  if (/scarf|mask/i.test(rawText)) clues.push("face covered with scarf/mask");
  const jacketMatch = rawText.match(/(black|dark|red|blue|brown)\s+jacket/i);
  if (jacketMatch) clues.push(jacketMatch[0].toLowerCase());
  if (/pulsar|pulsur/i.test(rawText)) clues.push(/black/i.test(rawText) ? "on black Bajaj Pulsar" : "on Bajaj Pulsar");
  const persons = clues.length > 0
    ? [`Suspects described: ${clues.join(", ")}`]
    : ["Unidentified suspect(s) as described"];

  // Missing fields + field-specific prompts
  const missing: string[] = [];
  const missingPrompts: MissingFieldPrompt[] = [];

  if (!rawText.match(/mh[- ]?\d{2}/i) && (type === "VEHICLE_THEFT" || type === "CHAIN_SNATCHING")) {
    const msg = "Vehicle registration plate number or partial letters";
    missing.push(msg);
    missingPrompts.push({
      field: "items_stolen_or_damaged",
      label: "Vehicle Registration Number",
      prompt: "Provide full/partial plate (e.g. MH-31-XX-1234) or state 'without number plate'.",
      priority: "HIGH",
    });
  }
  if (!rawText.match(/\d{1,2}[:.]\d{2}/)) {
    const msg = "Precise time window of occurrence (e.g. 19:15 - 19:30 hrs)";
    missing.push(msg);
    missingPrompts.push({
      field: "incident_datetime",
      label: "Date / Time Occurrence",
      prompt: "Specify exact clock time or narrow 15-minute window for CCTV alignment.",
      priority: "HIGH",
    });
  }
  if (!foundLoc) {
    const msg = "Specific landmark or street name in Nagpur";
    missing.push(msg);
    missingPrompts.push({
      field: "location",
      label: "Specific Location & Landmark",
      prompt: "Add nearest shop, chowk, or metro pillar for station jurisdiction verification.",
      priority: "HIGH",
    });
  }
  if (type === "MOBILE_THEFT" && !text.includes("imei")) {
    const msg = "15-digit Handset IMEI number / purchase bill";
    missing.push(msg);
    missingPrompts.push({
      field: "items_stolen_or_damaged",
      label: "IMEI Number",
      prompt: "Enter 15-digit IMEI for CEIR blocking and telecom tracing.",
      priority: "HIGH",
    });
  }
  if ((type === "CHAIN_SNATCHING" || type === "ASSAULT") && clues.length < 2) {
    const msg = "Suspect physical descriptors (clothing, helmet, approx age)";
    missing.push(msg);
    missingPrompts.push({
      field: "persons_involved",
      label: "Suspect Descriptors",
      prompt: "Include clothing colors, helmet/mask details, or escape direction.",
      priority: "MEDIUM",
    });
  }
  if (type === "CYBER_FRAUD" && !rawText.match(/\d{10}/) && !text.includes("utr")) {
    const msg = "Fraudulent caller phone number or transaction UTR number";
    missing.push(msg);
    missingPrompts.push({
      field: "modus_operandi",
      label: "UTR / Caller Number",
      prompt: "Provide 12-digit transaction UTR or fraudster phone number for 1930 cyber portal.",
      priority: "HIGH",
    });
  }
  if (missing.length === 0) {
    const msg = "Eye-witness identification or nearby CCTV camera coordinates";
    missing.push(msg);
    missingPrompts.push({
      field: "persons_involved",
      label: "Witness / CCTV Info",
      prompt: "Optionally note any witnesses or nearby shop cameras.",
      priority: "MEDIUM",
    });
  }

  return {
    incident_type: type,
    incident_datetime: datetime,
    location,
    persons_involved: persons,
    items_stolen_or_damaged: items,
    modus_operandi: "Extracted by SIPIP Multilingual Rule-Based Engine",
    missing_fields: missing,
    missing_field_prompts: missingPrompts,
    detected_language: detectedLanguage,
    is_ai_draft: true,
    ai_model_used: "SIPIP Multilingual Heuristic Rule-Engine (Offline fallback)",
  };
}

export async function extractComplaintDraft(rawText: string): Promise<StructuredDraft> {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/extract-draft`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_text: rawText }),
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data = await res.json();
      return data;
    }
  } catch {
    console.warn("FastAPI service unreachable, utilizing local extraction engine.");
  }

  return localRuleEngineExtract(rawText);
}

export async function summarizeComplaint(
  rawText: string,
  structured?: Partial<StructuredDraft>
): Promise<ComplaintAiSummary> {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/summarize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_text: rawText, structured }),
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Fallback below
  }

  const draft = localRuleEngineExtract(rawText);
  const incType = structured?.incident_type || draft.incident_type;
  const location = structured?.location || draft.location;
  const dt = structured?.incident_datetime || draft.incident_datetime;
  const items = structured?.items_stolen_or_damaged?.length
    ? structured.items_stolen_or_damaged
    : draft.items_stolen_or_damaged;
  const persons = structured?.persons_involved?.length
    ? structured.persons_involved
    : draft.persons_involved;
  const mo = structured?.modus_operandi || draft.modus_operandi;

  return {
    headline: `${incType.replace(/_/g, " ")} reported at ${location} (${dt})`,
    keyFacts: [
      `Classification: ${incType} (${draft.detected_language} narrative)`,
      `Jurisdiction / Location: ${location}`,
      `Modus Operandi: ${mo}`,
      `Open Information Gaps: ${draft.missing_fields.length} flagged field(s)`,
    ],
    timeline: `Reported occurrence: ${dt}`,
    suspectProfile: persons.join("; "),
    propertyAndLoss: items.join("; "),
    recommendedSteps: [
      "Search indexed CCTV detections matching location, time window, and suspect vehicle/clothing.",
      "Review top-5 semantic complaint matches across adjacent Nagpur police stations.",
      "Preserve seized footage/documents in Evidence Locker with SHA-256 integrity baseline.",
    ],
    isAiGenerated: true,
    modelUsed: "SIPIP Extractive Summarizer (Local Fallback)",
    generatedAt: new Date().toISOString(),
  };
}

export async function analyzeCctvFrame(params: {
  buffer: Buffer;
  fileName: string;
  cameraId: string;
  location: string;
  hintDescription?: string;
}): Promise<{
  detected_objects: CctvDetectedObject[];
  lighting_condition: "DAYLIGHT" | "LOW_LIGHT" | "NIGHT_IR";
  quality_score: number;
  scene_description: string;
  analysis_engine: string;
  media_type?: "image" | "video";
  thumbnail_base64?: string | null;
}> {
  const isVideo = /\.(mp4|webm|mov|avi|mkv)$/i.test(params.fileName);

  try {
    const formData = new FormData();
    formData.append(
      "file",
      new Blob([new Uint8Array(params.buffer)], {
        type: isVideo ? "video/mp4" : "image/jpeg",
      }),
      params.fileName
    );
    formData.append("camera_id", params.cameraId);
    formData.append("location", params.location);
    formData.append("hint_description", params.hintDescription || "");

    const res = await fetch(`${AI_SERVICE_URL}/cctv/analyze`, {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(25000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Fallback below when FastAPI CV service is offline
  }

  const hint = `${params.fileName} ${params.hintDescription || ""}`.toLowerCase();
  const objects: CctvDetectedObject[] = [];

  if (hint.includes("pulsar") || hint.includes("motorcycle") || hint.includes("bike")) {
    objects.push({
      label: "motorcycle",
      confidence: 0.86,
      color: hint.includes("red") ? "red" : "black",
      bbox: [28, 52, 26, 28],
    });
  }
  if (hint.includes("activa") || hint.includes("scooter")) {
    objects.push({
      label: "scooter",
      confidence: 0.84,
      color: hint.includes("red") ? "red" : "white",
      bbox: [24, 54, 22, 26],
    });
  }
  if (hint.includes("car") || hint.includes("van") || hint.includes("bolero")) {
    objects.push({
      label: "car",
      confidence: 0.88,
      color: hint.includes("white") ? "white" : "gray",
      bbox: [20, 48, 34, 32],
    });
  }
  if (hint.includes("helmet")) {
    objects.push({ label: "helmet", confidence: 0.8, color: "black", bbox: [36, 42, 8, 10] });
  }
  objects.push({
    label: "person",
    confidence: 0.82,
    color: hint.includes("black") ? "black" : "dark",
    bbox: [35, 43, 14, 28],
  });

  const lighting = hint.includes("night") || hint.includes("02:") ? "NIGHT_IR" : hint.includes("evening") || hint.includes("19:") || hint.includes("20:") ? "LOW_LIGHT" : "DAYLIGHT";

  return {
    detected_objects: objects,
    lighting_condition: lighting,
    quality_score: 0.76,
    scene_description:
      params.hintDescription?.trim() ||
      `Indexed CCTV ${isVideo ? "video clip" : "frame"} from ${params.cameraId} at ${params.location} (${objects.map((o) => `${o.color} ${o.label}`).join(", ")}). Requires officer review.`,
    analysis_engine: "SIPIP Metadata CV Indexer (Local Fallback)",
    media_type: isVideo ? "video" : "image",
    thumbnail_base64: null,
  };
}

export async function getEmbedding(text: string): Promise<number[] | null> {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/embed`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(4000),
    });

    if (res.ok) {
      const data = await res.json();
      return data.embedding;
    }
  } catch {
    // ignore, caller will use fallback
  }
  return null;
}

export async function fetchBenchmarkResults(): Promise<any> {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/benchmark`, {
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    console.warn("Could not fetch benchmark from AI service.");
  }
  return null;
}

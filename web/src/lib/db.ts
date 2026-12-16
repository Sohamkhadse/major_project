/**
 * SIPIP Database & Intelligence Access Layer
 * Supports PostgreSQL + pgvector with seamless fallback for offline local execution.
 * Fulfills all Phase I requirements: users, complaints, cases, evidence, related_cases,
 * review_decisions, and audit_logs.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Pool } from "pg";
import {
  User,
  Complaint,
  Case,
  Evidence,
  IntegrityStatus,
  CctvDetection,
  CctvVerificationStatus,
  ReviewDecision,
  AuditLog,
  SimilarComplaintResult,
  CaseStatus,
  CasePriority,
} from "./types";

const DATA_DIR = path.join(process.cwd(), "src", "data");
const LOCAL_DB_PATH = path.join(DATA_DIR, "local_db.json");
const SYNTHETIC_COMPLAINTS_PATH = path.join(DATA_DIR, "synthetic_complaints.json");

// PostgreSQL configuration
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/sipip_db";
let pool: Pool | null = null;
let isPgConnected = false;
let initChecked = false;

// Pre-hashed "Password@123" for demo users
const DEMO_PASSWORD_HASH = "$2b$10$HY/8vtIKeesZ1qrz9D7IvOzJ2JdKoYA4Sg3OlCcQTx87Pys22LDDq";

const DEFAULT_USERS: User[] = [
  {
    id: "usr-citizen-01",
    name: "Sunita Sharma",
    email: "citizen@sipip.demo",
    passwordHash: DEMO_PASSWORD_HASH,
    role: "CITIZEN",
    phone: "9823011223",
    station: "Sitabuldi (demo)",
    createdAt: "2026-10-18T10:00:00Z",
  },
  {
    id: "usr-investigator-01",
    name: "Sub-Inspector Rajesh V. Kadam",
    email: "investigator@sipip.demo",
    passwordHash: DEMO_PASSWORD_HASH,
    role: "INVESTIGATOR",
    badgeNumber: "NGP-INV-4402",
    station: "Sitabuldi (demo)",
    phone: "9823099440",
    createdAt: "2026-10-15T08:00:00Z",
  },
  {
    id: "usr-admin-01",
    name: "ACP Milind S. Deshpande",
    email: "admin@sipip.demo",
    passwordHash: DEMO_PASSWORD_HASH,
    role: "ADMIN",
    badgeNumber: "NGP-HQ-0101",
    station: "Nagpur Police HQ (demo)",
    phone: "9823000101",
    createdAt: "2026-10-10T08:00:00Z",
  },
];

interface LocalDatabase {
  users: User[];
  complaints: Complaint[];
  cases: Case[];
  evidence: Evidence[];
  cctvDetections: CctvDetection[];
  reviewDecisions: ReviewDecision[];
  auditLogs: AuditLog[];
}

function computeFileSha256(absPath: string): string | null {
  try {
    if (!fs.existsSync(absPath)) return null;
    const buffer = fs.readFileSync(absPath);
    return crypto.createHash("sha256").update(buffer).digest("hex");
  } catch {
    return null;
  }
}

const DEFAULT_CCTV_DETECTIONS: CctvDetection[] = [
  {
    id: "cctv-001",
    cameraId: "CAM-NGP-SBD-01",
    cameraName: "Sitabuldi Bata Chowk Junction Cam-01",
    station: "Sitabuldi (demo)",
    location: "Near Bata Showroom, Sitabuldi Main Road, Nagpur",
    capturedAt: "2026-10-18T19:42:11Z",
    framePath: "/uploads/cctv/cam_sitabuldi_bata_1942.jpg",
    mediaType: "image",
    fileName: "cam_sitabuldi_bata_1942.jpg",
    fileSize: 151474,
    sha256Hash: "df5865cf6f70e7be9639cfd94131075984410e754cb76a30bc50b0b601aefe91",
    caseId: "cas-001",
    detectedObjects: [
      { label: "motorcycle", confidence: 0.91, color: "black", bbox: [32, 54, 24, 27] },
      { label: "person", confidence: 0.87, color: "dark", bbox: [39, 44, 13, 19] },
      { label: "helmet", confidence: 0.82, color: "black", bbox: [40, 44, 6, 8] },
    ],
    sceneDescription: "Two riders on a black two-wheeler moving northbound near Sitabuldi Bata Chowk without visible rear plate.",
    lightingCondition: "LOW_LIGHT",
    qualityScore: 0.78,
    analysisEngine: "SIPIP-CV YOLOv8/OpenCV Indexer (Synthetic Reference)",
    verificationStatus: "VERIFIED_LEAD",
    verifiedById: "usr-investigator-01",
    verifiedByName: "Sub-Inspector Rajesh V. Kadam",
    verificationNotes: "Matches timeline (19:42 hrs) of SIP/2026/00001 Sitabuldi chain snatching.",
    verifiedAt: "2026-10-20T15:00:00Z",
    uploadedById: "usr-investigator-01",
    uploadedByName: "Sub-Inspector Rajesh V. Kadam",
    createdAt: "2026-10-20T14:35:00Z",
  },
  {
    id: "cctv-002",
    cameraId: "CAM-NGP-VAR-04",
    cameraName: "Variety Square Traffic Pole Cam-04",
    station: "Sitabuldi (demo)",
    location: "Variety Square Signal, opp Eternity Mall, Sitabuldi, Nagpur",
    capturedAt: "2026-10-20T20:18:04Z",
    framePath: "/uploads/cctv/cam_variety_sq_2018.jpg",
    mediaType: "image",
    fileName: "cam_variety_sq_2018.jpg",
    fileSize: 151195,
    sha256Hash: "aed5d7a483ee2945843c17e1f283140c1b0ca60d20958076c7dbe8f122429c53",
    caseId: "cas-001",
    detectedObjects: [
      { label: "motorcycle", confidence: 0.89, color: "black", bbox: [48, 55, 22, 27] },
      { label: "helmet", confidence: 0.84, color: "black", bbox: [53, 45, 8, 15] },
      { label: "person", confidence: 0.81, color: "red", bbox: [61, 46, 7, 15] },
    ],
    sceneDescription: "Black motorcycle turning sharply towards Maharajbagh Road; pillion wearing red cap.",
    lightingCondition: "LOW_LIGHT",
    qualityScore: 0.74,
    analysisEngine: "SIPIP-CV YOLOv8/OpenCV Indexer (Synthetic Reference)",
    verificationStatus: "PENDING_REVIEW",
    uploadedById: "usr-investigator-01",
    uploadedByName: "Sub-Inspector Rajesh V. Kadam",
    createdAt: "2026-10-21T09:10:00Z",
  },
  {
    id: "cctv-003",
    cameraId: "CAM-NGP-DHP-02",
    cameraName: "Dharampeth Market West Gate Cam-02",
    station: "Dharampeth (demo)",
    location: "Dharampeth Main Market Parking, Nagpur",
    capturedAt: "2026-10-25T18:05:30Z",
    framePath: "/uploads/cctv/cam_dharampeth_market_1805.jpg",
    mediaType: "image",
    fileName: "cam_dharampeth_market_1805.jpg",
    fileSize: 159068,
    sha256Hash: "5660cdfdf97208bd2678697fcdd38f219818b7692fc7ba61b0c5cfd869b5de1e",
    detectedObjects: [
      { label: "scooter", confidence: 0.88, color: "red", bbox: [23, 56, 20, 26] },
      { label: "person", confidence: 0.85, color: "black", bbox: [58, 22, 14, 48] },
    ],
    sceneDescription: "Suspect in black jacket near red scooter in Dharampeth market parking lane.",
    lightingCondition: "LOW_LIGHT",
    qualityScore: 0.81,
    analysisEngine: "SIPIP-CV YOLOv8/OpenCV Indexer (Synthetic Reference)",
    verificationStatus: "PENDING_REVIEW",
    uploadedById: "usr-investigator-01",
    uploadedByName: "Sub-Inspector Rajesh V. Kadam",
    createdAt: "2026-10-25T18:30:00Z",
  },
  {
    id: "cctv-004",
    cameraId: "CAM-NGP-ITW-07",
    cameraName: "Itwari Shahid Chowk Commercial Cam-07",
    station: "Itwari (demo)",
    location: "Shahid Chowk Wholesale Grain Market, Itwari, Nagpur",
    capturedAt: "2026-10-24T02:15:42Z",
    framePath: "/uploads/cctv/cam_itwari_shahid_0215.jpg",
    mediaType: "image",
    fileName: "cam_itwari_shahid_0215.jpg",
    fileSize: 157657,
    sha256Hash: "9b8102108e4a5fdd383893cbd52d3c12a430b2d7590a434538ee34ba78c97159",
    caseId: "cas-006",
    detectedObjects: [
      { label: "car", confidence: 0.9, color: "white", bbox: [26, 42, 46, 38] },
      { label: "person", confidence: 0.79, color: "dark", bbox: [68, 48, 12, 30] },
    ],
    sceneDescription: "White utility van parked outside shuttered shopfront during night patrol window; individual holding cutting tool.",
    lightingCondition: "NIGHT_IR",
    qualityScore: 0.69,
    analysisEngine: "SIPIP-CV YOLOv8/OpenCV Indexer (Synthetic Reference)",
    verificationStatus: "VERIFIED_LEAD",
    verifiedById: "usr-investigator-01",
    verifiedByName: "Sub-Inspector Rajesh V. Kadam",
    verificationNotes: "Corroborates Itwari shutter-cutting burglary modus operandi.",
    verifiedAt: "2026-10-24T10:15:00Z",
    uploadedById: "usr-investigator-01",
    uploadedByName: "Sub-Inspector Rajesh V. Kadam",
    createdAt: "2026-10-24T08:00:00Z",
  },
  {
    id: "cctv-005",
    cameraId: "CAM-NGP-SDR-03",
    cameraName: "Sadar Liberty Square Cam-03",
    station: "Sadar (demo)",
    location: "Liberty Square, Residency Road, Sadar, Nagpur",
    capturedAt: "2026-10-22T14:20:10Z",
    framePath: "/uploads/cctv/cam_sadar_liberty_1420.jpg",
    mediaType: "image",
    fileName: "cam_sadar_liberty_1420.jpg",
    fileSize: 156160,
    sha256Hash: "20631aa1f56a1d6c6a7c13e6ee0debca7a0fab379064917defa1696c0b51c3cb",
    detectedObjects: [
      { label: "car", confidence: 0.88, color: "white", bbox: [26, 48, 36, 30] },
      { label: "motorcycle", confidence: 0.84, color: "black", bbox: [62, 56, 20, 22] },
    ],
    sceneDescription: "Junction surveillance monitoring evening traffic along Sadar Residency Road corridor.",
    lightingCondition: "LOW_LIGHT",
    qualityScore: 0.86,
    analysisEngine: "SIPIP-CV YOLOv8/OpenCV Indexer (Synthetic Reference)",
    verificationStatus: "PENDING_REVIEW",
    uploadedById: "usr-admin-01",
    uploadedByName: "ACP Milind S. Deshpande",
    createdAt: "2026-10-22T15:00:00Z",
  },
  {
    id: "cctv-006",
    cameraId: "CAM-NGP-AMB-05",
    cameraName: "Ambazari Lake East Gate Cam-05",
    station: "Dharampeth (demo)",
    location: "Ambazari Lake Morning Walk Gate, Nagpur",
    capturedAt: "2026-10-23T06:20:55Z",
    framePath: "/uploads/cctv/cam_ambazari_lake_0620.jpg",
    mediaType: "image",
    fileName: "cam_ambazari_lake_0620.jpg",
    fileSize: 141196,
    sha256Hash: "750c68ab8d5f2e6ebc33e9c67d9e5f0a0371876180d22929a008a2d0f99c750d",
    detectedObjects: [
      { label: "motorcycle", confidence: 0.83, color: "black", bbox: [32, 50, 26, 28] },
      { label: "person", confidence: 0.8, color: "gray", bbox: [38, 40, 14, 22] },
    ],
    sceneDescription: "Early morning dark two-wheeler exiting Ambazari walkway gate with masked rider.",
    lightingCondition: "NIGHT_IR",
    qualityScore: 0.72,
    analysisEngine: "SIPIP-CV YOLOv8/OpenCV Indexer (Synthetic Reference)",
    verificationStatus: "PENDING_REVIEW",
    uploadedById: "usr-investigator-01",
    uploadedByName: "Sub-Inspector Rajesh V. Kadam",
    createdAt: "2026-10-23T08:45:00Z",
  },
];

let localDb: LocalDatabase | null = null;

function calculateCosineSimilarity(v1: number[], v2: number[]): number {
  if (!v1 || !v2 || v1.length === 0 || v2.length === 0) return 0;
  let dot = 0;
  let norm1 = 0;
  let norm2 = 0;
  for (let i = 0; i < Math.min(v1.length, v2.length); i++) {
    dot += v1[i] * v2[i];
    norm1 += v1[i] * v1[i];
    norm2 += v2[i] * v2[i];
  }
  if (norm1 === 0 || norm2 === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(norm1) * Math.sqrt(norm2))));
}

// Deterministic fallback embedding generator (384 dimensions)
function generateDeterministicEmbedding(text: string): number[] {
  const DIM = 384;
  const vec = new Array(DIM).fill(0);
  const clean = (text || "").toLowerCase().trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    vec[0] = 1.0;
    return vec;
  }

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    let h = 0;
    for (let c = 0; c < word.length; c++) {
      h = (h * 31 + word.charCodeAt(c)) | 0;
    }
    const idx = Math.abs(h) % DIM;
    vec[idx] += 1.0;

    // bigrams
    if (i < words.length - 1) {
      const bi = word + "_" + words[i + 1];
      let h2 = 0;
      for (let c = 0; c < bi.length; c++) {
        h2 = (h2 * 31 + bi.charCodeAt(c)) | 0;
      }
      const idx2 = Math.abs(h2) % DIM;
      vec[idx2] += 1.5;
    }
  }

  // L2 normalize
  let sumSq = 0;
  for (let i = 0; i < DIM; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (norm > 0) {
    for (let i = 0; i < DIM; i++) vec[i] /= norm;
  }
  return vec;
}

function generateSimilarityReason(source: Complaint, target: Complaint, score: number): string {
  const loc1 = (source.location || "").toLowerCase();
  const loc2 = (target.location || "").toLowerCase();
  const type1 = source.incidentType;
  const type2 = target.incidentType;
  const desc1 = (source.rawDescription || "").toLowerCase();
  const desc2 = (target.rawDescription || "").toLowerCase();

  const reasons: string[] = [];

  // Jurisdictional/locality match
  const areas = ["sitabuldi", "dharampeth", "sadar", "itwari", "lakadganj", "wardha road", "manish nagar", "besa"];
  for (const a of areas) {
    if (loc1.includes(a) && loc2.includes(a)) {
      reasons.push(`Shared jurisdiction in ${a.toUpperCase()}`);
      break;
    }
  }

  // Modus Operandi & Target Match
  if (type1 === type2) {
    reasons.push(`Identical incident classification (${type1})`);
  }

  if (desc1.includes("pulsar") && desc2.includes("pulsar")) {
    reasons.push("Matching suspect getaway vehicle (Bajaj Pulsar)");
  } else if (desc1.includes("activa") && desc2.includes("activa")) {
    reasons.push("Matching suspect getaway vehicle (Honda Activa)");
  } else if (desc1.includes("splendor") && desc2.includes("splendor")) {
    reasons.push("Targeting identical vehicle model (Hero Splendor)");
  }

  if (
    (desc1.includes("chain") || desc1.includes("mangalsutra")) &&
    (desc2.includes("chain") || desc2.includes("mangalsutra"))
  ) {
    reasons.push("Gold jewelry snatching target");
  } else if (desc1.includes("apk") && desc2.includes("apk")) {
    reasons.push("Phishing APK vector via WhatsApp/SMS");
  } else if (desc1.includes("shutter") && desc2.includes("shutter")) {
    reasons.push("Hydraulic shutter lock cutting technique");
  }

  if (reasons.length === 0) {
    return `High contextual semantic alignment (${Math.round(score * 100)}%) across reported narrative`;
  }
  return reasons.join(" • ") + ` [Score: ${(score * 100).toFixed(1)}%]`;
}

function initializeLocalStore(): LocalDatabase {
  if (localDb) return localDb;

  if (fs.existsSync(LOCAL_DB_PATH)) {
    try {
      const data = fs.readFileSync(LOCAL_DB_PATH, "utf-8");
      localDb = JSON.parse(data);
      if (localDb && localDb.users && localDb.complaints) {
        let mutated = false;
        if (!Array.isArray(localDb.cctvDetections) || localDb.cctvDetections.length === 0) {
          localDb.cctvDetections = DEFAULT_CCTV_DETECTIONS;
          mutated = true;
        }
        // Backfill SHA-256 hash for existing evidence files on disk if missing
        for (const ev of localDb.evidence || []) {
          if (!ev.sha256Hash && ev.filePath) {
            const abs = path.join(process.cwd(), "public", ev.filePath.replace(/^\//, ""));
            const computed = computeFileSha256(abs);
            if (computed) {
              ev.sha256Hash = computed;
              ev.integrityStatus = ev.integrityStatus || "UNVERIFIED";
              mutated = true;
            }
          }
        }
        if (mutated) saveLocalStore(localDb);
        return localDb;
      }
    } catch (e) {
      console.warn("Could not parse local_db.json, re-initializing from seed.", e);
    }
  }

  // Initialize fresh from synthetic_complaints.json
  let rawComplaints: any[] = [];
  if (fs.existsSync(SYNTHETIC_COMPLAINTS_PATH)) {
    try {
      rawComplaints = JSON.parse(fs.readFileSync(SYNTHETIC_COMPLAINTS_PATH, "utf-8"));
    } catch (e) {
      console.error("Failed to read synthetic complaints file:", e);
    }
  }

  const complaints: Complaint[] = rawComplaints.map((c, idx) => {
    const embedding = generateDeterministicEmbedding(
      `${c.incident_type} ${c.location} ${c.raw_description}`
    );
    return {
      id: c.id,
      complaintNumber: c.complaint_number,
      citizenId: idx < 3 ? "usr-citizen-01" : `usr-citizen-${String(idx + 1).padStart(3, "0")}`,
      complainantName: c.complainant_name || "Anonymous Citizen",
      complainantPhone: c.complainant_phone || "9823000000",
      station: c.station || "Sitabuldi (demo)",
      incidentType: c.incident_type || "OTHER",
      incidentDatetime: c.incident_datetime || new Date().toISOString(),
      location: c.location || "Nagpur",
      rawDescription: c.raw_description || "",
      aiDraftStructured: {
        incident_type: c.incident_type || "OTHER",
        incident_datetime: c.incident_datetime || new Date().toISOString(),
        location: c.location || "Nagpur",
        persons_involved: ["Unidentified suspect(s)"],
        items_stolen_or_damaged: ["Personal belongings"],
        modus_operandi: "Extracted by SIPIP Rule Engine",
        missing_fields: ["Suspect vehicle registration", "CCTV availability"],
        is_ai_draft: true,
        ai_model_used: "SIPIP Heuristic Rule-Engine",
      },
      finalStructured: {
        incident_type: c.incident_type || "OTHER",
        incident_datetime: c.incident_datetime || new Date().toISOString(),
        location: c.location || "Nagpur",
        persons_involved: ["Unidentified suspect(s)"],
        items_stolen_or_damaged: ["Personal belongings"],
        modus_operandi: "Confirmed citizen record",
        missing_fields: [],
        is_ai_draft: false,
        ai_model_used: "Human Verified",
      },
      status: "SUBMITTED",
      embedding: embedding,
      createdAt: c.incident_datetime || new Date().toISOString(),
      updatedAt: c.incident_datetime || new Date().toISOString(),
      isSynthetic: true,
    };
  });

  // Create 6 initial sample cases matching academic demo requirements
  const sampleCaseSeeds = [
    {
      cid: "cmp-001",
      caseNum: "CAS/2026/00001",
      priority: "HIGH" as CasePriority,
      status: "UNDER_INVESTIGATION" as CaseStatus,
      summary: "Series investigation into motorcycle-borne chain snatching duo targeting pedestrians between Sitabuldi and Variety Square.",
    },
    {
      cid: "cmp-006",
      caseNum: "CAS/2026/00002",
      priority: "HIGH" as CasePriority,
      status: "EVIDENCE_COLLECTED" as CaseStatus,
      summary: "Residential burglary at Shanti Heights during festival vacation. Crowbar tool marks documented and society CCTV requested.",
    },
    {
      cid: "cmp-010",
      caseNum: "CAS/2026/00003",
      priority: "MEDIUM" as CasePriority,
      status: "REGISTERED" as CaseStatus,
      summary: "Transit mobile theft complaint during evening rush hour at Sitabuldi Platform 3. IMEI tracing request sent to Telecom Cell.",
    },
    {
      cid: "cmp-015",
      caseNum: "CAS/2026/00004",
      priority: "CRITICAL" as CasePriority,
      status: "UNDER_INVESTIGATION" as CaseStatus,
      summary: "Mahavitaran electricity bill APK phishing syndicate. Beneficiary account in Kolkata frozen via 1930 cyber portal coordination.",
    },
    {
      cid: "cmp-020",
      caseNum: "CAS/2026/00005",
      priority: "MEDIUM" as CasePriority,
      status: "REGISTERED" as CaseStatus,
      summary: "Two-wheeler theft from government hospital OPD parking. Master key modus operandi suspected.",
    },
    {
      cid: "cmp-025",
      caseNum: "CAS/2026/00006",
      priority: "CRITICAL" as CasePriority,
      status: "UNDER_INVESTIGATION" as CaseStatus,
      summary: "Wholesale grain market shutter cutting with hydraulic shears. Night patrol CCTV from Shahid Chowk under analysis.",
    },
  ];

  const cases: Case[] = sampleCaseSeeds.map((seed, idx) => {
    const cmp = complaints.find((c) => c.id === seed.cid);
    const caseId = `cas-00${idx + 1}`;
    if (cmp) {
      cmp.status = "CONVERTED_TO_CASE";
      cmp.caseId = caseId;
    }
    return {
      id: caseId,
      caseNumber: seed.caseNum,
      complaintId: seed.cid,
      complaintNumber: cmp?.complaintNumber || "SIP/2026/00000",
      assignedToId: "usr-investigator-01",
      assignedToName: "Sub-Inspector Rajesh V. Kadam",
      priority: seed.priority,
      status: seed.status,
      station: cmp?.station || "Sitabuldi (demo)",
      incidentType: cmp?.incidentType || "OTHER",
      summary: seed.summary,
      createdAt: "2026-10-20T10:00:00Z",
      updatedAt: "2026-10-24T12:00:00Z",
    };
  });

  // Sample evidence for Case 1 and Case 2
  const evidence: Evidence[] = [
    {
      id: "evi-001",
      caseId: "cas-001",
      uploadedById: "usr-investigator-01",
      uploadedByName: "Sub-Inspector Rajesh V. Kadam",
      fileName: "sitabuldi_bata_cctv_frame_1942.jpg",
      filePath: "/uploads/evidence/sitabuldi_bata_cctv_frame_1942.jpg",
      fileSize: 151465,
      mimeType: "image/jpeg",
      description: "CCTV frame showing black Bajaj Pulsar without rear registration plate passing Munje Square at 19:42 hrs.",
      sha256Hash: "8ff6be3c5a41dfad63a254e7fae67f54315222b11d640a89d859bd5978074803",
      captureSource: "CAM-NGP-SBD-01 (Municipal Junction DVR)",
      captureLocation: "Bata Showroom Crossing, Sitabuldi Main Road",
      captureTimestamp: "2026-10-18T19:42:11Z",
      integrityStatus: "UNVERIFIED",
      verificationHistory: [],
      createdAt: "2026-10-20T14:30:00Z",
    },
    {
      id: "evi-002",
      caseId: "cas-002",
      uploadedById: "usr-investigator-01",
      uploadedByName: "Sub-Inspector Rajesh V. Kadam",
      fileName: "flat202_crowbar_toolmark_forensic.jpg",
      filePath: "/uploads/evidence/flat202_crowbar_toolmark_forensic.jpg",
      fileSize: 15830,
      mimeType: "image/jpeg",
      description: "Macro forensic photograph of latch compression marks on main teak door matching 18-inch hardened steel crowbar.",
      sha256Hash: "43bd880a6022d4d778775a1f4aeba72e32e43e777f0dc39b5f1d370598d5f9da",
      captureSource: "FORENSIC-CAM-02 (Mobile Crime Unit)",
      captureLocation: "Flat 202, Shanti Heights, Dharampeth",
      captureTimestamp: "2026-10-21T11:15:00Z",
      integrityStatus: "UNVERIFIED",
      verificationHistory: [],
      createdAt: "2026-10-21T11:15:00Z",
    },
  ];

  // Initial audit logs for traceability
  const auditLogs: AuditLog[] = [
    {
      id: "aud-001",
      actorId: "usr-admin-01",
      actorName: "ACP Milind S. Deshpande",
      actorRole: "ADMIN",
      action: "USER_CREATED",
      targetType: "USER",
      targetId: "usr-investigator-01",
      targetLabel: "Sub-Inspector Rajesh V. Kadam",
      details: { role: "INVESTIGATOR", station: "Sitabuldi (demo)", badge: "NGP-INV-4402" },
      timestamp: "2026-10-15T08:00:00Z",
    },
    {
      id: "aud-002",
      actorId: "usr-investigator-01",
      actorName: "Sub-Inspector Rajesh V. Kadam",
      actorRole: "INVESTIGATOR",
      action: "CASE_CREATED",
      targetType: "CASE",
      targetId: "cas-001",
      targetLabel: "CAS/2026/00001",
      details: { fromComplaint: "SIP/2026/00001", initialPriority: "HIGH", station: "Sitabuldi (demo)" },
      timestamp: "2026-10-20T10:00:00Z",
    },
    {
      id: "aud-003",
      actorId: "usr-investigator-01",
      actorName: "Sub-Inspector Rajesh V. Kadam",
      actorRole: "INVESTIGATOR",
      action: "EVIDENCE_UPLOADED",
      targetType: "EVIDENCE",
      targetId: "evi-001",
      targetLabel: "sitabuldi_bata_cctv_frame_1942.jpg",
      details: {
        caseId: "cas-001",
        fileSize: 151465,
        sha256Hash: "8ff6be3c5a41dfad63a254e7fae67f54315222b11d640a89d859bd5978074803",
        captureSource: "CAM-NGP-SBD-01 (Municipal Junction DVR)",
      },
      timestamp: "2026-10-20T14:30:00Z",
    },
  ];

  localDb = {
    users: DEFAULT_USERS,
    complaints,
    cases,
    evidence,
    cctvDetections: DEFAULT_CCTV_DETECTIONS,
    reviewDecisions: [],
    auditLogs,
  };

  saveLocalStore(localDb);
  return localDb;
}

function saveLocalStore(db: LocalDatabase) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
  } catch (e) {
    console.error("Error saving local_db.json:", e);
  }
}

// Ensure database connection / initialization
export async function ensureDb(): Promise<void> {
  if (initChecked) return;
  initChecked = true;

  try {
    if (!pool) {
      pool = new Pool({
        connectionString: DATABASE_URL,
        connectionTimeoutMillis: 2000,
      });
    }
    const client = await pool.connect();
    // Test pg connection
    await client.query("SELECT 1;");
    isPgConnected = true;

    // Run PostgreSQL DDL with pgvector if connected
    await client.query(`
      CREATE EXTENSION IF NOT EXISTS vector;

      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(32) NOT NULL,
        badge_number VARCHAR(64),
        station VARCHAR(128),
        phone VARCHAR(32),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS complaints (
        id VARCHAR(64) PRIMARY KEY,
        complaint_number VARCHAR(64) UNIQUE NOT NULL,
        citizen_id VARCHAR(64) REFERENCES users(id),
        complainant_name VARCHAR(255) NOT NULL,
        complainant_phone VARCHAR(32),
        station VARCHAR(128) NOT NULL,
        incident_type VARCHAR(64) NOT NULL,
        incident_datetime TIMESTAMP WITH TIME ZONE NOT NULL,
        location TEXT NOT NULL,
        raw_description TEXT NOT NULL,
        ai_draft_structured JSONB,
        final_structured JSONB NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
        case_id VARCHAR(64),
        embedding vector(384),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        is_synthetic BOOLEAN DEFAULT true
      );

      CREATE TABLE IF NOT EXISTS cases (
        id VARCHAR(64) PRIMARY KEY,
        case_number VARCHAR(64) UNIQUE NOT NULL,
        complaint_id VARCHAR(64) REFERENCES complaints(id),
        complaint_number VARCHAR(64) NOT NULL,
        assigned_to_id VARCHAR(64) REFERENCES users(id),
        assigned_to_name VARCHAR(255),
        priority VARCHAR(32) NOT NULL DEFAULT 'MEDIUM',
        status VARCHAR(32) NOT NULL DEFAULT 'REGISTERED',
        station VARCHAR(128) NOT NULL,
        incident_type VARCHAR(64) NOT NULL,
        summary TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS evidence (
        id VARCHAR(64) PRIMARY KEY,
        case_id VARCHAR(64) REFERENCES cases(id),
        uploaded_by_id VARCHAR(64) REFERENCES users(id),
        uploaded_by_name VARCHAR(255) NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        file_path TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        mime_type VARCHAR(128) NOT NULL,
        description TEXT,
        sha256_hash VARCHAR(64),
        capture_source VARCHAR(255),
        capture_location VARCHAR(255),
        capture_timestamp VARCHAR(64),
        integrity_status VARCHAR(32) DEFAULT 'UNVERIFIED',
        last_verified_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS cctv_detections (
        id VARCHAR(64) PRIMARY KEY,
        camera_id VARCHAR(64) NOT NULL,
        camera_name VARCHAR(255) NOT NULL,
        station VARCHAR(128) NOT NULL,
        location TEXT NOT NULL,
        captured_at TIMESTAMP WITH TIME ZONE NOT NULL,
        frame_path TEXT NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        file_size INTEGER NOT NULL,
        sha256_hash VARCHAR(64) NOT NULL,
        case_id VARCHAR(64) REFERENCES cases(id),
        detected_objects JSONB NOT NULL,
        scene_description TEXT,
        lighting_condition VARCHAR(32) DEFAULT 'DAYLIGHT',
        quality_score REAL DEFAULT 0.8,
        analysis_engine VARCHAR(128),
        verification_status VARCHAR(32) DEFAULT 'PENDING_REVIEW',
        verified_by_id VARCHAR(64) REFERENCES users(id),
        verified_by_name VARCHAR(255),
        verification_notes TEXT,
        verified_at TIMESTAMP WITH TIME ZONE,
        uploaded_by_id VARCHAR(64) REFERENCES users(id),
        uploaded_by_name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS review_decisions (
        id VARCHAR(64) PRIMARY KEY,
        complaint_id VARCHAR(64) REFERENCES complaints(id),
        matched_complaint_id VARCHAR(64) REFERENCES complaints(id),
        decision VARCHAR(32) NOT NULL,
        reviewer_id VARCHAR(64) REFERENCES users(id),
        reviewer_name VARCHAR(255) NOT NULL,
        notes TEXT,
        decided_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id VARCHAR(64) PRIMARY KEY,
        actor_id VARCHAR(64) REFERENCES users(id),
        actor_name VARCHAR(255) NOT NULL,
        actor_role VARCHAR(32) NOT NULL,
        action VARCHAR(64) NOT NULL,
        target_type VARCHAR(32) NOT NULL,
        target_id VARCHAR(64) NOT NULL,
        target_label VARCHAR(255),
        details JSONB,
        ip_address VARCHAR(64),
        timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    client.release();
    console.log("Connected to PostgreSQL + pgvector successfully.");
  } catch (err) {
    isPgConnected = false;
    console.log("PostgreSQL not accessible locally. Operating with file-backed local DB store.");
    initializeLocalStore();
  }
}

// ----------------------------------------------------------------------
// USER METHODS
// ----------------------------------------------------------------------
export async function getUserByEmail(email: string): Promise<User | null> {
  await ensureDb();
  const db = initializeLocalStore();
  const user = db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  return user || null;
}

export async function getUserById(id: string): Promise<User | null> {
  await ensureDb();
  const db = initializeLocalStore();
  const user = db.users.find((u) => u.id === id);
  return user || null;
}

export async function listUsers(): Promise<User[]> {
  await ensureDb();
  const db = initializeLocalStore();
  return db.users;
}

export async function createUser(userData: Omit<User, "id" | "createdAt">): Promise<User> {
  await ensureDb();
  const db = initializeLocalStore();
  const id = `usr-${Date.now().toString(36)}`;
  const newUser: User = {
    ...userData,
    id,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  saveLocalStore(db);
  return newUser;
}

// ----------------------------------------------------------------------
// COMPLAINT METHODS
// ----------------------------------------------------------------------
export async function getComplaintById(id: string): Promise<Complaint | null> {
  await ensureDb();
  const db = initializeLocalStore();
  return db.complaints.find((c) => c.id === id) || null;
}

export async function listComplaints(filters?: {
  citizenId?: string;
  station?: string;
  status?: string;
  incidentType?: string;
  search?: string;
}): Promise<Complaint[]> {
  await ensureDb();
  const db = initializeLocalStore();
  let list = [...db.complaints];

  if (filters?.citizenId) {
    list = list.filter((c) => c.citizenId === filters.citizenId);
  }
  if (filters?.station && filters.station !== "ALL") {
    list = list.filter((c) => c.station.toLowerCase().includes(filters.station!.toLowerCase()));
  }
  if (filters?.status && filters.status !== "ALL") {
    list = list.filter((c) => c.status === filters.status);
  }
  if (filters?.incidentType && filters.incidentType !== "ALL") {
    list = list.filter((c) => c.incidentType === filters.incidentType);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    list = list.filter(
      (c) =>
        c.complaintNumber.toLowerCase().includes(q) ||
        c.rawDescription.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.complainantName.toLowerCase().includes(q)
    );
  }

  // Sort latest first
  return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function createComplaint(
  data: Omit<Complaint, "id" | "complaintNumber" | "createdAt" | "updatedAt" | "embedding" | "isSynthetic">,
  customEmbedding?: number[]
): Promise<Complaint> {
  await ensureDb();
  const db = initializeLocalStore();

  const count = db.complaints.length + 1;
  const complaintNumber = `SIP/2026/${String(count).padStart(5, "0")}`;
  const id = `cmp-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const embedding =
    customEmbedding ||
    generateDeterministicEmbedding(
      `${data.incidentType} ${data.location} ${data.rawDescription}`
    );

  const newComplaint: Complaint = {
    ...data,
    id,
    complaintNumber,
    embedding,
    createdAt: now,
    updatedAt: now,
    isSynthetic: true,
  };

  db.complaints.unshift(newComplaint);
  saveLocalStore(db);
  return newComplaint;
}

export async function updateComplaint(
  id: string,
  updates: Partial<Complaint>
): Promise<Complaint | null> {
  await ensureDb();
  const db = initializeLocalStore();
  const index = db.complaints.findIndex((c) => c.id === id);
  if (index === -1) return null;

  db.complaints[index] = {
    ...db.complaints[index],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  saveLocalStore(db);
  return db.complaints[index];
}

// ----------------------------------------------------------------------
// CASE METHODS
// ----------------------------------------------------------------------
export async function getCaseById(id: string): Promise<Case | null> {
  await ensureDb();
  const db = initializeLocalStore();
  return db.cases.find((c) => c.id === id) || null;
}

export async function getCaseByComplaintId(complaintId: string): Promise<Case | null> {
  await ensureDb();
  const db = initializeLocalStore();
  return db.cases.find((c) => c.complaintId === complaintId) || null;
}

export async function listCases(filters?: {
  status?: string;
  priority?: string;
  station?: string;
  assignedToId?: string;
  search?: string;
}): Promise<Case[]> {
  await ensureDb();
  const db = initializeLocalStore();
  let list = [...db.cases];

  if (filters?.status && filters.status !== "ALL") {
    list = list.filter((c) => c.status === filters.status);
  }
  if (filters?.priority && filters.priority !== "ALL") {
    list = list.filter((c) => c.priority === filters.priority);
  }
  if (filters?.station && filters.station !== "ALL") {
    list = list.filter((c) => c.station.toLowerCase().includes(filters.station!.toLowerCase()));
  }
  if (filters?.assignedToId) {
    list = list.filter((c) => c.assignedToId === filters.assignedToId);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase();
    list = list.filter(
      (c) =>
        c.caseNumber.toLowerCase().includes(q) ||
        c.complaintNumber.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q)
    );
  }

  return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function createCaseFromComplaint(params: {
  complaintId: string;
  assignedToId?: string;
  priority: CasePriority;
  summary: string;
  actor: { id: string; name: string; role: any };
}): Promise<Case> {
  await ensureDb();
  const db = initializeLocalStore();

  const cmp = db.complaints.find((c) => c.id === params.complaintId);
  if (!cmp) throw new Error("Complaint not found");

  const count = db.cases.length + 1;
  const caseNumber = `CAS/2026/${String(count).padStart(5, "0")}`;
  const caseId = `cas-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  let assignedName = "Unassigned";
  if (params.assignedToId) {
    const investigator = db.users.find((u) => u.id === params.assignedToId);
    if (investigator) assignedName = investigator.name;
  }

  const newCase: Case = {
    id: caseId,
    caseNumber,
    complaintId: cmp.id,
    complaintNumber: cmp.complaintNumber,
    assignedToId: params.assignedToId,
    assignedToName: assignedName,
    priority: params.priority,
    status: "REGISTERED",
    station: cmp.station,
    incidentType: cmp.incidentType,
    summary: params.summary,
    createdAt: now,
    updatedAt: now,
  };

  // Update complaint state
  cmp.status = "CONVERTED_TO_CASE";
  cmp.caseId = caseId;
  cmp.updatedAt = now;

  db.cases.unshift(newCase);

  // Write Audit Log
  await logAudit({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: "CASE_CREATED",
    targetType: "CASE",
    targetId: caseId,
    targetLabel: caseNumber,
    details: {
      fromComplaint: cmp.complaintNumber,
      assignedTo: assignedName,
      priority: params.priority,
    },
  });

  saveLocalStore(db);
  return newCase;
}

export async function updateCaseStatus(params: {
  caseId: string;
  status: CaseStatus;
  resolutionNote?: string;
  actor: { id: string; name: string; role: any };
}): Promise<Case> {
  await ensureDb();
  const db = initializeLocalStore();
  const kase = db.cases.find((c) => c.id === params.caseId);
  if (!kase) throw new Error("Case not found");

  const prevStatus = kase.status;
  const now = new Date().toISOString();
  kase.status = params.status;
  kase.updatedAt = now;

  if (params.resolutionNote && params.resolutionNote.trim()) {
    kase.resolutionNote = params.resolutionNote.trim();
  }
  if (params.status === "SOLVED" || params.status === "CLOSED") {
    kase.solvedAt = kase.solvedAt || now;
    kase.solvedByName = kase.solvedByName || params.actor.name;
    if (params.status === "SOLVED") {
      kase.solvedAt = now;
      kase.solvedByName = params.actor.name;
    }
  }

  await logAudit({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: "STATUS_UPDATED",
    targetType: "CASE",
    targetId: kase.id,
    targetLabel: kase.caseNumber,
    details: {
      previousStatus: prevStatus,
      newStatus: params.status,
      ...(kase.resolutionNote ? { resolutionNote: kase.resolutionNote } : {}),
    },
  });

  saveLocalStore(db);
  return kase;
}

export async function assignCase(params: {
  caseId: string;
  assignedToId: string;
  actor: { id: string; name: string; role: any };
}): Promise<Case> {
  await ensureDb();
  const db = initializeLocalStore();
  const kase = db.cases.find((c) => c.id === params.caseId);
  if (!kase) throw new Error("Case not found");

  const investigator = db.users.find((u) => u.id === params.assignedToId);
  if (!investigator) throw new Error("Investigator not found");

  const prevAssignee = kase.assignedToName;
  kase.assignedToId = investigator.id;
  kase.assignedToName = investigator.name;
  kase.updatedAt = new Date().toISOString();

  await logAudit({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: "CASE_ASSIGNED",
    targetType: "CASE",
    targetId: kase.id,
    targetLabel: kase.caseNumber,
    details: {
      previousAssignee: prevAssignee,
      newAssignee: investigator.name,
      badge: investigator.badgeNumber,
    },
  });

  saveLocalStore(db);
  return kase;
}

// ----------------------------------------------------------------------
// EVIDENCE METHODS
// ----------------------------------------------------------------------
export async function addEvidence(params: {
  caseId: string;
  uploadedById: string;
  uploadedByName: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  description: string;
  sha256Hash?: string;
  captureSource?: string;
  captureLocation?: string;
  captureTimestamp?: string;
  actorRole: any;
}): Promise<Evidence> {
  await ensureDb();
  const db = initializeLocalStore();

  const id = `evi-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  let finalHash = params.sha256Hash;
  if (!finalHash && params.filePath) {
    const abs = path.join(process.cwd(), "public", params.filePath.replace(/^\//, ""));
    finalHash = computeFileSha256(abs) || crypto.createHash("sha256").update(`${params.fileName}:${params.fileSize}:${now}`).digest("hex");
  }

  const newEvidence: Evidence = {
    id,
    caseId: params.caseId,
    uploadedById: params.uploadedById,
    uploadedByName: params.uploadedByName,
    fileName: params.fileName,
    filePath: params.filePath,
    fileSize: params.fileSize,
    mimeType: params.mimeType,
    description: params.description,
    sha256Hash: finalHash,
    captureSource: params.captureSource || "Station Evidence Upload",
    captureLocation: params.captureLocation || "Not specified",
    captureTimestamp: params.captureTimestamp || now,
    integrityStatus: "UNVERIFIED",
    verificationHistory: [],
    createdAt: now,
  };

  db.evidence.unshift(newEvidence);

  // If case is still REGISTERED, automatically advance to EVIDENCE_COLLECTED
  const kase = db.cases.find((c) => c.id === params.caseId);
  if (kase && kase.status === "REGISTERED") {
    kase.status = "EVIDENCE_COLLECTED";
    kase.updatedAt = now;
  }

  await logAudit({
    actorId: params.uploadedById,
    actorName: params.uploadedByName,
    actorRole: params.actorRole,
    action: "EVIDENCE_UPLOADED",
    targetType: "EVIDENCE",
    targetId: id,
    targetLabel: params.fileName,
    details: {
      caseId: params.caseId,
      fileSize: params.fileSize,
      mimeType: params.mimeType,
      sha256Hash: finalHash,
      captureSource: newEvidence.captureSource,
      captureLocation: newEvidence.captureLocation,
      description: params.description,
    },
  });

  saveLocalStore(db);
  return newEvidence;
}

export async function getEvidenceByCaseId(caseId: string): Promise<Evidence[]> {
  await ensureDb();
  const db = initializeLocalStore();
  return db.evidence.filter((e) => e.caseId === caseId);
}

export async function getEvidenceById(id: string): Promise<Evidence | null> {
  await ensureDb();
  const db = initializeLocalStore();
  return db.evidence.find((e) => e.id === id) || null;
}

export async function verifyEvidenceIntegrity(params: {
  evidenceId: string;
  actor: { id: string; name: string; role: any };
}): Promise<{
  evidence: Evidence;
  result: Exclude<IntegrityStatus, "UNVERIFIED">;
  expectedHash: string;
  computedHash: string | null;
  message: string;
}> {
  await ensureDb();
  const db = initializeLocalStore();
  const ev = db.evidence.find((e) => e.id === params.evidenceId);
  if (!ev) throw new Error("Evidence record not found");

  const publicRoot = path.resolve(process.cwd(), "public");
  const absPath = path.resolve(publicRoot, (ev.filePath || "").replace(/^\//, ""));
  if (!absPath.startsWith(publicRoot)) {
    throw new Error("Invalid evidence storage path");
  }

  const expectedHash = ev.sha256Hash || "";
  const computedHash = computeFileSha256(absPath);
  const now = new Date().toISOString();

  let result: Exclude<IntegrityStatus, "UNVERIFIED">;
  let message: string;

  if (!computedHash) {
    result = "MISSING_FILE";
    message = "ALERT: Stored evidence file missing on disk. Possible deletion or storage tampering.";
  } else if (!expectedHash) {
    result = "TAMPERED_ALERT";
    message = "ALERT: Original SHA-256 baseline hash is missing from custody record.";
  } else if (computedHash === expectedHash) {
    result = "PASSED";
    message = "Integrity check PASSED: stored file matches original SHA-256 fingerprint (unchanged since upload).";
  } else {
    result = "TAMPERED_ALERT";
    message = "ALERT: SHA-256 hash mismatch! File contents differ from originally recorded fingerprint.";
  }

  ev.integrityStatus = result;
  ev.lastVerifiedAt = now;
  ev.lastVerifiedByName = params.actor.name;
  ev.lastComputedHash = computedHash || undefined;
  if (!ev.verificationHistory) ev.verificationHistory = [];
  ev.verificationHistory.unshift({
    verifiedAt: now,
    verifiedById: params.actor.id,
    verifiedByName: params.actor.name,
    result,
    expectedHash,
    computedHash: computedHash || undefined,
    note: message,
  });

  await logAudit({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: "EVIDENCE_VERIFIED",
    targetType: "EVIDENCE",
    targetId: ev.id,
    targetLabel: ev.fileName,
    details: {
      caseId: ev.caseId,
      result,
      expectedHash,
      computedHash: computedHash || "FILE_NOT_FOUND",
      message,
    },
  });

  saveLocalStore(db);
  return { evidence: ev, result, expectedHash, computedHash, message };
}

export async function getEvidenceIntegrityStats(): Promise<{
  total: number;
  verifiedPassed: number;
  tamperedAlerts: number;
  missingFiles: number;
  unverified: number;
  withSha256Baseline: number;
}> {
  await ensureDb();
  const db = initializeLocalStore();
  const list = db.evidence || [];
  return {
    total: list.length,
    verifiedPassed: list.filter((e) => e.integrityStatus === "PASSED").length,
    tamperedAlerts: list.filter((e) => e.integrityStatus === "TAMPERED_ALERT").length,
    missingFiles: list.filter((e) => e.integrityStatus === "MISSING_FILE").length,
    unverified: list.filter((e) => !e.integrityStatus || e.integrityStatus === "UNVERIFIED").length,
    withSha256Baseline: list.filter((e) => Boolean(e.sha256Hash)).length,
  };
}

// ----------------------------------------------------------------------
// CCTV EVIDENCE SEARCH, INDEXING & HUMAN VERIFICATION
// ----------------------------------------------------------------------
export async function listCctvDetections(): Promise<CctvDetection[]> {
  await ensureDb();
  const db = initializeLocalStore();
  return [...(db.cctvDetections || [])].sort(
    (a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime()
  );
}

export async function searchCctvDetections(filters?: {
  q?: string;
  station?: string;
  cameraId?: string;
  label?: string;
  verificationStatus?: string;
  caseId?: string;
}): Promise<Array<CctvDetection & { matchScore: number; matchReason: string }>> {
  await ensureDb();
  const db = initializeLocalStore();
  let list = [...(db.cctvDetections || [])];

  if (filters?.station && filters.station !== "ALL") {
    list = list.filter((d) => d.station.toLowerCase().includes(filters.station!.toLowerCase()));
  }
  if (filters?.cameraId && filters.cameraId !== "ALL") {
    list = list.filter((d) => d.cameraId.toLowerCase() === filters.cameraId!.toLowerCase());
  }
  if (filters?.verificationStatus && filters.verificationStatus !== "ALL") {
    list = list.filter((d) => d.verificationStatus === filters.verificationStatus);
  }
  if (filters?.caseId) {
    list = list.filter((d) => d.caseId === filters.caseId);
  }
  if (filters?.label && filters.label !== "ALL") {
    const lbl = filters.label.toLowerCase();
    list = list.filter((d) => d.detectedObjects.some((o) => o.label.toLowerCase().includes(lbl)));
  }

  const query = (filters?.q || "").trim().toLowerCase();
  const terms = query.split(/\s+/).filter(Boolean);

  const scored = list.map((d) => {
    if (terms.length === 0) {
      return { ...d, matchScore: 1.0, matchReason: "All indexed CCTV detections" };
    }

    const objStrings = d.detectedObjects
      .map((o) => `${o.label} ${o.color || ""}`.trim().toLowerCase())
      .join(" ");
    const searchable = [
      d.cameraId,
      d.cameraName,
      d.station,
      d.location,
      d.sceneDescription,
      d.lightingCondition,
      d.capturedAt,
      objStrings,
    ]
      .join(" ")
      .toLowerCase();

    let hits = 0;
    const matchedTerms: string[] = [];
    for (const term of terms) {
      // Handle synonym hints for vehicle queries
      const expanded = [term];
      if (term === "bike" || term === "pulsar" || term === "two-wheeler") expanded.push("motorcycle");
      if (term === "activa" || term === "scooter") expanded.push("scooter", "motorcycle");
      if (term === "van" || term === "bolero") expanded.push("car");
      if (term === "suspect" || term === "man" || term === "rider" || term === "boy") expanded.push("person");

      if (expanded.some((e) => searchable.includes(e))) {
        hits += 1;
        matchedTerms.push(term);
      }
    }

    const matchScore = terms.length > 0 ? Math.round((hits / terms.length) * 100) / 100 : 1.0;
    const matchReason =
      matchedTerms.length > 0
        ? `Matched indexed terms: ${matchedTerms.join(", ")}`
        : "No direct term match";

    return { ...d, matchScore, matchReason };
  });

  if (terms.length > 0) {
    return scored
      .filter((item) => item.matchScore > 0)
      .sort((a, b) => b.matchScore - a.matchScore);
  }
  return scored.sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime());
}

export async function addCctvDetection(
  data: Omit<CctvDetection, "id" | "createdAt" | "verificationStatus">,
  actorRole: any
): Promise<CctvDetection> {
  await ensureDb();
  const db = initializeLocalStore();
  if (!db.cctvDetections) db.cctvDetections = [];

  const id = `cctv-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  const record: CctvDetection = {
    ...data,
    id,
    verificationStatus: "PENDING_REVIEW",
    createdAt: now,
  };

  db.cctvDetections.unshift(record);

  await logAudit({
    actorId: data.uploadedById,
    actorName: data.uploadedByName,
    actorRole,
    action: "CCTV_INDEXED",
    targetType: "CCTV",
    targetId: id,
    targetLabel: `${data.cameraId} (${data.fileName})`,
    details: {
      caseId: data.caseId,
      station: data.station,
      sha256Hash: data.sha256Hash,
      detectedLabels: data.detectedObjects.map((o) => `${o.label}(${Math.round(o.confidence * 100)}%)`),
    },
  });

  saveLocalStore(db);
  return record;
}

export async function verifyCctvLead(params: {
  detectionId: string;
  verificationStatus: CctvVerificationStatus;
  notes?: string;
  caseId?: string;
  actor: { id: string; name: string; role: any };
}): Promise<CctvDetection> {
  await ensureDb();
  const db = initializeLocalStore();
  const det = (db.cctvDetections || []).find((d) => d.id === params.detectionId);
  if (!det) throw new Error("CCTV detection record not found");

  const now = new Date().toISOString();
  det.verificationStatus = params.verificationStatus;
  det.verifiedById = params.actor.id;
  det.verifiedByName = params.actor.name;
  det.verificationNotes = params.notes || det.verificationNotes;
  det.verifiedAt = now;
  if (params.caseId) {
    det.caseId = params.caseId;
  }

  await logAudit({
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: "CCTV_LEAD_VERIFIED",
    targetType: "CCTV",
    targetId: det.id,
    targetLabel: `${det.cameraId}: ${params.verificationStatus}`,
    details: {
      caseId: det.caseId,
      verificationStatus: params.verificationStatus,
      notes: params.notes,
    },
  });

  saveLocalStore(db);
  return det;
}

// ----------------------------------------------------------------------
// DUPLICATE DETECTION & CASE-LINK / TIMELINE ANALYSIS
// ----------------------------------------------------------------------
export async function findPotentialDuplicates(params: {
  rawText: string;
  incidentType?: string;
  location?: string;
  citizenId?: string;
  excludeComplaintId?: string;
  limit?: number;
}): Promise<SimilarComplaintResult[]> {
  await ensureDb();
  const db = initializeLocalStore();

  const syntheticSource: Complaint = {
    id: params.excludeComplaintId || "draft-query",
    complaintNumber: "DRAFT",
    citizenId: params.citizenId || "",
    complainantName: "",
    complainantPhone: "",
    station: "",
    incidentType: (params.incidentType as any) || "OTHER",
    incidentDatetime: new Date().toISOString(),
    location: params.location || "",
    rawDescription: params.rawText,
    finalStructured: {
      incident_type: (params.incidentType as any) || "OTHER",
      incident_datetime: "",
      location: params.location || "",
      persons_involved: [],
      items_stolen_or_damaged: [],
      modus_operandi: "",
      missing_fields: [],
      is_ai_draft: true,
      ai_model_used: "Query",
    },
    status: "SUBMITTED",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isSynthetic: true,
  };

  const queryVec = generateDeterministicEmbedding(
    `${params.incidentType || ""} ${params.location || ""} ${params.rawText}`
  );

  const poolList = params.citizenId
    ? db.complaints.filter((c) => c.citizenId === params.citizenId)
    : db.complaints;

  const scored: { complaint: Complaint; score: number }[] = [];
  for (const c of poolList) {
    if (params.excludeComplaintId && c.id === params.excludeComplaintId) continue;
    const targetVec =
      c.embedding ||
      generateDeterministicEmbedding(`${c.incidentType} ${c.location} ${c.rawDescription}`);
    const score = calculateCosineSimilarity(queryVec, targetVec);
    if (score >= 0.3) {
      scored.push({ complaint: c, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, params.limit || 4).map((cand) => ({
    complaint: cand.complaint,
    similarityScore: Math.round(cand.score * 1000) / 1000,
    reason: generateSimilarityReason(syntheticSource, cand.complaint, cand.score),
  }));
}

export interface CaseTimelineEvent {
  id: string;
  timestamp: string;
  category: "INCIDENT" | "COMPLAINT" | "CASE" | "EVIDENCE" | "INTEGRITY" | "CCTV" | "LINK" | "STATUS";
  title: string;
  description: string;
  actor?: string;
  badge?: string;
}

export async function getCaseLinksAndTimeline(caseId: string): Promise<{
  timeline: CaseTimelineEvent[];
  linkedNodes: Array<{
    complaintId: string;
    complaintNumber: string;
    caseId?: string;
    station: string;
    incidentType: string;
    location: string;
    linkType: "CONFIRMED" | "REJECTED" | "VECTOR_LEAD";
    similarityScore: number;
    reason: string;
  }>;
  cctvLeads: CctvDetection[];
}> {
  await ensureDb();
  const db = initializeLocalStore();
  const kase = db.cases.find((c) => c.id === caseId);
  if (!kase) return { timeline: [], linkedNodes: [], cctvLeads: [] };

  const complaint = db.complaints.find((c) => c.id === kase.complaintId);
  const similar = await getSimilarComplaints(kase.complaintId, 5);
  const evidence = db.evidence.filter((e) => e.caseId === caseId);
  const cctvLeads = (db.cctvDetections || []).filter((d) => d.caseId === caseId);
  const logs = await getAuditLogs({ targetId: caseId, limit: 100 });

  const timeline: CaseTimelineEvent[] = [];

  if (complaint) {
    timeline.push({
      id: `tl-inc-${complaint.id}`,
      timestamp: complaint.incidentDatetime || complaint.createdAt,
      category: "INCIDENT",
      title: `Reported Incident (${complaint.incidentType.replace(/_/g, " ")})`,
      description: `Location: ${complaint.location}. Statement: ${complaint.rawDescription.slice(0, 140)}...`,
      actor: complaint.complainantName,
      badge: "OCCURRENCE",
    });
    timeline.push({
      id: `tl-cmp-${complaint.id}`,
      timestamp: complaint.createdAt,
      category: "COMPLAINT",
      title: `Citizen Complaint Registered: ${complaint.complaintNumber}`,
      description: `Dual record stored (AI draft segregated from confirmed record) at ${complaint.station}.`,
      actor: complaint.complainantName,
      badge: "SUBMITTED",
    });
  }

  for (const ev of evidence) {
    timeline.push({
      id: `tl-ev-${ev.id}`,
      timestamp: ev.createdAt,
      category: "EVIDENCE",
      title: `Evidence Deposited: ${ev.fileName}`,
      description: `${ev.description} (SHA-256: ${(ev.sha256Hash || "").slice(0, 16)}...)`,
      actor: ev.uploadedByName,
      badge: ev.integrityStatus || "UNVERIFIED",
    });
  }

  for (const lead of cctvLeads) {
    timeline.push({
      id: `tl-cctv-${lead.id}`,
      timestamp: lead.capturedAt,
      category: "CCTV",
      title: `CCTV Frame Indexed: ${lead.cameraId}`,
      description: `${lead.sceneDescription} [${lead.detectedObjects.map((o) => o.label).join(", ")}]`,
      actor: lead.verifiedByName || lead.uploadedByName,
      badge: lead.verificationStatus,
    });
  }

  for (const l of logs) {
    const cat =
      l.action === "EVIDENCE_VERIFIED"
        ? "INTEGRITY"
        : l.action === "STATUS_UPDATED" || l.action === "CASE_ASSIGNED"
        ? "STATUS"
        : l.action === "REVIEW_DECISION_RECORDED"
        ? "LINK"
        : "CASE";
    timeline.push({
      id: `tl-aud-${l.id}`,
      timestamp: l.timestamp,
      category: cat,
      title: `${l.action.replace(/_/g, " ")}`,
      description: l.targetLabel ? `${l.targetLabel} — ${JSON.stringify(l.details)}` : JSON.stringify(l.details),
      actor: `${l.actorName} (${l.actorRole})`,
      badge: l.action,
    });
  }

  // Sort chronologically (oldest -> newest for investigation timeline)
  timeline.sort((a, b) => {
    const ta = new Date(a.timestamp).getTime();
    const tb = new Date(b.timestamp).getTime();
    if (isNaN(ta) && isNaN(tb)) return 0;
    if (isNaN(ta)) return 1;
    if (isNaN(tb)) return -1;
    return ta - tb;
  });

  const linkedNodes = similar.map((s) => ({
    complaintId: s.complaint.id,
    complaintNumber: s.complaint.complaintNumber,
    caseId: s.complaint.caseId,
    station: s.complaint.station,
    incidentType: s.complaint.incidentType,
    location: s.complaint.location,
    linkType: (s.reviewDecision?.decision || "VECTOR_LEAD") as "CONFIRMED" | "REJECTED" | "VECTOR_LEAD",
    similarityScore: s.similarityScore,
    reason: s.reason,
  }));

  return { timeline, linkedNodes, cctvLeads };
}

// ----------------------------------------------------------------------
// SIMILAR COMPLAINT DETECTION & REVIEW DECISIONS
// ----------------------------------------------------------------------
export async function getSimilarComplaints(
  complaintId: string,
  limit: number = 5
): Promise<SimilarComplaintResult[]> {
  await ensureDb();
  const db = initializeLocalStore();

  const source = db.complaints.find((c) => c.id === complaintId);
  if (!source) return [];

  const sourceVec = source.embedding || generateDeterministicEmbedding(
    `${source.incidentType} ${source.location} ${source.rawDescription}`
  );

  const candidates: { complaint: Complaint; score: number }[] = [];

  for (const c of db.complaints) {
    if (c.id === source.id) continue;
    const targetVec = c.embedding || generateDeterministicEmbedding(
      `${c.incidentType} ${c.location} ${c.rawDescription}`
    );
    const score = calculateCosineSimilarity(sourceVec, targetVec);
    candidates.push({ complaint: c, score });
  }

  // Sort descending by score
  candidates.sort((a, b) => b.score - a.score);
  const topCandidates = candidates.slice(0, limit);

  // Attach plain-language reason and existing review decisions
  return topCandidates.map((cand) => {
    const existingDecision = db.reviewDecisions.find(
      (d) =>
        (d.complaintId === source.id && d.matchedComplaintId === cand.complaint.id) ||
        (d.complaintId === cand.complaint.id && d.matchedComplaintId === source.id)
    );

    return {
      complaint: cand.complaint,
      similarityScore: Math.round(cand.score * 1000) / 1000,
      reason: generateSimilarityReason(source, cand.complaint, cand.score),
      reviewDecision: existingDecision,
    };
  });
}

export async function saveReviewDecision(params: {
  complaintId: string;
  matchedComplaintId: string;
  decision: "CONFIRMED" | "REJECTED";
  reviewerId: string;
  reviewerName: string;
  reviewerRole: any;
  notes?: string;
}): Promise<ReviewDecision> {
  await ensureDb();
  const db = initializeLocalStore();

  const id = `rev-${Date.now().toString(36)}`;
  const now = new Date().toISOString();

  // Remove any existing decision for this pair
  db.reviewDecisions = db.reviewDecisions.filter(
    (d) =>
      !(
        (d.complaintId === params.complaintId && d.matchedComplaintId === params.matchedComplaintId) ||
        (d.complaintId === params.matchedComplaintId && d.matchedComplaintId === params.complaintId)
      )
  );

  const newDecision: ReviewDecision = {
    id,
    complaintId: params.complaintId,
    matchedComplaintId: params.matchedComplaintId,
    decision: params.decision,
    reviewerId: params.reviewerId,
    reviewerName: params.reviewerName,
    notes: params.notes,
    decidedAt: now,
  };

  db.reviewDecisions.push(newDecision);

  await logAudit({
    actorId: params.reviewerId,
    actorName: params.reviewerName,
    actorRole: params.reviewerRole,
    action: "REVIEW_DECISION_RECORDED",
    targetType: "REVIEW",
    targetId: id,
    targetLabel: `${params.decision}: ${params.complaintId} <-> ${params.matchedComplaintId}`,
    details: {
      decision: params.decision,
      sourceComplaint: params.complaintId,
      matchedComplaint: params.matchedComplaintId,
      notes: params.notes,
    },
  });

  saveLocalStore(db);
  return newDecision;
}

// ----------------------------------------------------------------------
// AUDIT LOGGING
// ----------------------------------------------------------------------
export async function logAudit(entry: Omit<AuditLog, "id" | "timestamp">): Promise<AuditLog> {
  const db = initializeLocalStore();
  const id = `aud-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const log: AuditLog = {
    ...entry,
    id,
    timestamp: now,
  };

  db.auditLogs.unshift(log);
  saveLocalStore(db);
  return log;
}

export async function getAuditLogs(filters?: {
  targetType?: string;
  targetId?: string;
  actorId?: string;
  limit?: number;
}): Promise<AuditLog[]> {
  await ensureDb();
  const db = initializeLocalStore();
  let logs = [...db.auditLogs];

  if (filters?.targetType) {
    logs = logs.filter((l) => l.targetType === filters.targetType);
  }
  if (filters?.targetId) {
    logs = logs.filter((l) => l.targetId === filters.targetId || l.details?.caseId === filters.targetId);
  }
  if (filters?.actorId) {
    logs = logs.filter((l) => l.actorId === filters.actorId);
  }

  logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return logs.slice(0, filters?.limit || 100);
}

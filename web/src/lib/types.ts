/**
 * SIPIP Phase I Data Types and Schemas
 * Academic Prototype - Synthetic Data Only
 */

export type UserRole = "CITIZEN" | "INVESTIGATOR" | "ADMIN";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  badgeNumber?: string;
  station?: string;
  phone?: string;
  createdAt: string;
}

export type IncidentType =
  | "CHAIN_SNATCHING"
  | "VEHICLE_THEFT"
  | "MOBILE_THEFT"
  | "HOUSE_BREAK_IN"
  | "CYBER_FRAUD"
  | "ASSAULT"
  | "OTHER";

export type ComplaintStatus = "SUBMITTED" | "CONVERTED_TO_CASE" | "REJECTED";

export interface MissingFieldPrompt {
  field: string;
  label: string;
  prompt: string;
  priority: "HIGH" | "MEDIUM";
}

export interface StructuredDraft {
  incident_type: IncidentType;
  incident_datetime: string;
  location: string;
  persons_involved: string[];
  items_stolen_or_damaged: string[];
  modus_operandi: string;
  missing_fields: string[];
  missing_field_prompts?: MissingFieldPrompt[];
  detected_language?: string;
  is_ai_draft: boolean;
  ai_model_used: string;
}

export interface Complaint {
  id: string;
  complaintNumber: string; // e.g. "SIP/2026/00042"
  citizenId: string;
  complainantName: string;
  complainantPhone: string;
  station: string; // e.g. "Sitabuldi (demo)"
  incidentType: IncidentType;
  incidentDatetime: string;
  location: string;
  rawDescription: string;
  aiDraftStructured?: StructuredDraft;
  finalStructured: StructuredDraft;
  status: ComplaintStatus;
  caseId?: string;
  linkedCaseNumber?: string;
  linkedCaseStatus?: CaseStatus;
  linkedCaseResolutionNote?: string;
  linkedCaseSolvedAt?: string;
  linkedCaseSolvedByName?: string;
  embedding?: number[];
  createdAt: string;
  updatedAt: string;
  isSynthetic: boolean;
}

export type CaseStatus =
  | "REGISTERED"
  | "UNDER_INVESTIGATION"
  | "EVIDENCE_COLLECTED"
  | "CHARGESHEET_FILED"
  | "SOLVED"
  | "CLOSED";

export type CasePriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface Case {
  id: string;
  caseNumber: string; // e.g. "CAS/2026/00018"
  complaintId: string;
  complaintNumber: string;
  assignedToId?: string;
  assignedToName?: string;
  priority: CasePriority;
  status: CaseStatus;
  station: string;
  incidentType: IncidentType;
  summary: string;
  resolutionNote?: string;
  solvedAt?: string;
  solvedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export type IntegrityStatus = "UNVERIFIED" | "PASSED" | "TAMPERED_ALERT" | "MISSING_FILE";

export interface EvidenceVerificationRecord {
  verifiedAt: string;
  verifiedById: string;
  verifiedByName: string;
  result: Exclude<IntegrityStatus, "UNVERIFIED">;
  expectedHash: string;
  computedHash?: string;
  note?: string;
}

export interface Evidence {
  id: string;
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
  integrityStatus?: IntegrityStatus;
  lastVerifiedAt?: string;
  lastVerifiedByName?: string;
  lastComputedHash?: string;
  verificationHistory?: EvidenceVerificationRecord[];
  createdAt: string;
}

export interface CctvDetectedObject {
  label: string;
  confidence: number;
  color?: string;
  bbox: [number, number, number, number]; // [x, y, width, height] in normalized 0-100 percentages
}

export type CctvVerificationStatus = "PENDING_REVIEW" | "VERIFIED_LEAD" | "DISMISSED";

export interface CctvDetection {
  id: string;
  cameraId: string;
  cameraName: string;
  station: string;
  location: string;
  capturedAt: string;
  framePath: string;
  thumbnailPath?: string;
  mediaType?: "image" | "video";
  fileName: string;
  fileSize: number;
  sha256Hash: string;
  caseId?: string;
  detectedObjects: CctvDetectedObject[];
  sceneDescription: string;
  lightingCondition: "DAYLIGHT" | "LOW_LIGHT" | "NIGHT_IR";
  qualityScore: number;
  analysisEngine: string;
  verificationStatus: CctvVerificationStatus;
  verifiedById?: string;
  verifiedByName?: string;
  verificationNotes?: string;
  verifiedAt?: string;
  uploadedById: string;
  uploadedByName: string;
  createdAt: string;
}

export interface ComplaintAiSummary {
  headline: string;
  keyFacts: string[];
  timeline: string;
  suspectProfile: string;
  propertyAndLoss: string;
  recommendedSteps: string[];
  isAiGenerated: boolean;
  modelUsed: string;
  generatedAt: string;
}

export type DecisionType = "CONFIRMED" | "REJECTED";

export interface ReviewDecision {
  id: string;
  complaintId: string;
  matchedComplaintId: string;
  decision: DecisionType;
  reviewerId: string;
  reviewerName: string;
  notes?: string;
  decidedAt: string;
}

export interface SimilarComplaintResult {
  complaint: Complaint;
  similarityScore: number; // 0.0 - 1.0
  reason: string; // plain-language reason
  reviewDecision?: ReviewDecision;
}

export type AuditAction =
  | "COMPLAINT_CREATED"
  | "CASE_CREATED"
  | "CASE_ASSIGNED"
  | "STATUS_UPDATED"
  | "EVIDENCE_UPLOADED"
  | "EVIDENCE_VERIFIED"
  | "CCTV_INDEXED"
  | "CCTV_LEAD_VERIFIED"
  | "AI_SUMMARY_GENERATED"
  | "CHAT_QUERY"
  | "CHAT_ACCESS_DENIED"
  | "REVIEW_DECISION_RECORDED"
  | "USER_CREATED";

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  targetType: "COMPLAINT" | "CASE" | "EVIDENCE" | "CCTV" | "REVIEW" | "USER" | "CHAT";
  targetId: string;
  targetLabel?: string;
  details: Record<string, any>;
  ipAddress?: string;
  timestamp: string;
}

export interface ChatCitation {
  label: string;
  href: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: ChatCitation[];
  rbacBlocked?: boolean;
  intent?: string;
  modelUsed?: string;
  timestamp: string;
}

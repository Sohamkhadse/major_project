/**
 * SIPIP Intelligent Role-Aware Chatbot Engine
 * Strictly enforces RBAC on the server BEFORE retrieving database records.
 * Supports multi-turn context resolution, live RAG grounding, and offline resilience.
 */

import { UserRole, ChatCitation } from "./types";
import {
  listComplaints,
  listCases,
  listCctvDetections,
  searchCctvDetections,
  getCaseById,
  getComplaintById,
  getEvidenceByCaseId,
  getSimilarComplaints,
  getEvidenceIntegrityStats,
  getAuditLogs,
  listUsers,
  findPotentialDuplicates,
  logAudit,
} from "./db";
import { buildCrimeHeatmap } from "./crime-geo";
import { extractComplaintDraft } from "./ai-client";
import { runLocalBenchmark } from "./benchmark-evaluator";

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";

export type ChatIntent =
  | "USER_ROSTER"
  | "AUDIT_TRAIL"
  | "CRIME_HEATMAP"
  | "CCTV_SEARCH"
  | "CASE_DETAIL"
  | "EVIDENCE_INTEGRITY"
  | "SIMILAR_SEARCH"
  | "COMPLAINT_DRAFT"
  | "MY_COMPLAINTS"
  | "EVALUATION"
  | "GENERAL_GUIDE";

export function detectChatIntent(message: string, history: Array<{ role: string; content: string }> = []): ChatIntent {
  const q = message.toLowerCase();

  if (/\b(users?|accounts?|emails?|roster|create user|register.*officer|admin.*user|personnel|staff list|badges?)\b/i.test(q)) {
    return "USER_ROSTER";
  }
  if (/\b(audit|audit log|audit trail|forensic log|who accessed|system logs?)\b/i.test(q)) {
    return "AUDIT_TRAIL";
  }
  if (/\b(heat\s*map|hotspot|crime\s*rate|most crime|highest crime|area.*crime|which area|map)\b/i.test(q)) {
    return "CRIME_HEATMAP";
  }
  if (/\b(cctv|camera|footage|video|clip|cam-ngp|helmet|pulsar|activa|scooter|van)\b/i.test(q) && !/\b(draft|file|my complaint|chori ho|snatched)\b/i.test(q)) {
    return "CCTV_SEARCH";
  }
  if (/\b(sha-?256|tamper|integrity|hash|custody|evidence.*verify|verify.*evidence)\b/i.test(q)) {
    return "EVIDENCE_INTEGRITY";
  }
  if (/\b(cas\/2026\/\d+|cas-\d+|case\s*dossier|case\s*details|(?:all|active|show|police|station)\s+[\w\s]{0,20}cases?|cases?\s+in\b)\b/i.test(q)) {
    return "CASE_DETAIL";
  }
  if (/\b(similar|duplicate|series|cluster|linked|gang|other\s*citizens?|all\s*complaints)\b/i.test(q)) {
    return "SIMILAR_SEARCH";
  }
  if (/\b(evaluation|benchmark|precision|recall|fpr|tf-?idf|accuracy|metrics)\b/i.test(q)) {
    return "EVALUATION";
  }
  if (/\b(my complaint|status of my|my filed|my report|sip\/2026\/\d+)\b/i.test(q)) {
    return "MY_COMPLAINTS";
  }
  if (
    /\b(draft|structure|extract|hinglish|marathi|hindi|snatched|chori|chheen|stolen|fraud|साखळी|चोरी)\b/i.test(q) &&
    message.trim().length >= 25
  ) {
    return "COMPLAINT_DRAFT";
  }

  // Multi-turn follow-up resolution from conversation history
  if (/\b(that case|it|its|more details|evidence|timeline|follow.?up)\b/i.test(q) && history.length > 0) {
    const recentText = history.slice(-4).map((h) => h.content).join(" ");
    if (/CAS\/2026\/\d+|cas-\d+/i.test(recentText)) return "CASE_DETAIL";
    if (/CCTV|CAM-NGP/i.test(recentText)) return "CCTV_SEARCH";
    if (/hotspot|heat\s*map|Sitabuldi/i.test(recentText)) return "CRIME_HEATMAP";
  }

  return "GENERAL_GUIDE";
}

function extractCaseOrComplaintRef(text: string): { caseRef?: string; complaintRef?: string } {
  const caseMatch = text.match(/\b(CAS\/2026\/\d+|cas-\w+)\b/i);
  const cmpMatch = text.match(/\b(SIP\/2026\/\d+|cmp-\w+)\b/i);
  return {
    caseRef: caseMatch ? caseMatch[1] : undefined,
    complaintRef: cmpMatch ? cmpMatch[1] : undefined,
  };
}

function localSynthesizeReply(params: {
  intent: ChatIntent;
  role: UserRole;
  userName: string;
  groundedContext: Record<string, any>;
  blockedNotice?: string;
}): { reply: string; modelUsed: string; rbacBlocked: boolean } {
  const { intent, role, userName, groundedContext, blockedNotice } = params;
  if (blockedNotice) {
    return {
      reply: blockedNotice,
      modelUsed: `SIPIP RBAC Policy Guard (${role})`,
      rbacBlocked: true,
    };
  }

  const lines: string[] = [];

  if (intent === "CRIME_HEATMAP" && groundedContext.heatmap) {
    const hm = groundedContext.heatmap;
    lines.push(`**Spatial Crime-Rate Analysis (${hm.totalComplaints} mapped incidents):**`);
    if (hm.topStation) {
      lines.push(
        `• **Highest-Crime Station:** ${hm.topStation.station} with **${hm.topStation.count} complaints** (${hm.topStation.sharePct}%), led by \`${hm.topStation.dominantCrime}\`.`
      );
    }
    if (hm.topZone) {
      lines.push(
        `• **Peak Micro-Hotspot:** ${hm.topZone.name} (${hm.topZone.count} incidents, Risk: \`${hm.topZone.riskLevel}\`).`
      );
    }
    const topStations = (hm.stations || []).slice(0, 4).map((s: any) => `${s.station.replace(" (demo)", "")} (${s.count})`);
    if (topStations.length) lines.push(`• **Station Ranking:** ${topStations.join(", ")}.`);
  } else if (intent === "CCTV_SEARCH" && groundedContext.cctvMatches) {
    const hits = groundedContext.cctvMatches;
    if (hits.length === 0) {
      lines.push("No indexed CCTV frames matched that query. Try terms like `motorcycle`, `scooter`, `car`, `helmet`, `Sitabuldi`, or `Itwari`.");
    } else {
      lines.push(`**CCTV Computer Vision Leads (${hits.length} match(es)):**`);
      for (const h of hits.slice(0, 4)) {
        const objs = (h.detectedObjects || [])
          .map((o: any) => `${o.color ? o.color + " " : ""}${o.label} (${Math.round(o.confidence * 100)}%)`)
          .join(", ");
        lines.push(`• **${h.cameraId}** (${h.station}) — ${h.location} | \`${h.verificationStatus}\` | ${objs}`);
      }
      lines.push("_CV detections are investigative leads only; officer review is mandatory._");
    }
  } else if (intent === "CASE_DETAIL" && groundedContext.caseDetail) {
    const { case: k, evidence, similarComplaints } = groundedContext.caseDetail;
    lines.push(`**Dossier Briefing — ${k.caseNumber}** (\`${k.status}\`, Priority: \`${k.priority}\`):`);
    lines.push(`• **Station & IO:** ${k.station} | ${k.assignedToName || "Unassigned"}`);
    lines.push(`• **Objective:** ${k.summary}`);
    if (evidence?.length) {
      const passed = evidence.filter((e: any) => e.integrityStatus === "PASSED").length;
      lines.push(`• **Evidence Locker:** ${evidence.length} item(s) (${passed} SHA-256 verified PASSED).`);
    }
    if (similarComplaints?.length) {
      const top = similarComplaints[0];
      lines.push(`• **Top Semantic Lead:** ${top.complaint.complaintNumber} (${Math.round(top.similarityScore * 100)}%) — ${top.reason}`);
    }
  } else if (intent === "EVIDENCE_INTEGRITY" && groundedContext.integrityStats) {
    const st = groundedContext.integrityStats;
    lines.push("**Cryptographic Evidence Integrity Audit (SHA-256):**");
    lines.push(`• **Total Deposited Files:** ${st.total} (${st.withSha256Baseline} with SHA-256 baseline).`);
    lines.push(`• **Status:** ${st.verifiedPassed} PASSED, ${st.tamperedAlerts} TAMPERED_ALERT, ${st.missingFiles} MISSING_FILE, ${st.unverified} unverified.`);
  } else if (intent === "COMPLAINT_DRAFT" && groundedContext.extractedDraft) {
    const d = groundedContext.extractedDraft;
    lines.push(`**Smart Complaint Draft Preview (\`${d.detected_language || "Auto"}\`):**`);
    lines.push(`• **Incident Type:** \`${d.incident_type}\` | **Location:** ${d.location} | **Time:** ${d.incident_datetime}`);
    lines.push(`• **Items:** ${(d.items_stolen_or_damaged || []).join(", ")}`);
    if (d.missing_fields?.length) lines.push(`• **Missing Fields:** ${d.missing_fields.join("; ")}`);
    lines.push("_Preliminary AI draft only. Confirm particulars in the filing form before submitting._");
  } else if (intent === "MY_COMPLAINTS" && groundedContext.ownComplaints) {
    const cmps = groundedContext.ownComplaints;
    if (!cmps.length) {
      lines.push(`No complaints registered under your account (${userName}) yet.`);
    } else {
      lines.push(`**Your Filed Complaints (${cmps.length} record(s)):**`);
      for (const c of cmps.slice(0, 5)) {
        const caseTag = c.linkedCaseStatus
          ? ` → Case \`${c.linkedCaseNumber || c.caseId}\`: **${c.linkedCaseStatus}**`
          : "";
        const resNote = c.linkedCaseResolutionNote
          ? ` — _${c.linkedCaseResolutionNote}_`
          : "";
        lines.push(`• **${c.complaintNumber}** — \`${c.incidentType}\` at ${c.location} | \`${c.status}\`${caseTag}${resNote}`);
      }
    }
  } else if (intent === "AUDIT_TRAIL" && groundedContext.auditLogs) {
    const logs = groundedContext.auditLogs;
    lines.push(`**Forensic Audit Ledger (latest ${logs.length} event(s)):**`);
    for (const l of logs.slice(0, 5)) {
      lines.push(`• \`${l.action}\` by **${l.actorName}** (${l.actorRole}) on \`${l.targetLabel || l.targetId}\``);
    }
  } else if (intent === "USER_ROSTER" && groundedContext.users) {
    const users = groundedContext.users;
    lines.push(`**Departmental & Citizen Accounts (${users.length} total):**`);
    for (const u of users.slice(0, 6)) {
      lines.push(`• **${u.name}** (\`${u.role}\`) — ${u.station || "Central"}`);
    }
  } else if (intent === "EVALUATION" && groundedContext.evaluation) {
    const ev = groundedContext.evaluation;
    const tf = ev.metrics.keywordBaseline;
    const emb = ev.metrics.vectorEmbeddings;
    lines.push("**Empirical Evaluation Metrics:**");
    lines.push(`• **TF-IDF Baseline:** P@5 ${(tf.precisionAt5 * 100).toFixed(1)}%, R@5 ${(tf.recallAt5 * 100).toFixed(1)}%, FPR ${(tf.falsePositiveRate * 100).toFixed(2)}%`);
    lines.push(`• **Dense Embeddings:** P@5 ${(emb.precisionAt5 * 100).toFixed(1)}%, R@5 ${(emb.recallAt5 * 100).toFixed(1)}%, FPR ${(emb.falsePositiveRate * 100).toFixed(2)}%`);
    if (ev.extractionEvaluation) {
      lines.push(`• **Missing-Field Recall:** ${(ev.extractionEvaluation.missingFieldRecall * 100).toFixed(1)}%`);
    }
  } else if (intent === "SIMILAR_SEARCH" && groundedContext.similarMatches) {
    const matches = groundedContext.similarMatches;
    lines.push(`**Similar Complaints Across Stations (${matches.length} candidate(s)):**`);
    for (const m of matches.slice(0, 4)) {
      lines.push(`• **${m.complaint.complaintNumber}** (\`${m.complaint.incidentType}\`) — **${Math.round(m.similarityScore * 100)}%**: ${m.reason}`);
    }
  } else {
    const ov = groundedContext.overview || {};
    if (role === "CITIZEN") {
      lines.push(`Hello **${userName}** (**CITIZEN** clearance). I can track your **${ov.ownComplaintCount || 0} filed complaint(s)**, structure English/Hinglish/Hindi/Marathi narratives, and highlight missing information.`);
    } else if (role === "INVESTIGATOR") {
      lines.push(`Ready, **${userName}** (**INVESTIGATOR** clearance). Tracking **${ov.totalCases || 0} cases**, **${ov.totalComplaints || 0} complaints**, and **${ov.totalCctv || 0} CCTV detections**. Ask about crime hotspots, CCTV leads, case dossiers, similarity clusters, or SHA-256 integrity.`);
    } else {
      lines.push(`Command mode active for **${userName}** (**ADMIN** clearance). Full access enabled across **${ov.totalCases || 0} cases**, **${ov.totalComplaints || 0} complaints**, **${ov.totalCctv || 0} CCTV leads**, **${ov.totalUsers || 0} users**, and the system audit trail.`);
    }
  }

  return {
    reply: lines.join("\n"),
    modelUsed: `SIPIP Role-Scoped Engine (Local Fallback, ${role})`,
    rbacBlocked: false,
  };
}

export async function processRoleAwareChat(params: {
  message: string;
  history: Array<{ role: string; content: string }>;
  user: { userId: string; name: string; role: UserRole; station?: string };
}): Promise<{
  reply: string;
  citations: ChatCitation[];
  rbacBlocked: boolean;
  intent: ChatIntent;
  modelUsed: string;
}> {
  const { message, history, user } = params;
  const intent = detectChatIntent(message, history);
  const role = user.role;

  let blockedNotice: string | undefined;
  const groundedContext: Record<string, any> = {};
  const citations: ChatCitation[] = [];

  // ------------------------------------------------------------------
  // 1. STRICT SERVER-SIDE RBAC ENFORCEMENT
  // ------------------------------------------------------------------
  if (role === "CITIZEN") {
    const citizenForbidden: ChatIntent[] = [
      "USER_ROSTER",
      "AUDIT_TRAIL",
      "EVALUATION",
      "CCTV_SEARCH",
      "CASE_DETAIL",
      "EVIDENCE_INTEGRITY",
      "SIMILAR_SEARCH",
    ];
    if (citizenForbidden.includes(intent)) {
      blockedNotice =
        `[403 RBAC — CITIZEN CLEARANCE]\nAccess denied: Your account (**${user.name}**, role \`CITIZEN\`) is not authorized to query police case dossiers, CCTV surveillance feeds, other citizens' complaints, evaluation metrics, user rosters, or forensic audit logs.\n\n**Permitted Citizen Actions:**\n• Check the status of your own submitted complaints\n• Draft and structure a new complaint (English, Hinglish, Hindi, or Marathi)\n• View public Crime Hotspot Map zones and Police News advisories`;
      citations.push(
        { label: "My Submitted Records", href: "/citizen/my-complaints" },
        { label: "Crime Hotspot Map", href: "/citizen/crime-map" },
        { label: "Police News & Alerts", href: "/citizen/news" }
      );
    }
  } else if (role === "INVESTIGATOR") {
    if (intent === "USER_ROSTER") {
      blockedNotice =
        `[403 RBAC — ADMIN CLEARANCE REQUIRED]\nAccess denied: User credential provisioning and departmental account rosters are restricted strictly to **ADMIN** (ACP / HQ) personnel. Your current clearance is \`INVESTIGATOR\`.`;
      citations.push({ label: "Active Case Dossiers", href: "/investigator/cases" });
    } else if (intent === "AUDIT_TRAIL" || intent === "EVALUATION") {
      blockedNotice =
        `[403 RBAC — ADMIN CLEARANCE REQUIRED]\nAccess denied: Departmental Intelligence & Evaluation Metrics and the Central System Audit Ledger are restricted to **ADMIN** personnel. Your current clearance is \`INVESTIGATOR\`.`;
      citations.push({ label: "Active Case Dossiers", href: "/investigator/cases" });
    }
  }

  // Log denied attempts for forensic accountability
  if (blockedNotice) {
    await logAudit({
      actorId: user.userId,
      actorName: user.name,
      actorRole: user.role,
      action: "CHAT_ACCESS_DENIED",
      targetType: "CHAT",
      targetId: `chat-${Date.now().toString(36)}`,
      targetLabel: `Blocked ${intent} for ${role}`,
      details: { intent, role, queryPreview: message.slice(0, 80) },
    });

    return {
      reply: blockedNotice,
      citations,
      rbacBlocked: true,
      intent,
      modelUsed: `SIPIP RBAC Policy Guard (${role})`,
    };
  }

  // ------------------------------------------------------------------
  // 2. ROLE-SCOPED LIVE DATA RETRIEVAL (RAG GROUNDING)
  // ------------------------------------------------------------------
  if (intent === "CRIME_HEATMAP") {
    const [complaints, cases, cctv] = await Promise.all([
      listComplaints(),
      listCases(),
      listCctvDetections(),
    ]);
    let typeFilter = "ALL";
    if (/chain|snatch/i.test(message)) typeFilter = "CHAIN_SNATCHING";
    else if (/vehicle|bike|activa|pulsar/i.test(message)) typeFilter = "VEHICLE_THEFT";
    else if (/mobile|phone/i.test(message)) typeFilter = "MOBILE_THEFT";
    else if (/burglary|house|break/i.test(message)) typeFilter = "HOUSE_BREAK_IN";
    else if (/cyber|fraud|apk/i.test(message)) typeFilter = "CYBER_FRAUD";
    else if (/assault/i.test(message)) typeFilter = "ASSAULT";

    const hm = buildCrimeHeatmap({
      complaints,
      cases,
      cctvDetections: cctv,
      incidentTypeFilter: typeFilter,
    });
    groundedContext.heatmap = {
      totalComplaints: hm.totalComplaints,
      totalCases: hm.totalCases,
      topStation: hm.topStation,
      topZone: hm.topZone,
      stations: hm.stations,
    };
    citations.push({
      label: "Open GIS Crime Heat Map",
      href: role === "CITIZEN" ? "/citizen/crime-map" : "/investigator/crime-map",
    });
  } else if (intent === "CCTV_SEARCH") {
    // Strip filler words for cleaner keyword retrieval
    const cleaned = message
      .toLowerCase()
      .replace(/\b(search|find|show|cctv|footage|video|clips?|frames?|in|for|the|any|leads?|with)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const hits = await searchCctvDetections({ q: cleaned || undefined });
    groundedContext.cctvMatches = hits.slice(0, 5);
    citations.push({ label: "Open CCTV Evidence Console", href: "/investigator/cctv-search" });
  } else if (intent === "CASE_DETAIL") {
    const allCases = await listCases();
    const combinedText = `${message} ${history.slice(-3).map((h) => h.content).join(" ")}`;
    const { caseRef } = extractCaseOrComplaintRef(combinedText);
    const targetCase =
      (caseRef
        ? allCases.find(
            (c) =>
              c.caseNumber.toLowerCase() === caseRef.toLowerCase() ||
              c.id.toLowerCase() === caseRef.toLowerCase()
          )
        : null) || allCases[0];

    if (targetCase) {
      const [caseRecord, evidence, similar] = await Promise.all([
        getCaseById(targetCase.id),
        getEvidenceByCaseId(targetCase.id),
        getSimilarComplaints(targetCase.complaintId, 3),
      ]);
      groundedContext.caseDetail = {
        case: caseRecord,
        evidence,
        similarComplaints: similar,
      };
      citations.push({
        label: `Open ${targetCase.caseNumber}`,
        href: `/investigator/cases/${targetCase.id}`,
      });
    }
  } else if (intent === "EVIDENCE_INTEGRITY") {
    groundedContext.integrityStats = await getEvidenceIntegrityStats();
    citations.push(
      { label: "Active Case Dossiers", href: "/investigator/cases" },
      ...(role === "ADMIN"
        ? [{ label: "Evaluation & Audit Metrics", href: "/evaluation" }]
        : [])
    );
  } else if (intent === "COMPLAINT_DRAFT") {
    const draft = await extractComplaintDraft(message);
    groundedContext.extractedDraft = draft;
    citations.push({ label: "Open Smart Complaint Assistant", href: "/citizen/file-complaint" });
  } else if (intent === "MY_COMPLAINTS") {
    const [own, allCases] = await Promise.all([
      listComplaints({ citizenId: user.userId }),
      listCases(),
    ]);
    const caseById = new Map(allCases.map((k) => [k.id, k]));
    groundedContext.ownComplaints = own.slice(0, 6).map((c) => {
      const k = c.caseId ? caseById.get(c.caseId) : undefined;
      return {
        ...c,
        linkedCaseNumber: k?.caseNumber,
        linkedCaseStatus: k?.status,
        linkedCaseResolutionNote: k?.resolutionNote,
      };
    });
    citations.push({ label: "View My Submitted Records", href: "/citizen/my-complaints" });
  } else if (intent === "AUDIT_TRAIL") {
    groundedContext.auditLogs = await getAuditLogs({ limit: 15 });
    citations.push({ label: "Open System Audit Ledger", href: "/admin/audit" });
  } else if (intent === "USER_ROSTER") {
    const users = await listUsers();
    groundedContext.users = users.map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      badgeNumber: u.badgeNumber,
      station: u.station,
    }));
    citations.push({ label: "Open User Management", href: "/admin/users" });
  } else if (intent === "EVALUATION") {
    groundedContext.evaluation = runLocalBenchmark();
    citations.push({ label: "Open Evaluation & Metrics", href: "/evaluation" });
  } else if (intent === "SIMILAR_SEARCH") {
    const matches = await findPotentialDuplicates({ rawText: message, limit: 4 });
    groundedContext.similarMatches = matches;
    citations.push({ label: "Inspect Incoming Complaints", href: "/investigator/complaints" });
  } else {
    if (role === "CITIZEN") {
      const own = await listComplaints({ citizenId: user.userId });
      groundedContext.overview = { ownComplaintCount: own.length };
      citations.push(
        { label: "Draft & File Complaint", href: "/citizen/file-complaint" },
        { label: "My Submitted Records", href: "/citizen/my-complaints" },
        { label: "Crime Hotspot Map", href: "/citizen/crime-map" },
        { label: "Police News & Alerts", href: "/citizen/news" }
      );
    } else {
      const [cmps, cases, cctv, users] = await Promise.all([
        listComplaints(),
        listCases(),
        listCctvDetections(),
        role === "ADMIN" ? listUsers() : Promise.resolve([]),
      ]);
      groundedContext.overview = {
        totalComplaints: cmps.length,
        totalCases: cases.length,
        totalCctv: cctv.length,
        totalUsers: users.length,
      };
      citations.push(
        { label: "GIS Crime Heat Map", href: "/investigator/crime-map" },
        { label: "CCTV Evidence Search", href: "/investigator/cctv-search" },
        { label: "Active Case Dossiers", href: "/investigator/cases" }
      );
    }
  }

  // ------------------------------------------------------------------
  // 3. SYNTHESIZE INTELLIGENT RESPONSE (FastAPI / Gemini + Offline Fallback)
  // ------------------------------------------------------------------
  let replyText = "";
  let modelUsed = "";
  let rbacBlocked = false;

  try {
    const res = await fetch(`${AI_SERVICE_URL}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        history: history.slice(-6),
        role,
        user_name: user.name,
        intent,
        grounded_context: groundedContext,
        blocked_notice: blockedNotice || null,
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const data = await res.json();
      replyText = data.reply;
      modelUsed = data.model_used;
      rbacBlocked = Boolean(data.rbac_blocked);
    }
  } catch {
    // Fallback below
  }

  if (!replyText) {
    const local = localSynthesizeReply({
      intent,
      role,
      userName: user.name,
      groundedContext,
      blockedNotice,
    });
    replyText = local.reply;
    modelUsed = local.modelUsed;
    rbacBlocked = local.rbacBlocked;
  }

  await logAudit({
    actorId: user.userId,
    actorName: user.name,
    actorRole: user.role,
    action: "CHAT_QUERY",
    targetType: "CHAT",
    targetId: `chat-${Date.now().toString(36)}`,
    targetLabel: `${intent} (${role})`,
    details: { intent, modelUsed },
  });

  return {
    reply: replyText,
    citations,
    rbacBlocked,
    intent,
    modelUsed,
  };
}

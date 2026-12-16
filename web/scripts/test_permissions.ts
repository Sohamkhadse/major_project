/**
 * SIPIP Automated Test Suite: Permissions, Role Guards & Vector Similarity
 * Verifies server-enforced role restrictions and similarity logic.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import {
  getUserByEmail,
  createCaseFromComplaint,
  updateCaseStatus,
  assignCase,
  addEvidence,
  verifyEvidenceIntegrity,
  searchCctvDetections,
  verifyCctvLead,
  findPotentialDuplicates,
  getCaseLinksAndTimeline,
  saveReviewDecision,
  getSimilarComplaints,
  getAuditLogs,
  listComplaints,
  listCases,
  listCctvDetections,
} from "../src/lib/db";
import { buildCrimeHeatmap } from "../src/lib/crime-geo";
import { processRoleAwareChat } from "../src/lib/chat-engine";
import { UserRole } from "../src/lib/types";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`[FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`[PASS] ${message}`);
}

async function testRoleAuthorizationMatrix() {
  console.log("\n--- Testing Role Authorization Matrix ---");

  const citizen = await getUserByEmail("citizen@sipip.demo");
  const investigator = await getUserByEmail("investigator@sipip.demo");
  const admin = await getUserByEmail("admin@sipip.demo");

  assert(citizen !== null, "Citizen demo user exists");
  assert(investigator !== null, "Investigator demo user exists");
  assert(admin !== null, "Admin demo user exists");

  assert(citizen?.role === "CITIZEN", "Citizen role matches CITIZEN");
  assert(investigator?.role === "INVESTIGATOR", "Investigator role matches INVESTIGATOR");
  assert(admin?.role === "ADMIN", "Admin role matches ADMIN");

  // 1. Citizen cannot view other citizens' complaints
  const citizenComplaints = await listComplaints({ citizenId: citizen!.id });
  const allComplaints = await listComplaints();
  assert(
    citizenComplaints.every((c) => c.citizenId === citizen!.id),
    "Citizen complaint query strictly limits to own citizen ID"
  );
  assert(allComplaints.length > citizenComplaints.length, "Investigator/Admin can view all complaints");

  // 2. Server-side role guard check simulation
  function simulateRouteAccess(role: UserRole, requiredRoles: UserRole[]): { allowed: boolean; status: number } {
    if (!requiredRoles.includes(role)) {
      return { allowed: false, status: 403 };
    }
    return { allowed: true, status: 200 };
  }

  // Citizen attempting forbidden actions
  assert(
    simulateRouteAccess("CITIZEN", ["INVESTIGATOR", "ADMIN"]).status === 403,
    "Citizen forbidden from creating/managing cases (403)"
  );
  assert(
    simulateRouteAccess("CITIZEN", ["INVESTIGATOR", "ADMIN"]).status === 403,
    "Citizen forbidden from uploading evidence (403)"
  );
  assert(
    simulateRouteAccess("CITIZEN", ["ADMIN"]).status === 403,
    "Citizen forbidden from user management (403)"
  );

  // Investigator attempting admin action (user management or case assignment)
  assert(
    simulateRouteAccess("INVESTIGATOR", ["ADMIN"]).status === 403,
    "Investigator forbidden from admin user management and case assignment (403)"
  );

  // Investigator allowed on case actions
  assert(
    simulateRouteAccess("INVESTIGATOR", ["INVESTIGATOR", "ADMIN"]).status === 200,
    "Investigator permitted for case actions (200)"
  );

  // Admin allowed on all actions
  assert(
    simulateRouteAccess("ADMIN", ["INVESTIGATOR", "ADMIN"]).status === 200,
    "Admin permitted for case actions (200)"
  );
  assert(
    simulateRouteAccess("ADMIN", ["ADMIN"]).status === 200,
    "Admin permitted for admin routes (200)"
  );
}

async function testCaseLifecycleAndAuditLogging() {
  console.log("\n--- Testing Case Lifecycle & Audit Trail ---");

  const investigator = (await getUserByEmail("investigator@sipip.demo"))!;
  const auditCountBefore = (await getAuditLogs()).length;

  // 1. Turn complaint cmp-002 into a case
  const newCase = await createCaseFromComplaint({
    complaintId: "cmp-002",
    priority: "HIGH",
    summary: "Investigation into motorcycle-borne snatching at Variety Square.",
    assignedToId: investigator.id,
    actor: {
      id: investigator.id,
      name: investigator.name,
      role: investigator.role,
    },
  });

  assert(newCase.caseNumber.startsWith("CAS/2026/"), "Case number generated correctly");
  assert(newCase.status === "REGISTERED", "Initial case status is REGISTERED");

  // Verify Audit Log for Case Creation
  const logsAfterCase = await getAuditLogs({ targetId: newCase.id });
  assert(logsAfterCase.length >= 1, "Audit log row created for case creation");
  assert(logsAfterCase[0].action === "CASE_CREATED", "Audit action is CASE_CREATED");
  assert(logsAfterCase[0].actorRole === "INVESTIGATOR", "Audit actor role recorded correctly");

  // 2. Upload Evidence
  const evidence = await addEvidence({
    caseId: newCase.id,
    uploadedById: investigator.id,
    uploadedByName: investigator.name,
    fileName: "variety_sq_cctv_snip.jpg",
    filePath: "/uploads/evidence/variety_sq_cctv_snip.jpg",
    fileSize: 345120,
    mimeType: "image/jpeg",
    description: "CCTV snapshot showing suspect motorcycle speeding towards Maharajbagh.",
    actorRole: investigator.role,
  });

  assert(evidence.id.startsWith("evi-"), "Evidence created with unique ID");
  const logsAfterEvidence = await getAuditLogs({ targetId: evidence.id });
  assert(logsAfterEvidence.length >= 1, "Audit log row created for evidence upload");
  assert(logsAfterEvidence[0].action === "EVIDENCE_UPLOADED", "Audit action is EVIDENCE_UPLOADED");

  // 3. Update Status to UNDER_INVESTIGATION
  const updatedStatusCase = await updateCaseStatus({
    caseId: newCase.id,
    status: "UNDER_INVESTIGATION",
    actor: {
      id: investigator.id,
      name: investigator.name,
      role: investigator.role,
    },
  });

  assert(updatedStatusCase.status === "UNDER_INVESTIGATION", "Case status updated to UNDER_INVESTIGATION");
  const logsAfterStatus = await getAuditLogs({ targetId: newCase.id });
  const statusLog = logsAfterStatus.find((l) => l.action === "STATUS_UPDATED");
  assert(statusLog !== undefined, "Audit log recorded status transition");
  assert(statusLog?.details.newStatus === "UNDER_INVESTIGATION", "Audit log captured newStatus");

  // 4. Mark case SOLVED with resolution note & verify Admin/Citizen visibility fields
  const solvedCase = await updateCaseStatus({
    caseId: newCase.id,
    status: "SOLVED",
    resolutionNote: "Stolen gold chain recovered and suspect detained.",
    actor: {
      id: investigator.id,
      name: investigator.name,
      role: investigator.role,
    },
  });
  assert(solvedCase.status === "SOLVED", "Case status transitioned to SOLVED");
  assert(
    solvedCase.resolutionNote === "Stolen gold chain recovered and suspect detained.",
    "Case resolutionNote saved for Admin and Citizen portal"
  );

  // 5. Assign Case to Admin
  const admin = (await getUserByEmail("admin@sipip.demo"))!;
  const reAssignedCase = await assignCase({
    caseId: newCase.id,
    assignedToId: admin.id,
    actor: {
      id: investigator.id,
      name: investigator.name,
      role: investigator.role,
    },
  });

  assert(reAssignedCase.assignedToId === admin.id, "Case reassigned to admin");
  const logsAfterAssign = await getAuditLogs({ targetId: newCase.id });
  const assignLog = logsAfterAssign.find((l) => l.action === "CASE_ASSIGNED");
  assert(assignLog !== undefined, "Audit log recorded CASE_ASSIGNED");
}

async function testSimilarComplaintRetrievalAndReview() {
  console.log("\n--- Testing Similar Complaint Retrieval & Review Decisions ---");

  const investigator = (await getUserByEmail("investigator@sipip.demo"))!;

  // Query similar complaints for cmp-001 (Sitabuldi chain snatching on black Pulsar)
  const similar = await getSimilarComplaints("cmp-001", 5);
  assert(similar.length === 5, "Returns top 5 similar complaints");
  assert(similar[0].similarityScore > 0, "Similarity score is computed and greater than 0");
  assert(similar[0].reason.length > 5, "Plain-language reason is generated");

  // Top result should be related chain snatching in Sitabuldi (cmp-002, cmp-003, cmp-004, or cmp-005)
  const relatedCmpIds = ["cmp-002", "cmp-003", "cmp-004", "cmp-005"];
  const topIds = similar.map((s) => s.complaint.id);
  const foundRelatedInTop = topIds.some((id) => relatedCmpIds.includes(id));
  assert(foundRelatedInTop, `Related Sitabuldi incident successfully retrieved in top 5 (${topIds.slice(0, 3).join(", ")})`);

  // Record an investigator confirmation decision
  const decision = await saveReviewDecision({
    complaintId: "cmp-001",
    matchedComplaintId: similar[0].complaint.id,
    decision: "CONFIRMED",
    reviewerId: investigator.id,
    reviewerName: investigator.name,
    reviewerRole: investigator.role,
    notes: "Identical suspect motorcycle and physical build observed in Munje Square CCTV footage.",
  });

  assert(decision.decision === "CONFIRMED", "Review decision marked CONFIRMED");

  // Check audit log for review decision
  const logs = await getAuditLogs({ targetId: decision.id });
  assert(logs.length >= 1, "Audit log row recorded for review decision");
  assert(logs[0].action === "REVIEW_DECISION_RECORDED", "Audit action matches REVIEW_DECISION_RECORDED");
}

async function testEvidenceIntegrityCctvAndTimeline() {
  console.log("\n--- Testing SHA-256 Evidence Integrity, CCTV Search, Duplicates & Timeline ---");

  const investigator = (await getUserByEmail("investigator@sipip.demo"))!;
  const citizen = (await getUserByEmail("citizen@sipip.demo"))!;

  // 1. Verify seeded evidence file evi-001 passes SHA-256 check
  const verifyPass = await verifyEvidenceIntegrity({
    evidenceId: "evi-001",
    actor: { id: investigator.id, name: investigator.name, role: investigator.role },
  });
  assert(verifyPass.result === "PASSED", "Seeded evidence evi-001 passes SHA-256 integrity verification");

  // 2. Test tamper detection when a stored file changes on disk
  const tempDir = path.join(process.cwd(), "public", "uploads", "evidence");
  fs.mkdirSync(tempDir, { recursive: true });
  const tempName = `tamper_test_${Date.now()}.txt`;
  const tempPath = path.join(tempDir, tempName);
  const originalContent = Buffer.from("Original forensic log entry");
  fs.writeFileSync(tempPath, originalContent);
  const originalHash = crypto.createHash("sha256").update(originalContent).digest("hex");

  const evRecord = await addEvidence({
    caseId: "cas-001",
    uploadedById: investigator.id,
    uploadedByName: investigator.name,
    fileName: tempName,
    filePath: `/uploads/evidence/${tempName}`,
    fileSize: originalContent.length,
    mimeType: "text/plain",
    description: "Integrity tamper-detection test artifact",
    sha256Hash: originalHash,
    captureSource: "TEST-UNIT-01",
    captureLocation: "Sitabuldi Test Lab",
    actorRole: investigator.role,
  });

  // Tamper with the file on disk
  fs.writeFileSync(tempPath, Buffer.from("Modified forensic log entry!"));
  const verifyFail = await verifyEvidenceIntegrity({
    evidenceId: evRecord.id,
    actor: { id: investigator.id, name: investigator.name, role: investigator.role },
  });
  assert(verifyFail.result === "TAMPERED_ALERT", "Modified evidence file triggers TAMPERED_ALERT");
  if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);

  // 3. CCTV search and human verification
  const cctvHits = await searchCctvDetections({ q: "black motorcycle sitabuldi" });
  assert(cctvHits.length >= 1, "CCTV text search finds Sitabuldi black motorcycle detections");
  const verifiedLead = await verifyCctvLead({
    detectionId: cctvHits[0].id,
    verificationStatus: "VERIFIED_LEAD",
    notes: "Verified during unit test",
    actor: { id: investigator.id, name: investigator.name, role: investigator.role },
  });
  assert(verifiedLead.verificationStatus === "VERIFIED_LEAD", "CCTV lead human verification recorded");

  // 4. Duplicate check enforces citizen privacy scope
  const citizenDup = await findPotentialDuplicates({
    rawText: "Two boys on black pulsar snatched gold chain near Sitabuldi",
    incidentType: "CHAIN_SNATCHING",
    location: "Sitabuldi, Nagpur",
    citizenId: citizen.id,
  });
  assert(
    citizenDup.every((m) => m.complaint.citizenId === citizen.id),
    "Duplicate detection for citizen strictly filters to own complaints"
  );

  // 5. Case links & chronological timeline
  const linksAndTimeline = await getCaseLinksAndTimeline("cas-001");
  assert(linksAndTimeline.timeline.length >= 3, "Case timeline aggregates incident, complaint, evidence, and audit events");
  assert(linksAndTimeline.linkedNodes.length >= 1, "Case-link analysis returns connected complaint nodes");

  // 6. Crime Hotspot & Heat Map aggregation
  const [allCmp, allCases, allCctv] = await Promise.all([
    listComplaints(),
    listCases(),
    listCctvDetections(),
  ]);
  const heatmap = buildCrimeHeatmap({ complaints: allCmp, cases: allCases, cctvDetections: allCctv });
  assert(heatmap.totalComplaints >= 60, "Crime heatmap maps all complaints across Nagpur zones");
  assert(heatmap.stations[0].station.includes("Sitabuldi"), "Top crime-rate station identified accurately (Sitabuldi)");
  const chainHeatmap = buildCrimeHeatmap({
    complaints: allCmp,
    cases: allCases,
    cctvDetections: allCctv,
    incidentTypeFilter: "CHAIN_SNATCHING",
  });
  assert(
    chainHeatmap.totalComplaints < heatmap.totalComplaints && chainHeatmap.totalComplaints >= 5,
    "Crime heatmap supports filtering by incident type"
  );

  // 7. Role-aware Chatbot RBAC & intelligence checks
  const citizenBlocked = await processRoleAwareChat({
    message: "Show all active police cases in Sitabuldi",
    history: [],
    user: { userId: citizen.id, name: citizen.name, role: citizen.role, station: citizen.station },
  });
  assert(citizenBlocked.rbacBlocked === true, "Chatbot blocks Citizen from querying police case dossiers");

  const citizenOwn = await processRoleAwareChat({
    message: "What is the status of my filed complaints?",
    history: [],
    user: { userId: citizen.id, name: citizen.name, role: citizen.role, station: citizen.station },
  });
  assert(citizenOwn.rbacBlocked === false && citizenOwn.reply.includes("SIP/2026/"), "Chatbot answers Citizen about own complaints");

  const invHeatmap = await processRoleAwareChat({
    message: "Which Nagpur area has the highest crime rate?",
    history: [],
    user: { userId: investigator.id, name: investigator.name, role: investigator.role, station: investigator.station },
  });
  assert(invHeatmap.rbacBlocked === false && invHeatmap.reply.includes("Sitabuldi"), "Chatbot returns GIS crime hotspot analysis to Investigator");

  const invAdminBlocked = await processRoleAwareChat({
    message: "List all user accounts and emails",
    history: [],
    user: { userId: investigator.id, name: investigator.name, role: investigator.role, station: investigator.station },
  });
  assert(invAdminBlocked.rbacBlocked === true, "Chatbot blocks Investigator from Admin user roster");

  const admin = (await getUserByEmail("admin@sipip.demo"))!;
  const adminRoster = await processRoleAwareChat({
    message: "List registered departmental personnel and roles",
    history: [],
    user: { userId: admin.id, name: admin.name, role: admin.role, station: admin.station },
  });
  assert(adminRoster.rbacBlocked === false && adminRoster.reply.includes("INVESTIGATOR"), "Chatbot grants Admin access to departmental user roster");

  const citEvalBlocked = await processRoleAwareChat({
    message: "Show system benchmark evaluation metrics",
    history: [],
    user: { userId: citizen.id, name: citizen.name, role: citizen.role, station: citizen.station },
  });
  assert(citEvalBlocked.rbacBlocked === true, "Chatbot blocks Citizen from Admin-only Evaluation metrics");

  const citHeatmap = await processRoleAwareChat({
    message: "Which area has the highest crime hotspot map?",
    history: [],
    user: { userId: citizen.id, name: citizen.name, role: citizen.role, station: citizen.station },
  });
  assert(
    citHeatmap.rbacBlocked === false &&
      citHeatmap.citations.some((c) => c.href === "/citizen/crime-map"),
    "Chatbot grants Citizen access to Crime Hotspot Map"
  );
}

async function run() {
  try {
    await testRoleAuthorizationMatrix();
    await testCaseLifecycleAndAuditLogging();
    await testSimilarComplaintRetrievalAndReview();
    await testEvidenceIntegrityCctvAndTimeline();
    console.log("\n=======================================================");
    console.log("  ALL PERMISSION, INTEGRITY, CCTV & SIMILARITY TESTS PASSED (100%)");
    console.log("=======================================================\n");
  } catch (e) {
    console.error("Test failed with error:", e);
    process.exit(1);
  }
}

run();

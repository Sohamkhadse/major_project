"use client";

import React, { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import {
  Case,
  Complaint,
  Evidence,
  SimilarComplaintResult,
  AuditLog,
  CaseStatus,
  CctvDetection,
  ComplaintAiSummary,
} from "@/lib/types";

export default function CaseDetailPage() {
  const router = useRouter();
  const params = useParams();
  const caseId = params.id as string;

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [kase, setKase] = useState<Case | null>(null);
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [evidenceList, setEvidenceList] = useState<Evidence[]>([]);
  const [similarComplaints, setSimilarComplaints] = useState<SimilarComplaintResult[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [linkedNodes, setLinkedNodes] = useState<any[]>([]);
  const [cctvLeads, setCctvLeads] = useState<CctvDetection[]>([]);
  const [investigators, setInvestigators] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Evidence upload form + SHA-256 verification
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadDescription, setUploadDescription] = useState("");
  const [captureSource, setCaptureSource] = useState("");
  const [captureLocation, setCaptureLocation] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyAlert, setVerifyAlert] = useState<{
    result: string;
    message: string;
    expectedHash?: string;
    computedHash?: string | null;
    fileName?: string;
  } | null>(null);

  // AI Briefing Summary
  const [aiSummary, setAiSummary] = useState<ComplaintAiSummary | null>(null);
  const [summarizing, setSummarizing] = useState(false);

  // Status & Assignment updating
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [reassigning, setReassigning] = useState(false);
  const [showSolveModal, setShowSolveModal] = useState(false);
  const [resolutionInput, setResolutionInput] = useState("");

  // SQLite CCTV & Digital Evidence Integration
  const [sqliteEvidence, setSqliteEvidence] = useState<any[]>([]);
  const [allSqliteEvidence, setAllSqliteEvidence] = useState<any[]>([]);
  const [selectedAttachEvidenceId, setSelectedAttachEvidenceId] = useState("");
  const [attachNotes, setAttachNotes] = useState("");
  const [attachingEvidence, setAttachingEvidence] = useState(false);
  const [playingCctvEvidence, setPlayingCctvEvidence] = useState<any | null>(null);
  const [verifyingSqliteId, setVerifyingSqliteId] = useState<string | null>(null);

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    "intelligence" | "evidence" | "links_timeline" | "narrative" | "audit"
  >("intelligence");

  useEffect(() => {
    async function loadData() {
      try {
        const userRes = await fetch("/api/auth/me");
        if (!userRes.ok) {
          router.push("/login");
          return;
        }
        const userData = await userRes.json();
        if (userData.user.role === "CITIZEN") {
          router.push("/citizen/file-complaint");
          return;
        }
        setCurrentUser(userData.user);

        const res = await fetch(`/api/cases/${caseId}`);
        if (!res.ok) {
          throw new Error("Case dossier not found");
        }
        const data = await res.json();
        setKase(data.case);
        setComplaint(data.complaint);
        setEvidenceList(data.evidence || []);
        setSimilarComplaints(data.similarComplaints || []);
        setAuditLogs(data.auditLogs || []);
        setTimeline(data.timeline || []);
        setLinkedNodes(data.linkedNodes || []);
        setCctvLeads(data.cctvLeads || []);
        setInvestigators(data.investigators || []);

        const [caseEvRes, allEvRes] = await Promise.all([
          fetch(`/api/cases/${caseId}/evidence`),
          fetch("/api/evidence/digital"),
        ]);
        if (caseEvRes.ok) {
          const ceData = await caseEvRes.json();
          setSqliteEvidence(ceData.evidence || []);
        }
        if (allEvRes.ok) {
          const aeData = await allEvRes.json();
          setAllSqliteEvidence(aeData.evidence || []);
        }
      } catch (err: any) {
        setError(err.message || "Failed to load case data");
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [caseId, router]);

  const refreshData = async () => {
    try {
      const res = await fetch(`/api/cases/${caseId}`);
      if (res.ok) {
        const data = await res.json();
        setKase(data.case);
        setComplaint(data.complaint);
        setEvidenceList(data.evidence || []);
        setSimilarComplaints(data.similarComplaints || []);
        setAuditLogs(data.auditLogs || []);
        setTimeline(data.timeline || []);
        setLinkedNodes(data.linkedNodes || []);
        setCctvLeads(data.cctvLeads || []);
        setInvestigators(data.investigators || []);
      }
      const [caseEvRes, allEvRes] = await Promise.all([
        fetch(`/api/cases/${caseId}/evidence`),
        fetch("/api/evidence/digital"),
      ]);
      if (caseEvRes.ok) {
        const ceData = await caseEvRes.json();
        setSqliteEvidence(ceData.evidence || []);
      }
      if (allEvRes.ok) {
        const aeData = await allEvRes.json();
        setAllSqliteEvidence(aeData.evidence || []);
      }
    } catch (e) {
      console.error("Refresh error:", e);
    }
  };

  const handleUpdateStatus = async (newStatus: CaseStatus, resolutionNote?: string) => {
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/cases/${caseId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: newStatus,
          ...(resolutionNote ? { resolutionNote } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Status update failed");
      }
      setShowSolveModal(false);
      setResolutionInput("");
      await refreshData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReviewDecision = async (
    matchedComplaintId: string,
    decision: "CONFIRMED" | "REJECTED"
  ) => {
    if (!complaint) return;
    try {
      const res = await fetch("/api/review-decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complaintId: complaint.id,
          matchedComplaintId,
          decision,
          notes: `${decision} by ${currentUser.name} during case review of ${kase?.caseNumber}`,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Decision recording failed");
      }
      await refreshData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleEvidenceUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      alert("Please select a file to upload");
      return;
    }
    setUploading(true);
    setUploadMessage(null);

    try {
      const formData = new FormData();
      formData.append("caseId", caseId);
      formData.append("file", uploadFile);
      formData.append("description", uploadDescription || "Forensic case evidence document");
      if (captureSource.trim()) formData.append("captureSource", captureSource.trim());
      if (captureLocation.trim()) formData.append("captureLocation", captureLocation.trim());

      const res = await fetch("/api/evidence", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Evidence upload failed");
      }

      const data = await res.json();
      setUploadFile(null);
      setUploadDescription("");
      setCaptureSource("");
      setCaptureLocation("");
      setUploadMessage(
        `Evidence archived with SHA-256 baseline (${data.evidence?.sha256Hash?.slice(0, 16)}...) and logged in audit trail.`
      );
      await refreshData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleVerifyIntegrity = async (ev: Evidence) => {
    setVerifyingId(ev.id);
    try {
      const res = await fetch(`/api/evidence/${ev.id}/verify`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setVerifyAlert({
        result: data.result,
        message: data.message,
        expectedHash: data.expectedHash,
        computedHash: data.computedHash,
        fileName: ev.fileName,
      });
      await refreshData();
    } catch (err: any) {
      alert(err.message || "Integrity check failed");
    } finally {
      setVerifyingId(null);
    }
  };

  const handleVerifyAllEvidence = async () => {
    for (const ev of evidenceList) {
      await handleVerifyIntegrity(ev);
    }
  };

  const handleReassignIo = async (assignedToId: string) => {
    if (!assignedToId) return;
    setReassigning(true);
    try {
      const res = await fetch(`/api/cases/${caseId}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedToId }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Reassignment failed");
      }
      await refreshData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setReassigning(false);
    }
  };

  const handleGenerateAiSummary = async () => {
    if (!complaint) return;
    setSummarizing(true);
    try {
      const res = await fetch("/api/complaints/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ complaintId: complaint.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Summarization failed");
      setAiSummary(data.summary);
      await refreshData();
    } catch (err: any) {
      alert(err.message || "Failed to generate briefing");
    } finally {
      setSummarizing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center font-mono text-xs text-slate-500">
        Accessing secure case dossier records...
      </div>
    );
  }

  if (error || !kase) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] p-8 text-center">
        <div className="max-w-md mx-auto bg-white p-6 border border-[#D8D5CD] rounded-xs">
          <h2 className="font-serif text-lg font-bold text-red-800">Dossier Retrieval Error</h2>
          <p className="text-xs text-slate-600 mt-2">{error || "Case record does not exist."}</p>
          <Link
            href="/investigator/cases"
            className="mt-4 inline-block px-3 py-1.5 bg-[#0F172A] text-white text-xs rounded-xs"
          >
            ← Return to Cases
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          {/* Top Dossier Banner */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs p-5 mb-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[#E8E5DE] gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#8C733E] font-bold">
                    Case Dossier Record
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[11px] font-mono text-slate-500">
                    Station: <strong className="text-slate-800">{kase.station}</strong>
                  </span>
                </div>
                <h1 className="font-serif text-2xl font-bold text-slate-900">
                  {kase.caseNumber}
                </h1>
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <StatusStamp status={kase.status} type="case" />
                  <StatusStamp status={kase.priority} type="priority" />
                  <span className="font-mono text-xs text-slate-600 bg-[#F1EFEA] px-2 py-0.5 rounded-xs border border-[#D8D5CD]">
                    Ref Complaint: {kase.complaintNumber}
                  </span>
                  <div className="flex items-center gap-1.5 bg-[#F1EFEA] px-2 py-0.5 rounded-xs border border-[#D8D5CD] text-xs font-mono text-slate-700">
                    <span>IO:</span>
                    {currentUser?.role === "ADMIN" ? (
                      <select
                        value={kase.assignedToId || ""}
                        disabled={reassigning || investigators.length === 0}
                        onChange={(e) => handleReassignIo(e.target.value)}
                        className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer"
                      >
                        {!kase.assignedToId && <option value="">Unassigned</option>}
                        {investigators.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} ({inv.badgeNumber || inv.role})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="font-semibold text-slate-900">
                        {kase.assignedToName || "Unassigned"}
                        {kase.assignedToId === currentUser?.id ? " (You)" : ""}
                        <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                          [Admin Assigns]
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Status Progression Controls */}
              <div className="flex flex-col items-end gap-1.5">
                <span className="text-[10px] font-mono uppercase text-slate-500">
                  Transition Status:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    disabled={updatingStatus || kase.status === "UNDER_INVESTIGATION"}
                    onClick={() => handleUpdateStatus("UNDER_INVESTIGATION")}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-xs border transition-colors ${
                      kase.status === "UNDER_INVESTIGATION"
                        ? "bg-amber-100 border-amber-400 text-amber-900 font-bold"
                        : "bg-white border-[#D8D5CD] hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    Under Investigation
                  </button>

                  <button
                    disabled={updatingStatus || kase.status === "EVIDENCE_COLLECTED"}
                    onClick={() => handleUpdateStatus("EVIDENCE_COLLECTED")}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-xs border transition-colors ${
                      kase.status === "EVIDENCE_COLLECTED"
                        ? "bg-sky-100 border-sky-400 text-sky-900 font-bold"
                        : "bg-white border-[#D8D5CD] hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    Evidence Collected
                  </button>

                  <button
                    disabled={updatingStatus || kase.status === "CHARGESHEET_FILED"}
                    onClick={() => handleUpdateStatus("CHARGESHEET_FILED")}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-xs border transition-colors ${
                      kase.status === "CHARGESHEET_FILED"
                        ? "bg-purple-100 border-purple-400 text-purple-900 font-bold"
                        : "bg-white border-[#D8D5CD] hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    Chargesheet Filed
                  </button>

                  <button
                    disabled={updatingStatus || kase.status === "SOLVED"}
                    onClick={() => {
                      setResolutionInput(kase.resolutionNote || "");
                      setShowSolveModal(true);
                    }}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-xs border transition-colors ${
                      kase.status === "SOLVED"
                        ? "bg-emerald-700 border-emerald-800 text-white font-bold"
                        : "bg-emerald-50 border-emerald-400 hover:bg-emerald-700 hover:text-white text-emerald-900 font-semibold"
                    }`}
                  >
                    {kase.status === "SOLVED" ? "✓ Case Solved" : "Forward as Solved"}
                  </button>

                  <button
                    disabled={updatingStatus || kase.status === "CLOSED"}
                    onClick={() => handleUpdateStatus("CLOSED")}
                    className={`px-2.5 py-1 text-[11px] font-mono rounded-xs border transition-colors ${
                      kase.status === "CLOSED"
                        ? "bg-emerald-100 border-emerald-400 text-emerald-900 font-bold"
                        : "bg-white border-[#D8D5CD] hover:bg-slate-100 text-slate-700"
                    }`}
                  >
                    Close Dossier
                  </button>
                </div>
              </div>
            </div>

            {/* Forward as Solved Inline Modal */}
            {showSolveModal && (
              <div className="mt-4 p-4 bg-emerald-50/70 border border-emerald-400 rounded-xs space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-mono text-[10px] uppercase font-bold text-emerald-900">
                      Resolve &amp; Forward Case Status
                    </div>
                    <h3 className="font-serif text-sm font-bold text-slate-900">
                      Mark Case Solved (Updates Admin &amp; Citizen Portal)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSolveModal(false)}
                    className="text-slate-600 hover:text-slate-900 font-mono"
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={resolutionInput}
                  onChange={(e) => setResolutionInput(e.target.value)}
                  placeholder="Enter final resolution note visible to Admin & Complainant (e.g., Suspect apprehended / recovered property handed over)..."
                  className="w-full p-2 border border-emerald-300 rounded-xs bg-white text-slate-900"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSolveModal(false)}
                    className="px-3 py-1 bg-white border border-[#D8D5CD] rounded-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() =>
                      handleUpdateStatus(
                        "SOLVED",
                        resolutionInput.trim() ||
                          "Investigation completed and forwarded as Solved."
                      )
                    }
                    className="px-4 py-1 bg-emerald-800 hover:bg-emerald-900 text-white font-semibold rounded-xs"
                  >
                    {updatingStatus ? "Forwarding..." : "Confirm Solved & Forward"}
                  </button>
                </div>
              </div>
            )}

            {/* Case Summary Header */}
            <div className="pt-3 text-xs text-slate-700 font-sans leading-relaxed">
              <strong className="text-slate-900 font-mono text-[11px] uppercase mr-1">
                Investigation Objective:
              </strong>
              {kase.summary}
            </div>

            {(kase.status === "SOLVED" || kase.resolutionNote) && (
              <div className="mt-3 p-3 bg-emerald-50 border border-emerald-300 rounded-xs text-xs text-emerald-950">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase font-bold text-emerald-800">
                  <span>Case Resolution Forwarded (Visible to Admin &amp; Citizen)</span>
                  {kase.solvedAt && (
                    <span>
                      {new Date(kase.solvedAt).toLocaleString()}
                      {kase.solvedByName ? ` • ${kase.solvedByName}` : ""}
                    </span>
                  )}
                </div>
                <div className="mt-1 font-sans text-slate-900">
                  {kase.resolutionNote || "Case marked as SOLVED by investigating officer."}
                </div>
              </div>
            )}
          </div>

          {/* Dossier Tabs */}
          <div className="flex border-b border-[#D8D5CD] mb-6 bg-[#F1EFEA] rounded-t-xs px-2 pt-2 gap-1 text-xs font-sans">
            <button
              onClick={() => setActiveTab("intelligence")}
              className={`px-4 py-2 font-medium border-t border-l border-r rounded-t-xs transition-colors flex items-center gap-1.5 ${
                activeTab === "intelligence"
                  ? "bg-white border-[#D8D5CD] text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#8C733E]"></span>
              <span>Similar Complaints Intelligence</span>
              <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 rounded-xs">
                {similarComplaints.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("evidence")}
              className={`px-4 py-2 font-medium border-t border-l border-r rounded-t-xs transition-colors flex items-center gap-1.5 ${
                activeTab === "evidence"
                  ? "bg-white border-[#D8D5CD] text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Evidence & SHA-256 Integrity</span>
              <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 rounded-xs">
                {evidenceList.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("links_timeline")}
              className={`px-4 py-2 font-medium border-t border-l border-r rounded-t-xs transition-colors flex items-center gap-1.5 ${
                activeTab === "links_timeline"
                  ? "bg-white border-[#D8D5CD] text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Case Links & Timeline</span>
              <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 rounded-xs">
                {timeline.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("narrative")}
              className={`px-4 py-2 font-medium border-t border-l border-r rounded-t-xs transition-colors ${
                activeTab === "narrative"
                  ? "bg-white border-[#D8D5CD] text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              Original Complaint Narrative
            </button>

            <button
              onClick={() => setActiveTab("audit")}
              className={`px-4 py-2 font-medium border-t border-l border-r rounded-t-xs transition-colors flex items-center gap-1.5 ${
                activeTab === "audit"
                  ? "bg-white border-[#D8D5CD] text-slate-900 font-semibold"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>Action Audit Trail</span>
              <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1 rounded-xs">
                {auditLogs.length}
              </span>
            </button>
          </div>

          {/* TAB 1: Similar Complaints Intelligence */}
          {activeTab === "intelligence" && (
            <div className="space-y-4">
              <div className="p-3 bg-[#FAF8F5] border border-[#8C733E]/40 rounded-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="font-serif font-bold text-slate-900 text-sm">
                    Dense Vector Modus-Operandi Correlation (pgvector 384-dim)
                  </div>
                  <div className="text-xs text-slate-600 font-sans mt-0.5">
                    Algorithm matches crime series based on shared jurisdiction, vehicle signatures, stolen object type, and temporal windows.
                  </div>
                </div>
                <div className="text-[11px] font-mono text-red-800 bg-red-50 border border-red-200 px-2.5 py-1 rounded-xs font-semibold whitespace-nowrap">
                  ⚠️ Similarity is not proof, human review required
                </div>
              </div>

              {similarComplaints.length === 0 ? (
                <div className="p-6 bg-white border border-[#D8D5CD] text-center text-xs text-slate-500 font-mono">
                  No similar complaints detected in vector space.
                </div>
              ) : (
                <div className="space-y-3">
                  {similarComplaints.map((item, idx) => {
                    const match = item.complaint;
                    const pct = Math.round(item.similarityScore * 100);
                    const decision = item.reviewDecision?.decision;

                    return (
                      <div
                        key={match.id}
                        className={`bg-white border rounded-xs p-4 transition-all ${
                          decision === "CONFIRMED"
                            ? "border-emerald-400 bg-emerald-50/20 shadow-xs"
                            : decision === "REJECTED"
                            ? "border-red-300 opacity-60 bg-red-50/10"
                            : "border-[#D8D5CD]"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 mb-2 border-b border-[#E8E5DE]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              #{idx + 1} {match.complaintNumber}
                            </span>
                            <span className="font-mono text-xs text-slate-500">
                              [{match.incidentType}]
                            </span>
                            <span className="text-xs text-slate-700">
                              {match.location} ({match.station})
                            </span>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1.5 font-mono text-xs">
                              <span className="text-slate-500 text-[11px]">Similarity:</span>
                              <span className="font-bold text-[#8C733E]">{pct}%</span>
                              <div className="w-16 h-2 bg-slate-200 rounded-xs overflow-hidden">
                                <div
                                  className="h-full bg-[#8C733E]"
                                  style={{ width: `${pct}%` }}
                                ></div>
                              </div>
                            </div>

                            {decision ? (
                              <StatusStamp status={decision} type="decision" />
                            ) : (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleReviewDecision(match.id, "CONFIRMED")}
                                  className="px-2 py-0.5 text-[10px] font-mono uppercase font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-xs"
                                >
                                  ✓ Confirm Link
                                </button>
                                <button
                                  onClick={() => handleReviewDecision(match.id, "REJECTED")}
                                  className="px-2 py-0.5 text-[10px] font-mono uppercase font-semibold bg-slate-200 hover:bg-red-100 text-slate-700 hover:text-red-700 rounded-xs border border-slate-300"
                                >
                                  ✕ Reject
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Plain Language Rationale */}
                        <div className="bg-[#FAF9F6] border border-[#E8E5DE] p-2.5 rounded-xs text-xs font-sans mb-2">
                          <strong className="text-slate-700 font-mono text-[10px] uppercase mr-1">
                            Correlative Evidence Reason:
                          </strong>
                          <span className="text-slate-800">{item.reason}</span>
                        </div>

                        {/* Matched complaint narrative snippet */}
                        <p className="text-xs text-slate-600 line-clamp-2 italic font-sans">
                          "{match.rawDescription}"
                        </p>

                        {/* Reviewer Stamp Note */}
                        {item.reviewDecision && (
                          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono text-slate-500">
                            <span>
                              Decision: <strong>{item.reviewDecision.decision}</strong> by{" "}
                              {item.reviewDecision.reviewerName}
                            </span>
                            <span>
                              {new Date(item.reviewDecision.decidedAt).toLocaleString("en-GB")}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Evidence Locker & SHA-256 Integrity Verification */}
          {activeTab === "evidence" && (
            <div className="space-y-6">
              {/* Integrity Verification Policy & Live Result Banner */}
              <div className="relative bg-[#0F172A] border border-[#D8D5CD] rounded-xs overflow-hidden p-4 text-xs text-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="absolute inset-0 z-0 opacity-25 grayscale contrast-110">
                  <Image
                    src="/images/forensic_evidence_locker.jpg"
                    alt="Forensic digital evidence custody desk"
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="relative z-10">
                  <strong className="font-mono text-[11px] uppercase text-amber-300 mr-1.5">
                    Cryptographic Custody (SHA-256):
                  </strong>
                  Every file is fingerprinted on deposit. Recomputing the hash verifies the stored copy has not changed since upload (note: a matching hash proves non-modification since intake, not original capture authenticity).
                </div>
                {evidenceList.length > 0 && (
                  <button
                    onClick={handleVerifyAllEvidence}
                    disabled={verifyingId !== null}
                    className="relative z-10 px-3 py-1.5 bg-[#8C733E] hover:bg-[#735E32] text-white font-mono text-[11px] uppercase rounded-xs border border-[#A38647] whitespace-nowrap disabled:opacity-50"
                  >
                    Verify All Integrity
                  </button>
                )}
              </div>

              {verifyAlert && (
                <div
                  className={`p-4 border rounded-xs text-xs space-y-1.5 ${
                    verifyAlert.result === "PASSED"
                      ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                      : "bg-red-50 border-red-400 text-red-950"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold uppercase">
                      {verifyAlert.result === "PASSED"
                        ? "✓ INTEGRITY CHECK PASSED"
                        : "⚠ POSSIBLE MODIFICATION — ALERT OFFICER"}
                      {" — "}
                      {verifyAlert.fileName}
                    </span>
                    <button
                      onClick={() => setVerifyAlert(null)}
                      className="font-mono text-xs underline"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p>{verifyAlert.message}</p>
                  <div className="font-mono text-[10px] bg-white/70 p-2 rounded-xs border border-black/10 space-y-0.5">
                    <div>Expected SHA-256: {verifyAlert.expectedHash || "N/A"}</div>
                    <div>Computed SHA-256: {verifyAlert.computedHash || "FILE NOT FOUND ON DISK"}</div>
                  </div>
                </div>
              )}

              {/* Evidence Upload Form */}
              <div className="bg-white border border-[#D8D5CD] rounded-xs p-5">
                <div className="pb-3 mb-4 border-b border-[#E8E5DE]">
                  <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                    Official Evidentiary Custody
                  </span>
                  <h3 className="font-serif text-base font-bold text-slate-900 mt-0.5">
                    Deposit New Evidence File (Auto SHA-256 Baseline)
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Upload forensic photographs, CCTV excerpts, seizure memos or technical logs. Files are preserved to disk with SHA-256 fingerprints, capture details, and audit entries.
                  </p>
                </div>

                {uploadMessage && (
                  <div className="mb-4 p-2.5 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs rounded-xs flex items-center gap-2">
                    <span className="font-mono font-bold">[RECORDED]</span>
                    <span>{uploadMessage}</span>
                  </div>
                )}

                <form onSubmit={handleEvidenceUpload} className="space-y-3 text-xs font-sans">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                        Evidence File *
                      </label>
                      <input
                        type="file"
                        required
                        onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                        className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-800 font-sans"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                        Capture Source / Device ID
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. CAM-NGP-SBD-01 / Mobile Forensic Unit"
                        value={captureSource}
                        onChange={(e) => setCaptureSource(e.target.value)}
                        className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                        Capture Location
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Bata Showroom Crossing, Sitabuldi"
                        value={captureLocation}
                        onChange={(e) => setCaptureLocation(e.target.value)}
                        className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Evidentiary Description & Chain of Custody Note *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. CCTV snapshot from Variety Square showing black Pulsar getaway vehicle at 19:42 hrs"
                      value={uploadDescription}
                      onChange={(e) => setUploadDescription(e.target.value)}
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={uploading}
                      className="px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-slate-700 transition-colors disabled:opacity-50"
                    >
                      {uploading ? "Hashing & Depositing..." : "Compute SHA-256 & Deposit File"}
                    </button>
                  </div>
                </form>
              </div>

              {/* Evidence Inventory Table */}
              <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-x-auto">
                <div className="p-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                  <span className="font-serif font-bold text-slate-900 text-sm">
                    Logged Case Evidence Files & Integrity Status
                  </span>
                  <span className="font-mono text-xs text-slate-600">
                    Total Items: {evidenceList.length}
                  </span>
                </div>

                {evidenceList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 font-mono">
                    No physical or digital evidence deposited yet.
                  </div>
                ) : (
                  <table className="table-records">
                    <thead>
                      <tr>
                        <th>Item ID</th>
                        <th>File & Capture Details</th>
                        <th>Description</th>
                        <th>SHA-256 Fingerprint</th>
                        <th>Integrity Status</th>
                        <th>Verify</th>
                      </tr>
                    </thead>
                    <tbody>
                      {evidenceList.map((e) => (
                        <tr key={e.id}>
                          <td className="font-mono font-bold text-slate-800 text-[11px]">
                            {e.id}
                            <div className="text-[10px] font-normal text-slate-500">
                              {(e.fileSize / 1024).toFixed(1)} KB
                            </div>
                          </td>
                          <td className="text-xs text-slate-900">
                            <a
                              href={e.filePath}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-blue-700 hover:underline flex items-center gap-1"
                            >
                              <span>📄</span>
                              <span>{e.fileName}</span>
                            </a>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {e.captureSource || "Station Upload"} • {e.captureLocation || "Location N/A"}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              By {e.uploadedByName} ({new Date(e.createdAt).toLocaleDateString("en-GB")})
                            </div>
                          </td>
                          <td className="text-slate-800 text-xs max-w-xs">
                            {e.description}
                          </td>
                          <td className="font-mono text-[10px] text-slate-700" title={e.sha256Hash || ""}>
                            {e.sha256Hash ? `${e.sha256Hash.slice(0, 14)}...${e.sha256Hash.slice(-6)}` : "Pending"}
                          </td>
                          <td>
                            <span
                              className={`badge-stamp ${
                                e.integrityStatus === "PASSED"
                                  ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                                  : e.integrityStatus === "TAMPERED_ALERT" || e.integrityStatus === "MISSING_FILE"
                                  ? "border-red-700 bg-red-50 text-red-900 font-bold"
                                  : "border-slate-500 bg-slate-50 text-slate-700"
                              }`}
                            >
                              {e.integrityStatus || "UNVERIFIED"}
                            </span>
                            {e.lastVerifiedAt && (
                              <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                                {new Date(e.lastVerifiedAt).toLocaleTimeString("en-GB")}
                              </div>
                            )}
                          </td>
                          <td>
                            <button
                              onClick={() => handleVerifyIntegrity(e)}
                              disabled={verifyingId === e.id}
                              className="px-2.5 py-1 text-[10px] font-mono font-semibold uppercase bg-[#F1EFEA] hover:bg-[#0F172A] hover:text-white text-slate-800 border border-[#D8D5CD] rounded-xs whitespace-nowrap transition-colors"
                            >
                              {verifyingId === e.id ? "Checking..." : "Verify SHA-256"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Integrated SQLite CCTV & Digital Evidence Section */}
              <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-serif font-bold text-sm text-slate-900">
                      Attached CCTV Recordings &amp; Digital Evidence Vault
                    </span>
                    <div className="text-[11px] text-slate-600">
                      Linked from SQLite Digital Evidence Registry ({sqliteEvidence.length} attached)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/investigator/cctv-recordings"
                      className="px-2.5 py-1 bg-white border border-[#D8D5CD] hover:bg-[#FAF9F6] text-[11px] font-semibold text-slate-800 rounded-xs"
                    >
                      + Upload New CCTV
                    </Link>
                    <Link
                      href="/investigator/evidence-verification"
                      className="px-2.5 py-1 bg-[#8C733E] text-white text-[11px] font-semibold rounded-xs"
                    >
                      Verify Console
                    </Link>
                  </div>
                </div>

                {/* Attach existing CCTV recording / digital evidence to this case */}
                <form
                  onSubmit={async (evForm) => {
                    evForm.preventDefault();
                    if (!selectedAttachEvidenceId) return;
                    setAttachingEvidence(true);
                    try {
                      const attachRes = await fetch(`/api/cases/${caseId}/evidence`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          evidence_id: selectedAttachEvidenceId,
                          notes: attachNotes.trim(),
                        }),
                      });
                      const attachData = await attachRes.json();
                      if (!attachRes.ok) {
                        alert(attachData.error || "Failed to attach evidence to case");
                        return;
                      }
                      setSelectedAttachEvidenceId("");
                      setAttachNotes("");
                      await refreshData();
                    } catch (err) {
                      console.error(err);
                    } finally {
                      setAttachingEvidence(false);
                    }
                  }}
                  className="p-4 bg-[#FAF9F6] border-b border-[#E8E5DE] flex flex-col sm:flex-row gap-2 items-stretch sm:items-end text-xs"
                >
                  <div className="flex-1">
                    <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                      Attach Existing CCTV Recording / Digital Evidence
                    </label>
                    <select
                      value={selectedAttachEvidenceId}
                      onChange={(e) => setSelectedAttachEvidenceId(e.target.value)}
                      required
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-white font-mono"
                    >
                      <option value="">-- Select Evidence ID from Vault --</option>
                      {allSqliteEvidence.map((item) => (
                        <option key={item.evidence_id} value={item.evidence_id}>
                          {item.evidence_id} — {item.file_name} (
                          {item.source_type === "CCTV_RECORDING"
                            ? `${item.camera_id || "CCTV"}`
                            : "Digital File"}
                          )
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:w-64">
                    <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                      Custody Link Note
                    </label>
                    <input
                      type="text"
                      value={attachNotes}
                      onChange={(e) => setAttachNotes(e.target.value)}
                      placeholder="Relevance to case..."
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={attachingEvidence || !selectedAttachEvidenceId}
                    className="px-4 py-2 bg-[#0F172A] text-white font-semibold rounded-xs disabled:opacity-50"
                  >
                    {attachingEvidence ? "Attaching..." : "Attach to Case"}
                  </button>
                </form>

                {playingCctvEvidence && (
                  <div className="p-4 bg-slate-950 text-white border-b border-[#D8D5CD]">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <div className="font-mono">
                        Playing: <strong>{playingCctvEvidence.evidence_id}</strong> —{" "}
                        {playingCctvEvidence.file_name} ({playingCctvEvidence.camera_id || "Video"})
                      </div>
                      <button
                        type="button"
                        onClick={() => setPlayingCctvEvidence(null)}
                        className="px-2 py-0.5 bg-slate-800 border border-slate-600 rounded-xs text-[11px]"
                      >
                        Close Player
                      </button>
                    </div>
                    <video
                      key={playingCctvEvidence.evidence_id}
                      controls
                      autoPlay
                      src={`/api/evidence/digital/stream/${encodeURIComponent(
                        playingCctvEvidence.evidence_id
                      )}`}
                      className="w-full max-h-80 bg-black rounded-xs"
                    />
                  </div>
                )}

                {sqliteEvidence.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 font-mono">
                    No SQLite CCTV recordings or digital vault items attached to this case yet.
                  </div>
                ) : (
                  <table className="table-records">
                    <thead>
                      <tr>
                        <th>Evidence ID</th>
                        <th>Source &amp; File</th>
                        <th>Camera / Custody Info</th>
                        <th>SHA-256 Verification</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sqliteEvidence.map((item) => (
                        <tr key={item.evidence_id}>
                          <td className="font-mono font-bold text-[11px] text-slate-900 whitespace-nowrap">
                            {item.evidence_id}
                            <div className="text-[10px] font-normal text-slate-500">
                              {item.status}
                            </div>
                          </td>
                          <td className="text-xs">
                            <div className="font-semibold text-slate-900">
                              {item.file_name}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {item.description}
                            </div>
                          </td>
                          <td className="text-xs text-slate-700">
                            {item.source_type === "CCTV_RECORDING" ? (
                              <div>
                                <div className="font-mono font-semibold">
                                  {item.camera_id} ({item.recording_date} {item.recording_time})
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {item.camera_location}
                                </div>
                              </div>
                            ) : (
                              <div>
                                Digital Evidence • Uploaded by {item.uploaded_by_name}
                              </div>
                            )}
                          </td>
                          <td className="text-xs">
                            <div className="font-mono text-[10px] text-slate-600">
                              {item.sha256_hash?.slice(0, 18)}...
                            </div>
                            <span
                              className={`badge-stamp mt-1 inline-block ${
                                item.latest_verification?.result === "Verified"
                                  ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                                  : item.latest_verification?.result === "Failed" ||
                                    item.latest_verification?.result === "File Not Found"
                                  ? "border-red-700 bg-red-50 text-red-900"
                                  : "border-slate-500 bg-slate-50 text-slate-700"
                              }`}
                            >
                              {item.latest_verification?.result || "Not Yet Verified"}
                            </span>
                          </td>
                          <td className="whitespace-nowrap space-x-1.5">
                            {item.source_type === "CCTV_RECORDING" && (
                              <button
                                type="button"
                                onClick={() => setPlayingCctvEvidence(item)}
                                className="px-2 py-1 text-[10px] font-mono font-semibold bg-[#0F172A] text-white rounded-xs"
                              >
                                Play
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={verifyingSqliteId === item.evidence_id}
                              onClick={async () => {
                                setVerifyingSqliteId(item.evidence_id);
                                try {
                                  const vRes = await fetch(
                                    `/api/evidence/digital/${encodeURIComponent(
                                      item.evidence_id
                                    )}/verify`,
                                    { method: "POST" }
                                  );
                                  const vData = await vRes.json();
                                  if (vRes.ok) {
                                    setVerifyAlert({
                                      result:
                                        vData.result === "Verified"
                                          ? "PASSED"
                                          : "TAMPERED_ALERT",
                                      message: `${vData.evidence_id}: ${vData.result} — ${vData.notes}`,
                                      expectedHash: vData.original_hash,
                                      computedHash: vData.calculated_hash,
                                      fileName: vData.file_name,
                                    });
                                    await refreshData();
                                  }
                                } finally {
                                  setVerifyingSqliteId(null);
                                }
                              }}
                              className="px-2 py-1 text-[10px] font-mono font-semibold bg-[#F1EFEA] hover:bg-[#8C733E] hover:text-white border border-[#D8D5CD] text-slate-800 rounded-xs"
                            >
                              {verifyingSqliteId === item.evidence_id
                                ? "Checking..."
                                : "Verify SHA-256"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: Case-Link Analysis & Investigation Timeline */}
          {activeTab === "links_timeline" && (
            <div className="space-y-6">
              {/* Case-Link Network Graph */}
              <div className="bg-white border border-[#D8D5CD] rounded-xs p-5">
                <div className="pb-3 mb-4 border-b border-[#E8E5DE] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                      Cross-Station Syndicate Topology
                    </span>
                    <h3 className="font-serif text-base font-bold text-slate-900 mt-0.5">
                      Case-Link Analysis Graph
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[10px] font-mono">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block"></span> Confirmed Link</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span> Vector Lead</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-600 inline-block"></span> CCTV Lead</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"></span> Rejected</span>
                  </div>
                </div>

                <div className="bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs p-3 overflow-x-auto">
                  <svg viewBox="0 0 720 280" className="w-full max-w-3xl mx-auto h-64">
                    {/* Center Case Node */}
                    {linkedNodes.map((node, i) => {
                      const total = Math.max(1, linkedNodes.length);
                      const angle = ((i / total) * Math.PI * 1.4) - Math.PI * 0.7;
                      const nx = 360 + Math.cos(angle) * 230;
                      const ny = 140 + Math.sin(angle) * 95;
                      const stroke =
                        node.linkType === "CONFIRMED"
                          ? "#059669"
                          : node.linkType === "REJECTED"
                          ? "#DC2626"
                          : "#D97706";
                      const dash = node.linkType === "CONFIRMED" ? undefined : "4 3";
                      return (
                        <g key={node.complaintId}>
                          <line x1={360} y1={140} x2={nx} y2={ny} stroke={stroke} strokeWidth={2} strokeDasharray={dash} />
                          <rect x={nx - 72} y={ny - 22} width={144} height={44} rx={3} fill="#FFFFFF" stroke={stroke} strokeWidth={1.5} />
                          <text x={nx} y={ny - 4} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0F172A" fontFamily="monospace">
                            {node.complaintNumber}
                          </text>
                          <text x={nx} y={ny + 11} textAnchor="middle" fontSize="9" fill="#475569" fontFamily="sans-serif">
                            {node.station.replace(" (demo)", "")} • {Math.round(node.similarityScore * 100)}%
                          </text>
                        </g>
                      );
                    })}
                    {cctvLeads.map((lead, idx) => {
                      const cx = 140 + idx * 180;
                      const cy = 248;
                      return (
                        <g key={lead.id}>
                          <line x1={360} y1={140} x2={cx} y2={cy} stroke="#0284C7" strokeWidth={2} />
                          <rect x={cx - 72} y={cy - 18} width={144} height={36} rx={3} fill="#F0F9FF" stroke="#0284C7" strokeWidth={1.5} />
                          <text x={cx} y={cy - 2} textAnchor="middle" fontSize="9.5" fontWeight="bold" fill="#0369A1" fontFamily="monospace">
                            CCTV: {lead.cameraId}
                          </text>
                          <text x={cx} y={cy + 11} textAnchor="middle" fontSize="8.5" fill="#334155" fontFamily="sans-serif">
                            {lead.verificationStatus}
                          </text>
                        </g>
                      );
                    })}
                    {/* Primary Case Hub */}
                    <rect x={282} y={114} width={156} height={52} rx={4} fill="#0F172A" stroke="#8C733E" strokeWidth={2} />
                    <text x={360} y={136} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#F8F7F4" fontFamily="monospace">
                      {kase.caseNumber}
                    </text>
                    <text x={360} y={152} textAnchor="middle" fontSize="9" fill="#D4AF37" fontFamily="sans-serif">
                      {kase.incidentType} • {kase.station.replace(" (demo)", "")}
                    </text>
                  </svg>
                </div>
              </div>

              {/* Chronological Investigation Timeline */}
              <div className="bg-white border border-[#D8D5CD] rounded-xs p-5">
                <div className="pb-3 mb-4 border-b border-[#E8E5DE] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                      End-to-End Chronology
                    </span>
                    <h3 className="font-serif text-base font-bold text-slate-900 mt-0.5">
                      Investigation Timeline
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {timeline.length} Events
                  </span>
                </div>

                {timeline.length === 0 ? (
                  <div className="text-xs font-mono text-slate-500 py-4 text-center">
                    No chronological events recorded yet.
                  </div>
                ) : (
                  <div className="relative pl-6 border-l-2 border-[#D8D5CD] space-y-4">
                    {timeline.map((ev) => (
                      <div key={ev.id} className="relative">
                        <span className="absolute -left-[31px] top-1 w-3 h-3 rounded-full bg-[#8C733E] border-2 border-white"></span>
                        <div className="bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs p-3 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#0F172A] text-white rounded-xs">
                                {ev.category}
                              </span>
                              <strong className="text-slate-900 font-serif text-sm">{ev.title}</strong>
                            </div>
                            <span className="font-mono text-[10px] text-slate-500">
                              {new Date(ev.timestamp).toLocaleString("en-GB")}
                            </span>
                          </div>
                          <p className="text-slate-700 font-sans leading-relaxed">{ev.description}</p>
                          {ev.actor && (
                            <div className="mt-1 text-[10px] font-mono text-slate-500">
                              Actor / Source: {ev.actor}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Original Complaint Narrative & AI Briefing Summary */}
          {activeTab === "narrative" && complaint && (
            <div className="bg-white border border-[#D8D5CD] rounded-xs p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E8E5DE]">
                <div>
                  <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                    Complainant Original Statement
                  </span>
                  <h3 className="font-serif text-lg font-bold text-slate-900 mt-0.5">
                    Citizen Statement under Section 154 CrPC
                  </h3>
                </div>
                <button
                  onClick={handleGenerateAiSummary}
                  disabled={summarizing}
                  className="px-3.5 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647] disabled:opacity-50"
                >
                  {summarizing ? "Generating Briefing..." : "Generate AI Briefing Summary"}
                </button>
              </div>

              <div className="p-4 bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs text-slate-800 text-xs leading-relaxed font-sans">
                {complaint.rawDescription}
              </div>

              {/* AI Briefing Summary */}
              {aiSummary && (
                <div className="border border-[#0F172A]/30 bg-[#F8FAFC] rounded-xs p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <StatusStamp status="AI BRIEFING • HUMAN REVIEW REQUIRED" type="ai" />
                    </div>
                    <span className="font-mono text-[10px] text-slate-500">
                      {aiSummary.modelUsed}
                    </span>
                  </div>
                  <div className="font-serif font-bold text-sm text-slate-900">
                    {aiSummary.headline}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-white p-3 border border-slate-200 rounded-xs">
                      <strong className="font-mono text-[10px] uppercase text-slate-500 block mb-1">
                        Key Factual Points
                      </strong>
                      <ul className="list-disc pl-4 space-y-1 text-slate-800">
                        {aiSummary.keyFacts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-white p-3 border border-slate-200 rounded-xs space-y-1.5">
                      <div>
                        <strong className="font-mono text-[10px] uppercase text-slate-500">Timeline: </strong>
                        <span className="text-slate-800">{aiSummary.timeline}</span>
                      </div>
                      <div>
                        <strong className="font-mono text-[10px] uppercase text-slate-500">Suspect Profile: </strong>
                        <span className="text-slate-800">{aiSummary.suspectProfile}</span>
                      </div>
                      <div>
                        <strong className="font-mono text-[10px] uppercase text-slate-500">Property / Loss: </strong>
                        <span className="text-slate-800">{aiSummary.propertyAndLoss}</span>
                      </div>
                    </div>
                  </div>
                  <div className="bg-white p-3 border border-slate-200 rounded-xs">
                    <strong className="font-mono text-[10px] uppercase text-slate-500 block mb-1">
                      Suggested Next Investigative Steps (Advisory)
                    </strong>
                    <ul className="list-decimal pl-4 space-y-1 text-slate-800">
                      {aiSummary.recommendedSteps.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Segregated AI Draft Record */}
              {complaint.aiDraftStructured && (
                <div className="border border-[#8C733E]/40 bg-[#FBF8F1] rounded-xs p-4">
                  <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#E6DAC5]">
                    <StatusStamp status="AI DRAFT" type="ai" />
                    <span className="font-mono text-[10px] text-slate-500">
                      Automated extraction archive (unmodified)
                    </span>
                  </div>
                  <pre className="text-[11px] font-mono text-slate-800 overflow-x-auto p-2 bg-white/70 border border-[#E6DAC5] rounded-xs">
                    {JSON.stringify(complaint.aiDraftStructured, null, 2)}
                  </pre>
                </div>
              )}

              {/* Confirmed Particulars */}
              <div className="border border-[#D8D5CD] rounded-xs p-4">
                <span className="text-[10px] font-mono uppercase font-bold text-slate-500 block mb-2">
                  Confirmed Structured Particulars
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-sans">
                  <div>
                    <span className="text-slate-500 block">Complainant:</span>
                    <strong className="text-slate-900">{complaint.complainantName} ({complaint.complainantPhone})</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Location:</span>
                    <strong className="text-slate-900">{complaint.location}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Incident Datetime:</span>
                    <strong className="text-slate-900">{complaint.incidentDatetime}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Items Reported:</span>
                    <strong className="text-slate-900">
                      {complaint.finalStructured?.items_stolen_or_damaged?.join(", ") || "N/A"}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Action Audit Trail */}
          {activeTab === "audit" && (
            <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
              <div className="p-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                <div>
                  <span className="font-serif font-bold text-slate-900 text-sm">
                    Investigative Action Audit Trail
                  </span>
                  <p className="text-[11px] text-slate-500 font-sans">
                    Every create, assign, status update, evidence deposit and review decision is immutably logged with actor, target and timestamp.
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-600 bg-white border border-[#D8D5CD] px-2 py-0.5 rounded-xs">
                  {auditLogs.length} Entries
                </span>
              </div>

              {auditLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 font-mono">
                  No audit logs recorded for this case target yet.
                </div>
              ) : (
                <table className="table-records">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Action Code</th>
                      <th>Officer / Actor</th>
                      <th>Role</th>
                      <th>Target Ref</th>
                      <th>Details Payload</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString("en-GB")}
                        </td>
                        <td>
                          <span className="font-mono font-bold text-[11px] text-slate-800 bg-[#F1EFEA] border border-[#D8D5CD] px-1.5 py-0.5 rounded-xs">
                            {log.action}
                          </span>
                        </td>
                        <td className="text-xs font-medium text-slate-900">
                          {log.actorName}
                        </td>
                        <td>
                          <span className="font-mono text-[10px] text-slate-600 uppercase">
                            {log.actorRole}
                          </span>
                        </td>
                        <td className="font-mono text-[11px] text-slate-700">
                          {log.targetLabel || log.targetId}
                        </td>
                        <td className="text-[11px] font-mono text-slate-600 max-w-xs truncate">
                          {JSON.stringify(log.details)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}

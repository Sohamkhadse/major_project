"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import { EmptyState } from "@/components/EmptyState";
import { Complaint, CasePriority, ComplaintAiSummary, SimilarComplaintResult } from "@/lib/types";

export default function InvestigatorComplaintsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);

  // Inspection & Duplicate / AI Summary Modal State
  const [inspectingComplaint, setInspectingComplaint] = useState<Complaint | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<SimilarComplaintResult[]>([]);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [briefingSummary, setBriefingSummary] = useState<ComplaintAiSummary | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);

  // Conversion Modal State
  const [convertingComplaint, setConvertingComplaint] = useState<Complaint | null>(null);
  const [priority, setPriority] = useState<CasePriority>("MEDIUM");
  const [summary, setSummary] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [investigators, setInvestigators] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [stationFilter, setStationFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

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

        const res = await fetch("/api/complaints");
        if (res.ok) {
          const data = await res.json();
          setComplaints(data.complaints || []);
        }

        if (userData.user.role === "ADMIN") {
          const usersRes = await fetch("/api/users");
          if (usersRes.ok) {
            const uData = await usersRes.json();
            const officers = (uData.users || []).filter(
              (u: any) => u.role === "INVESTIGATOR" || u.role === "ADMIN"
            );
            setInvestigators(officers);
          }
        }
      } catch (err) {
        console.error("Failed to load complaints:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  const handleOpenInspect = async (c: Complaint) => {
    setInspectingComplaint(c);
    setDuplicateMatches([]);
    setBriefingSummary(null);
    setCheckingDuplicates(true);
    setLoadingBriefing(true);
    try {
      const [dupRes, sumRes] = await Promise.all([
        fetch("/api/complaints/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawText: c.rawDescription,
            incidentType: c.incidentType,
            location: c.location,
            excludeComplaintId: c.id,
            limit: 4,
          }),
        }),
        fetch("/api/complaints/summarize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ complaintId: c.id }),
        }),
      ]);
      if (dupRes.ok) {
        const d = await dupRes.json();
        setDuplicateMatches(d.matches || []);
      }
      if (sumRes.ok) {
        const s = await sumRes.json();
        setBriefingSummary(s.summary || null);
      }
    } catch (err) {
      console.error("Inspect error:", err);
    } finally {
      setCheckingDuplicates(false);
      setLoadingBriefing(false);
    }
  };

  const handleOpenConvert = (c: Complaint) => {
    setConvertingComplaint(c);
    setPriority(c.incidentType === "CHAIN_SNATCHING" || c.incidentType === "HOUSE_BREAK_IN" ? "HIGH" : "MEDIUM");
    setSummary(`Initiate formal investigation into ${c.incidentType.replace(/_/g, " ")} reported at ${c.location}. Cross-reference modus operandi and examine surveillance logs.`);
    setError(null);
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingComplaint) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complaintId: convertingComplaint.id,
          priority,
          summary,
          ...(currentUser?.role === "ADMIN" && assignedToId ? { assignedToId } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create case");
      }

      router.push(`/investigator/cases/${data.case.id}`);
    } catch (err: any) {
      setError(err.message || "Failed to convert complaint");
      setSubmitting(false);
    }
  };

  const filtered = complaints.filter((c) => {
    if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
    if (stationFilter !== "ALL" && !c.station.toLowerCase().includes(stationFilter.toLowerCase())) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        c.complaintNumber.toLowerCase().includes(q) ||
        c.rawDescription.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.complainantName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-[#D8D5CD] gap-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#8C733E] font-semibold">
                Station Intake Log • Nagpur Central
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                Incoming Citizen Complaints
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Review submitted citizen narratives, examine preliminary AI drafts, and convert actionable complaints into formal investigation case dossiers.
              </p>
            </div>

            <Link
              href="/investigator/cases"
              className="px-3 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-slate-700"
            >
              ← Back to Active Cases
            </Link>
          </div>

          {/* Filters */}
          <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-sans">
            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Registration Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Complaints (Submitted & Converted)</option>
                <option value="SUBMITTED">SUBMITTED (Pending Conversion)</option>
                <option value="CONVERTED_TO_CASE">CONVERTED TO CASE</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Station Jurisdiction
              </label>
              <select
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Stations</option>
                <option value="Sitabuldi">Sitabuldi</option>
                <option value="Dharampeth">Dharampeth</option>
                <option value="Sadar">Sadar</option>
                <option value="Itwari">Itwari</option>
                <option value="Lakadganj">Lakadganj</option>
                <option value="Wardha Road">Wardha Road</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Search Complaints
              </label>
              <input
                type="text"
                placeholder="Number, narrative, complainant..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-slate-500">
              Loading complaints intake...
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No Complaints Found"
              description="No incoming complaints match the active filter criteria."
              showPhoto={false}
            />
          ) : (
            <div className="overflow-x-auto border border-[#D8D5CD] bg-white rounded-xs">
              <table className="table-records">
                <thead>
                  <tr>
                    <th>Complaint No.</th>
                    <th>Station</th>
                    <th>Incident Type</th>
                    <th>Complainant Details</th>
                    <th>Location & Narrative Excerpt</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((c) => (
                    <tr key={c.id}>
                      <td className="font-mono font-bold text-slate-900">
                        {c.complaintNumber}
                      </td>
                      <td>
                        <span className="font-medium text-slate-800 text-xs">{c.station}</span>
                      </td>
                      <td>
                        <span className="font-mono text-xs">{c.incidentType}</span>
                      </td>
                      <td>
                        <div className="text-slate-900 font-medium text-xs">{c.complainantName}</div>
                        <div className="text-[10px] font-mono text-slate-500">{c.complainantPhone}</div>
                      </td>
                      <td className="max-w-xs">
                        <div className="text-xs font-semibold text-slate-800 truncate">{c.location}</div>
                        <div className="text-[11px] text-slate-600 line-clamp-1 italic">
                          "{c.rawDescription}"
                        </div>
                      </td>
                      <td>
                        <StatusStamp status={c.status} type="complaint" />
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenInspect(c)}
                            className="px-2 py-1 text-[11px] font-mono bg-[#F1EFEA] hover:bg-[#E4E1D8] text-slate-800 border border-[#D8D5CD] rounded-xs whitespace-nowrap"
                          >
                            Inspect
                          </button>
                          {c.status === "SUBMITTED" ? (
                            <button
                              onClick={() => handleOpenConvert(c)}
                              className="px-2.5 py-1 text-[11px] font-sans font-semibold bg-[#8C733E] hover:bg-[#735E32] text-white rounded-xs border border-[#A38647] whitespace-nowrap"
                            >
                              + Convert
                            </button>
                          ) : (
                            <Link
                              href={c.caseId ? `/investigator/cases/${c.caseId}` : "#"}
                              className="px-2 py-1 text-[11px] font-mono font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xs hover:bg-indigo-100 whitespace-nowrap inline-block"
                            >
                              Case →
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Modal to Inspect Complaint, Duplicate/Similar Matches & AI Briefing */}
          {inspectingComplaint && (
            <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white border border-[#D8D5CD] rounded-xs max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-md space-y-4 text-xs">
                <div className="pb-3 border-b border-[#E8E5DE] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                      Complaint Triage & Duplicate Detection
                    </span>
                    <h3 className="font-serif text-lg font-bold text-slate-900">
                      {inspectingComplaint.complaintNumber} — {inspectingComplaint.incidentType}
                    </h3>
                  </div>
                  <button
                    onClick={() => setInspectingComplaint(null)}
                    className="p-1 text-slate-500 hover:text-slate-800 font-mono text-sm"
                  >
                    ✕
                  </button>
                </div>

                <div>
                  <strong className="font-mono text-[10px] uppercase text-slate-500 block mb-1">
                    Original Citizen Narrative
                  </strong>
                  <div className="p-3 bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs text-slate-800 leading-relaxed">
                    {inspectingComplaint.rawDescription}
                  </div>
                </div>

                {/* AI Investigator Briefing */}
                <div className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <StatusStamp status="AI BRIEFING • REVIEW REQUIRED" type="ai" />
                    <span className="font-mono text-[10px] text-slate-500">
                      {briefingSummary?.modelUsed || "Generating..."}
                    </span>
                  </div>
                  {loadingBriefing ? (
                    <div className="font-mono text-[11px] text-slate-500">Summarizing narrative...</div>
                  ) : briefingSummary ? (
                    <div className="space-y-1.5">
                      <div className="font-serif font-bold text-slate-900">{briefingSummary.headline}</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                        {briefingSummary.keyFacts.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                {/* Cross-Station Duplicate / Similar Complaint Check */}
                <div className="p-3 bg-[#FBF8F1] border border-[#8C733E]/40 rounded-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold uppercase text-[#8C733E]">
                      Cross-Station Duplicate & Similar-Complaint Check
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {checkingDuplicates ? "Scanning..." : `${duplicateMatches.length} Candidate(s)`}
                    </span>
                  </div>
                  {duplicateMatches.length === 0 && !checkingDuplicates ? (
                    <div className="text-[11px] text-slate-600 font-mono">
                      No high-similarity duplicates detected across stations.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {duplicateMatches.map((m) => (
                        <div key={m.complaint.id} className="bg-white border border-[#E6DAC5] p-2 rounded-xs">
                          <div className="flex items-center justify-between font-mono text-[11px]">
                            <span className="font-bold text-slate-900">
                              {m.complaint.complaintNumber} [{m.complaint.incidentType}] — {m.complaint.station}
                            </span>
                            <span className="font-bold text-[#8C733E]">
                              {Math.round(m.similarityScore * 100)}% similarity
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{m.reason}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[#E8E5DE] flex justify-end gap-2">
                  <button
                    onClick={() => setInspectingComplaint(null)}
                    className="px-3 py-1.5 border border-[#D8D5CD] bg-white text-slate-700 rounded-xs"
                  >
                    Close
                  </button>
                  {inspectingComplaint.status === "SUBMITTED" && (
                    <button
                      onClick={() => {
                        const target = inspectingComplaint;
                        setInspectingComplaint(null);
                        handleOpenConvert(target);
                      }}
                      className="px-3.5 py-1.5 bg-[#8C733E] text-white font-semibold rounded-xs"
                    >
                      + Convert to Case
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal to Convert Complaint into Case */}
          {convertingComplaint && (
            <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white border border-[#D8D5CD] rounded-xs max-w-lg w-full p-6 shadow-md">
                <div className="pb-3 mb-4 border-b border-[#E8E5DE] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                      Formal Investigation Docket
                    </span>
                    <h3 className="font-serif text-lg font-bold text-slate-900">
                      Convert to Police Case Dossier
                    </h3>
                  </div>
                  <button
                    onClick={() => setConvertingComplaint(null)}
                    className="p-1 text-slate-500 hover:text-slate-800 text-sm font-mono"
                  >
                    ✕
                  </button>
                </div>

                {error && (
                  <div className="mb-4 p-2.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xs">
                    {error}
                  </div>
                )}

                <form onSubmit={handleConvertSubmit} className="space-y-4 text-xs font-sans">
                  <div className="p-3 bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs space-y-1 text-xs">
                    <div>
                      <strong className="text-slate-600 font-mono text-[11px]">Complaint:</strong>{" "}
                      <span className="font-mono font-bold text-slate-900">{convertingComplaint.complaintNumber}</span>
                    </div>
                    <div>
                      <strong className="text-slate-600 font-mono text-[11px]">Station:</strong>{" "}
                      <span>{convertingComplaint.station}</span>
                    </div>
                    <div>
                      <strong className="text-slate-600 font-mono text-[11px]">Location:</strong>{" "}
                      <span>{convertingComplaint.location}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Case Priority Level *
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as CasePriority)}
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                    >
                      <option value="CRITICAL">CRITICAL — Serial Offence / Major Financial Loss</option>
                      <option value="HIGH">HIGH — Violent Snatching / Night Burglary</option>
                      <option value="MEDIUM">MEDIUM — Standard Property / Transit Theft</option>
                      <option value="LOW">LOW — Minor Shoplifting / Misplacement</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Initial Investigation Objective / Scope *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="Outline operational steps (e.g. CCTV analysis, informant check, similarity correlation)..."
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                    />
                  </div>

                  {currentUser?.role === "ADMIN" && (
                    <div>
                      <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                        Assign Investigating Officer (Admin Only)
                      </label>
                      <select
                        value={assignedToId}
                        onChange={(e) => setAssignedToId(e.target.value)}
                        className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                      >
                        <option value="">Unassigned (Assign Later)</option>
                        {investigators.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} ({inv.badgeNumber || inv.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#E8E5DE] flex items-center justify-between">
                    <span className="text-[10px] font-mono text-slate-500">
                      {currentUser?.role === "ADMIN" ? (
                        <>
                          Assigned IO:{" "}
                          <strong>
                            {investigators.find((i) => i.id === assignedToId)?.name ||
                              "Unassigned"}
                          </strong>
                        </>
                      ) : (
                        <>Created as Unassigned (Admin assigns Investigating Officer)</>
                      )}
                    </span>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConvertingComplaint(null)}
                        className="px-3 py-1.5 border border-[#D8D5CD] bg-white text-slate-700 rounded-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="px-4 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-xs font-semibold uppercase tracking-wider border border-slate-700 disabled:opacity-50"
                      >
                        {submitting ? "Creating..." : "Confirm & Create Case"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}

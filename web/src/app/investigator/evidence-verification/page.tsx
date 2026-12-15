"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";

interface EvidenceSummary {
  evidence_id: string;
  file_name: string;
  source_type: string;
  sha256_hash: string;
  uploaded_by_name: string;
  uploaded_at: string;
  case_number?: string | null;
}

interface VerificationOutcome {
  evidence_id: string;
  file_name: string;
  original_hash: string;
  calculated_hash: string | null;
  verification_datetime: string;
  result: "Verified" | "Failed" | "File Not Found";
  verified_by: string;
  notes: string;
}

interface VerificationHistoryRow {
  id: number;
  evidence_id: string;
  file_name?: string | null;
  original_hash: string;
  calculated_hash: string | null;
  result: "Verified" | "Failed" | "File Not Found";
  verified_by_id: string;
  verified_by_name: string;
  verified_at: string;
  notes: string;
}

function EvidenceVerificationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEvidenceId = searchParams.get("evidenceId") || "";

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [evidenceList, setEvidenceList] = useState<EvidenceSummary[]>([]);
  const [selectedId, setSelectedId] = useState(initialEvidenceId);
  const [history, setHistory] = useState<VerificationHistoryRow[]>([]);
  const [outcome, setOutcome] = useState<VerificationOutcome | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [evRes, histRes] = await Promise.all([
        fetch("/api/evidence/digital"),
        fetch("/api/evidence/digital/verification-history?limit=100"),
      ]);
      if (evRes.ok) {
        const evData = await evRes.json();
        const items: EvidenceSummary[] = evData.evidence || [];
        setEvidenceList(items);
        if (!selectedId && items.length > 0) {
          setSelectedId(initialEvidenceId || items[0].evidence_id);
        }
      }
      if (histRes.ok) {
        const hData = await histRes.json();
        setHistory(hData.history || []);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Unable to fetch evidence list or verification history.");
    } finally {
      setLoading(false);
    }
  }, [initialEvidenceId, selectedId]);

  useEffect(() => {
    async function init() {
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
      await loadData();
    }
    init();
  }, [router]);

  const runVerification = async (targetId?: string) => {
    const idToVerify = targetId || selectedId;
    if (!idToVerify) {
      setErrorMsg("Please select an evidence item to verify.");
      return;
    }
    setVerifying(true);
    setErrorMsg(null);
    setSelectedId(idToVerify);

    try {
      const res = await fetch(
        `/api/evidence/digital/${encodeURIComponent(idToVerify)}/verify`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "SHA-256 verification failed.");
        return;
      }
      setOutcome(data);
      await loadData();
    } catch (err) {
      console.error(err);
      setErrorMsg("Error contacting Python SHA-256 verification service.");
    } finally {
      setVerifying(false);
    }
  };

  const resultBadgeClass = (result: string) => {
    if (result === "Verified") {
      return "border-emerald-700 bg-emerald-50 text-emerald-900";
    }
    if (result === "Failed") {
      return "border-red-700 bg-red-50 text-red-900";
    }
    return "border-amber-700 bg-amber-50 text-amber-900";
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          <div className="mb-6 border-b border-[#D8D5CD] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#8C733E] font-semibold">
                Cryptographic File Integrity • Python hashlib.sha256()
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                SHA-256 Evidence Integrity Verification
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Recalculates the SHA-256 digest from actual file bytes on disk and compares it against the originally stored SQLite hash record.
              </p>
            </div>
            <Link
              href="/investigator/digital-evidence"
              className="px-3.5 py-2 bg-white border border-[#D8D5CD] text-slate-800 hover:bg-[#F1EFEA] text-xs font-semibold uppercase rounded-xs"
            >
              Manage Digital Evidence
            </Link>
          </div>

          {/* Forensic Scope Disclaimer */}
          <div className="mb-5 p-3.5 bg-[#FBF8F1] border border-[#8C733E]/50 rounded-xs text-xs text-slate-700">
            <strong className="font-mono text-[11px] uppercase text-[#8C733E] mr-1.5">
              Verification Scope Notice:
            </strong>
            A <strong>Verified</strong> result confirms that the current file bytes on storage match the SHA-256 digest computed when the evidence was uploaded. Cryptographic hashing verifies file non-alteration since ingestion, not the original provenance or authenticity of the external recording.
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs font-mono rounded-xs">
              [ERROR] {errorMsg}
            </div>
          )}

          {/* Selection & Trigger Card */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs p-5 mb-6 text-xs">
            <h2 className="font-serif text-base font-bold text-slate-900 mb-3">
              Select Evidence File to Verify
            </h2>
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                  Evidence Record (Evidence ID • File Name)
                </label>
                <select
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="w-full p-2.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                >
                  <option value="">-- Select Evidence Item --</option>
                  {evidenceList.map((ev) => (
                    <option key={ev.evidence_id} value={ev.evidence_id}>
                      {ev.evidence_id} — {ev.file_name} (
                      {ev.source_type === "CCTV_RECORDING" ? "CCTV" : "Digital"})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={verifying || !selectedId}
                onClick={() => runVerification()}
                className="px-5 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold uppercase tracking-wider rounded-xs disabled:opacity-50"
              >
                {verifying ? "Reading Disk & Hashing..." : "Recalculate & Verify SHA-256"}
              </button>
            </div>
          </div>

          {/* Live Verification Comparison Result */}
          {outcome && (
            <div
              className={`mb-6 border rounded-xs p-5 text-xs ${
                outcome.result === "Verified"
                  ? "bg-emerald-50/60 border-emerald-400"
                  : outcome.result === "Failed"
                  ? "bg-red-50/70 border-red-400"
                  : "bg-amber-50/70 border-amber-400"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-black/10">
                <div>
                  <div className="font-mono text-[10px] uppercase text-slate-600">
                    Cryptographic Integrity Check Result
                  </div>
                  <h3 className="font-serif text-lg font-bold text-slate-900">
                    {outcome.evidence_id} — {outcome.file_name}
                  </h3>
                </div>
                <span
                  className={`badge-stamp px-3 py-1 border rounded-xs font-mono text-xs uppercase font-bold ${resultBadgeClass(
                    outcome.result
                  )}`}
                >
                  {outcome.result}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="bg-white border border-[#D8D5CD] rounded-xs p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-500 mb-1">
                    Original Stored SHA-256 Hash
                  </div>
                  <div className="font-mono text-[11px] break-all text-slate-900">
                    {outcome.original_hash}
                  </div>
                </div>
                <div className="bg-white border border-[#D8D5CD] rounded-xs p-3">
                  <div className="font-mono text-[10px] uppercase text-slate-500 mb-1">
                    Newly Calculated SHA-256 Hash (from File Bytes)
                  </div>
                  <div className="font-mono text-[11px] break-all text-slate-900">
                    {outcome.calculated_hash || "File Not Found on Disk (cannot compute hash)"}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-700">
                <div>
                  Verification Timestamp:{" "}
                  <strong>{new Date(outcome.verification_datetime).toLocaleString()}</strong>
                </div>
                <div>
                  Verified By: <strong>{outcome.verified_by}</strong>
                </div>
              </div>
              <p className="mt-2 text-slate-800">{outcome.notes}</p>
            </div>
          )}

          {/* Verification History Table */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
              <h2 className="font-serif text-sm font-bold text-slate-900">
                Evidence Verification History ({history.length})
              </h2>
              <span className="font-mono text-[10px] text-slate-600">
                Table: evidence_verification_history
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center font-mono text-xs text-slate-500">
                Loading verification history...
              </div>
            ) : history.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No SHA-256 verification checks recorded yet. Select an evidence file above and run a check.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table-records w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F6] border-b border-[#D8D5CD] font-mono text-[10px] uppercase text-slate-600">
                      <th className="py-2.5 px-3">Date &amp; Time</th>
                      <th className="py-2.5 px-3">Evidence ID</th>
                      <th className="py-2.5 px-3">Result</th>
                      <th className="py-2.5 px-3">Original vs Calculated Hash</th>
                      <th className="py-2.5 px-3">Officer</th>
                      <th className="py-2.5 px-3 text-right">Re-Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E5DE]">
                    {history.map((row) => (
                      <tr key={row.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {new Date(row.verified_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {row.evidence_id}
                          {row.file_name && (
                            <div className="text-[10px] font-normal text-slate-500 truncate max-w-[160px]">
                              {row.file_name}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`badge-stamp px-2 py-0.5 border rounded-xs font-mono text-[10px] uppercase font-semibold ${resultBadgeClass(
                              row.result
                            )}`}
                          >
                            {row.result}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[10px] text-slate-700">
                          <div>Orig: {row.original_hash.slice(0, 24)}...</div>
                          <div>
                            Calc:{" "}
                            {row.calculated_hash
                              ? `${row.calculated_hash.slice(0, 24)}...`
                              : "File Not Found"}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {row.verified_by_name}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => runVerification(row.evidence_id)}
                            className="px-2.5 py-1 bg-white border border-[#D8D5CD] hover:bg-[#F1EFEA] rounded-xs font-semibold text-[11px]"
                          >
                            Re-Verify
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default function EvidenceVerificationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center font-mono text-xs text-slate-600">
          Loading Evidence Verification console...
        </div>
      }
    >
      <EvidenceVerificationContent />
    </Suspense>
  );
}


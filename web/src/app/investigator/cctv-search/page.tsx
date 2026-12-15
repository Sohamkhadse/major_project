"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { EmptyState } from "@/components/EmptyState";

interface SearchRecording {
  evidence_id: string;
  file_name: string;
  file_size: number;
  sha256_hash: string;
  description: string;
  tags: string;
  status: string;
  uploaded_by_name: string;
  uploaded_at: string;
  camera_id: string;
  camera_name?: string;
  camera_location: string;
  recording_date: string;
  recording_time: string;
  linked_cases?: Array<{ case_id: string; case_number: string }>;
  ai_human_verified: string;
}

function CctvSearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCam = searchParams.get("camera_id") || "";

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [recordings, setRecordings] = useState<SearchRecording[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Explicit search fields requested in Section 6
  const [q, setQ] = useState("");
  const [cameraId, setCameraId] = useState(initialCam);
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [timeFilter, setTimeFilter] = useState("");
  const [caseId, setCaseId] = useState("");
  const [evidenceId, setEvidenceId] = useState("");
  const [tags, setTags] = useState("");

  const runSearch = useCallback(
    async (overrideParams?: Record<string, string>) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const vals = overrideParams || {
          q,
          camera_id: cameraId,
          location,
          date_from: dateFrom,
          date_to: dateTo,
          time_filter: timeFilter,
          case_id: caseId,
          evidence_id: evidenceId,
          tags,
        };

        const qs = new URLSearchParams();
        for (const [k, v] of Object.entries(vals)) {
          if (v && v.trim()) qs.set(k, v.trim());
        }

        const res = await fetch(`/api/cctv/recordings?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Search failed.");
          return;
        }
        setRecordings(data.recordings || []);
      } catch (err) {
        console.error("Search error:", err);
        setErrorMsg("Unable to query CCTV evidence index.");
      } finally {
        setLoading(false);
      }
    },
    [q, cameraId, location, dateFrom, dateTo, timeFilter, caseId, evidenceId, tags]
  );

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
      await runSearch({ camera_id: initialCam });
    }
    init();
  }, [router]);

  const handleReset = () => {
    setQ("");
    setCameraId("");
    setLocation("");
    setDateFrom("");
    setDateTo("");
    setTimeFilter("");
    setCaseId("");
    setEvidenceId("");
    setTags("");
    runSearch({});
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          <div className="relative bg-[#0F172A] border border-[#D8D5CD] rounded-xs overflow-hidden p-5 mb-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="absolute inset-0 z-0 opacity-25 grayscale contrast-110">
              <Image
                src="/images/police_command_center.jpg"
                alt="Police CCTV surveillance operations desk"
                fill
                className="object-cover"
              />
            </div>
            <div className="relative z-10">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                CCTV Evidence Search Index • SQLite Metadata Query
              </div>
              <h1 className="font-serif text-2xl font-bold text-white mt-0.5">
                CCTV Evidence Search Console
              </h1>
              <p className="text-xs text-slate-200 mt-1 max-w-2xl">
                Search uploaded surveillance recordings by Camera ID, Camera Location, Date Range, Recording Time, Case ID, Evidence ID, or Evidence Tags.
              </p>
            </div>
            <Link
              href="/investigator/cctv-recordings"
              className="relative z-10 px-3.5 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647]"
            >
              + Upload New Recording
            </Link>
          </div>

          {/* Search Filters Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch();
            }}
            className="bg-white border border-[#D8D5CD] rounded-xs p-5 mb-6 space-y-4 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Keyword Search
                </label>
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="File name, notes, description..."
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Camera ID
                </label>
                <input
                  type="text"
                  value={cameraId}
                  onChange={(e) => setCameraId(e.target.value)}
                  placeholder="e.g., CAM-NGP-SBD-01"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Camera Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Sitabuldi, Itwari, Market"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Case ID / Case Number
                </label>
                <input
                  type="text"
                  value={caseId}
                  onChange={(e) => setCaseId(e.target.value)}
                  placeholder="e.g., CAS/2026/001 or case-01"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                />
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Recording Date From
                </label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Recording Date To
                </label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Recording Time
                </label>
                <input
                  type="text"
                  value={timeFilter}
                  onChange={(e) => setTimeFilter(e.target.value)}
                  placeholder="e.g., 14:30 or 22:"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Evidence ID
                </label>
                <input
                  type="text"
                  value={evidenceId}
                  onChange={(e) => setEvidenceId(e.target.value)}
                  placeholder="e.g., EVD-2026-00001"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Evidence Tags
                </label>
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="e.g., vehicle, night, intersection"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                />
              </div>
              <div className="sm:col-span-2 flex items-end justify-end gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2 bg-white border border-[#D8D5CD] text-slate-700 hover:bg-[#F1EFEA] rounded-xs"
                >
                  Clear Filters
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold uppercase tracking-wider rounded-xs"
                >
                  Search Evidence
                </button>
              </div>
            </div>
          </form>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs font-mono rounded-xs">
              [ERROR] {errorMsg}
            </div>
          )}

          {/* Matching Recordings Results Table */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
              <h2 className="font-serif text-sm font-bold text-slate-900">
                Matching CCTV Recordings ({recordings.length})
              </h2>
              <span className="font-mono text-[10px] text-slate-600">
                SHA-256 Sealed Evidence Index
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center font-mono text-xs text-slate-500">
                Querying CCTV recordings...
              </div>
            ) : recordings.length === 0 ? (
              <EmptyState
                title="No Matching Recordings Found"
                description="No uploaded CCTV recordings matched your search filters. Adjust date range, camera location, or tags."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-records w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F6] border-b border-[#D8D5CD] font-mono text-[10px] uppercase text-slate-600">
                      <th className="py-2.5 px-4">Evidence ID</th>
                      <th className="py-2.5 px-4">Camera &amp; Location</th>
                      <th className="py-2.5 px-4">Date &amp; Time</th>
                      <th className="py-2.5 px-4">File &amp; Tags</th>
                      <th className="py-2.5 px-4">Case</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E5DE]">
                    {recordings.map((rec) => (
                      <tr key={rec.evidence_id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {rec.evidence_id}
                          <div className="text-[10px] text-slate-500 font-normal">
                            {(rec.file_size / 1024).toFixed(1)} KB
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-slate-900">
                            {rec.camera_id}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {rec.camera_location}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          <div>{rec.recording_date}</div>
                          <div className="text-[11px] text-slate-500">
                            {rec.recording_time}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {rec.file_name}
                          </div>
                          <div className="text-[11px] text-slate-600 line-clamp-1">
                            {rec.description}
                          </div>
                          {rec.tags && (
                            <div className="text-[10px] font-mono text-[#8C733E] mt-0.5">
                              Tags: {rec.tags}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">
                          {rec.linked_cases && rec.linked_cases.length > 0 ? (
                            <div className="flex flex-col gap-0.5">
                              {rec.linked_cases.map((lc) => (
                                <Link
                                  key={lc.case_id}
                                  href={`/investigator/cases/${lc.case_id}`}
                                  className="text-[#8C733E] hover:underline font-semibold"
                                >
                                  {lc.case_number || lc.case_id}
                                </Link>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">Unlinked</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <Link
                            href={`/investigator/cctv-recordings?evidenceId=${encodeURIComponent(
                              rec.evidence_id
                            )}`}
                            className="px-2.5 py-1 bg-[#0F172A] text-white rounded-xs font-semibold text-[11px]"
                          >
                            Play Video
                          </Link>
                          <Link
                            href={`/investigator/evidence-verification?evidenceId=${encodeURIComponent(
                              rec.evidence_id
                            )}`}
                            className="px-2.5 py-1 bg-white border border-[#D8D5CD] text-slate-800 hover:bg-[#F1EFEA] rounded-xs font-semibold text-[11px]"
                          >
                            Verify SHA-256
                          </Link>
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

export default function CctvSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center font-mono text-xs text-slate-600">
          Loading CCTV Evidence Search...
        </div>
      }
    >
      <CctvSearchContent />
    </Suspense>
  );
}

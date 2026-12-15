"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { EmptyState } from "@/components/EmptyState";
import { Case } from "@/lib/types";

interface LinkedCaseRef {
  case_id: string;
  case_number: string;
  attached_by_name: string;
  attached_at: string;
  notes?: string;
}

interface DigitalEvidenceItem {
  evidence_id: string;
  source_type: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  sha256_hash: string;
  description: string;
  tags: string;
  status: "ACTIVE" | "UNDER_REVIEW" | "VERIFIED" | "FLAGGED" | "ARCHIVED";
  uploaded_by_id: string;
  uploaded_by_name: string;
  uploaded_at: string;
  case_id?: string | null;
  case_number?: string | null;
  camera_id?: string | null;
  camera_location?: string | null;
  recording_date?: string | null;
  recording_time?: string | null;
  latest_verification_result?: string | null;
  latest_verification_at?: string | null;
  linked_cases?: LinkedCaseRef[];
}

function DigitalEvidenceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialEvidenceId = searchParams.get("evidenceId");

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [evidenceList, setEvidenceList] = useState<DigitalEvidenceItem[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [selected, setSelected] = useState<DigitalEvidenceItem | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");

  // Upload state
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadDesc, setUploadDesc] = useState("");
  const [uploadTags, setUploadTags] = useState("");
  const [uploadCaseId, setUploadCaseId] = useState("");
  const [uploading, setUploading] = useState(false);

  // Edit details / attach case state
  const [editDesc, setEditDesc] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editStatus, setEditStatus] = useState("ACTIVE");
  const [attachCaseId, setAttachCaseId] = useState("");
  const [attachNotes, setAttachNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const syncSelectedFields = (item: DigitalEvidenceItem | null) => {
    setSelected(item);
    if (item) {
      setEditDesc(item.description || "");
      setEditTags(item.tags || "");
      setEditStatus(item.status || "ACTIVE");
    }
  };

  const loadEvidence = useCallback(
    async (focusId?: string | null, overrides?: { q?: string; status?: string; source?: string }) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        const qVal = overrides?.q !== undefined ? overrides.q : q;
        const stVal = overrides?.status !== undefined ? overrides.status : statusFilter;
        const srcVal = overrides?.source !== undefined ? overrides.source : sourceFilter;

        if (qVal.trim()) qs.set("q", qVal.trim());
        if (stVal !== "ALL") qs.set("status", stVal);
        if (srcVal !== "ALL") qs.set("source_type", srcVal);

        const res = await fetch(`/api/evidence/digital?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.error || "Failed to load digital evidence.");
          return;
        }
        const items: DigitalEvidenceItem[] = data.evidence || [];
        setEvidenceList(items);

        const targetId = focusId || selected?.evidence_id || initialEvidenceId;
        if (targetId) {
          const found = items.find((i) => i.evidence_id === targetId);
          if (found) {
            // Fetch detailed item (includes linked_cases)
            const detRes = await fetch(
              `/api/evidence/digital/${encodeURIComponent(found.evidence_id)}`
            );
            if (detRes.ok) {
              const detData = await detRes.json();
              syncSelectedFields(detData.evidence);
            } else {
              syncSelectedFields(found);
            }
            return;
          }
        }
        if (items.length > 0 && !selected) {
          const detRes = await fetch(
            `/api/evidence/digital/${encodeURIComponent(items[0].evidence_id)}`
          );
          if (detRes.ok) {
            const detData = await detRes.json();
            syncSelectedFields(detData.evidence);
          } else {
            syncSelectedFields(items[0]);
          }
        }
      } catch (err) {
        console.error(err);
        setErrorMsg("Unable to connect to Digital Evidence service.");
      } finally {
        setLoading(false);
      }
    },
    [q, statusFilter, sourceFilter, selected?.evidence_id, initialEvidenceId]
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

      const caseRes = await fetch("/api/cases");
      if (caseRes.ok) {
        const cData = await caseRes.json();
        setCases(cData.cases || []);
      }

      await loadEvidence(initialEvidenceId, { q: "", status: "ALL", source: "ALL" });
    }
    init();
  }, [router]);

  const handleSelectItem = async (item: DigitalEvidenceItem) => {
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/evidence/digital/${encodeURIComponent(item.evidence_id)}`
      );
      if (res.ok) {
        const data = await res.json();
        syncSelectedFields(data.evidence);
      } else {
        syncSelectedFields(item);
      }
    } catch {
      syncSelectedFields(item);
    }
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBannerMsg(null);
    if (!uploadFile) {
      setErrorMsg("Please choose an evidence file to upload.");
      return;
    }

    setUploading(true);
    try {
      const chosenCase = cases.find((c) => c.id === uploadCaseId);
      const fd = new FormData();
      fd.append("file", uploadFile);
      fd.append("description", uploadDesc.trim() || "Digital evidence file");
      fd.append("tags", uploadTags.trim());
      fd.append("case_id", uploadCaseId);
      fd.append("case_number", chosenCase?.caseNumber || "");

      const res = await fetch("/api/evidence/digital", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Upload failed.");
        return;
      }

      const ev: DigitalEvidenceItem = data.evidence;
      setBannerMsg(
        `Evidence ${ev.evidence_id} stored and sealed with SHA-256: ${ev.sha256_hash}`
      );
      setUploadFile(null);
      setUploadDesc("");
      setUploadTags("");
      setShowUpload(false);
      await loadEvidence(ev.evidence_id);
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to upload digital evidence.");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await fetch(
        `/api/evidence/digital/${encodeURIComponent(selected.evidence_id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            description: editDesc.trim(),
            tags: editTags.trim(),
            status: editStatus,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to update metadata.");
        return;
      }
      setBannerMsg(`Updated metadata/status for ${selected.evidence_id}.`);
      syncSelectedFields(data.evidence);
      await loadEvidence(selected.evidence_id);
    } catch (err) {
      console.error(err);
      setErrorMsg("Error saving metadata.");
    } finally {
      setSaving(false);
    }
  };

  const handleAttachToCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !attachCaseId) return;
    setSaving(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await fetch(
        `/api/cases/${encodeURIComponent(attachCaseId)}/evidence`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            evidence_id: selected.evidence_id,
            notes: attachNotes.trim(),
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to associate evidence with case.");
        return;
      }
      setBannerMsg(
        `Associated ${selected.evidence_id} with case ${
          cases.find((c) => c.id === attachCaseId)?.caseNumber || attachCaseId
        }.`
      );
      setAttachNotes("");
      await handleSelectItem(selected);
      await loadEvidence(selected.evidence_id);
    } catch (err) {
      console.error(err);
      setErrorMsg("Error linking case.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D8D5CD] pb-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#8C733E] font-semibold">
                Chain of Custody Vault • SQLite + SHA-256 Digest
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                Digital Evidence Management
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Inspect uploaded evidence files, track custody status, edit descriptions, and associate evidence records with police case dossiers.
              </p>
            </div>
            <button
              onClick={() => setShowUpload((s) => !s)}
              className="px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs"
            >
              {showUpload ? "Close Uploader" : "+ Upload Digital Evidence"}
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs font-mono rounded-xs">
              [ERROR] {errorMsg}
            </div>
          )}
          {bannerMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-mono rounded-xs">
              [OK] {bannerMsg}
            </div>
          )}

          {/* Upload Digital Evidence Form */}
          {showUpload && (
            <form
              onSubmit={handleUploadEvidence}
              className="mb-6 bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-4 text-xs"
            >
              <div className="pb-2 border-b border-[#E8E5DE] flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-slate-900">
                  Upload Digital Evidence File
                </h2>
                <span className="font-mono text-[10px] text-slate-500">
                  Original file preserved • SHA-256 hashed on ingest
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Evidence File *
                  </label>
                  <input
                    type="file"
                    required
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Associate with Case (Optional)
                  </label>
                  <select
                    value={uploadCaseId}
                    onChange={(e) => setUploadCaseId(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="">-- Unlinked / Standalone --</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.caseNumber} ({c.station})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Tags
                  </label>
                  <input
                    type="text"
                    value={uploadTags}
                    onChange={(e) => setUploadTags(e.target.value)}
                    placeholder="forensic, call-log, statement"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Evidence Description *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadDesc}
                    onChange={(e) => setUploadDesc(e.target.value)}
                    placeholder="Describe origin, seizure memo reference, and custody context..."
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-3 py-1.5 bg-white border border-[#D8D5CD] rounded-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs"
                >
                  {uploading ? "Hashing & Storing..." : "Upload Evidence"}
                </button>
              </div>
            </form>
          )}

          {/* Filter Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadEvidence();
            }}
            className="bg-white border border-[#D8D5CD] rounded-xs p-4 mb-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end text-xs"
          >
            <div className="flex-1">
              <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                Search Evidence (ID, Filename, Description, Officer, Tags)
              </label>
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search EVD-2026-..., filename, tag..."
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              />
            </div>
            <div className="w-full sm:w-44">
              <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                Custody Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatusFilter(val);
                  loadEvidence(null, { status: val });
                }}
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="FLAGGED">FLAGGED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </select>
            </div>
            <div className="w-full sm:w-44">
              <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                Source Type
              </label>
              <select
                value={sourceFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSourceFilter(val);
                  loadEvidence(null, { source: val });
                }}
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              >
                <option value="ALL">All Types</option>
                <option value="CCTV_RECORDING">CCTV Recording</option>
                <option value="DIGITAL_FILE">Digital File</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[#0F172A] text-white font-semibold uppercase rounded-xs"
            >
              Filter
            </button>
          </form>

          {/* Master-Detail Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Evidence List */}
            <div className="lg:col-span-7 bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
              <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                <h2 className="font-serif text-sm font-bold text-slate-900">
                  Registered Digital Evidence ({evidenceList.length})
                </h2>
                <span className="font-mono text-[10px] text-slate-600">
                  Click row to inspect custody record
                </span>
              </div>

              {loading ? (
                <div className="p-8 text-center font-mono text-xs text-slate-500">
                  Loading evidence locker...
                </div>
              ) : evidenceList.length === 0 ? (
                <EmptyState
                  title="No Digital Evidence Records"
                  description="Upload a digital evidence file or CCTV recording to populate the repository."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="table-records w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F6] border-b border-[#D8D5CD] font-mono text-[10px] uppercase text-slate-600">
                        <th className="py-2.5 px-3">Evidence ID</th>
                        <th className="py-2.5 px-3">File &amp; Officer</th>
                        <th className="py-2.5 px-3">Uploaded</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E5DE]">
                      {evidenceList.map((ev) => {
                        const isSel = selected?.evidence_id === ev.evidence_id;
                        return (
                          <tr
                            key={ev.evidence_id}
                            onClick={() => handleSelectItem(ev)}
                            className={`cursor-pointer transition-colors ${
                              isSel ? "bg-[#FBF8F1]" : "hover:bg-[#FAF9F6]"
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                              {ev.evidence_id}
                              <div className="text-[10px] font-normal text-slate-500">
                                {ev.source_type === "CCTV_RECORDING" ? "CCTV Video" : "Digital File"}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900 truncate max-w-[200px]">
                                {ev.file_name}
                              </div>
                              <div className="text-[11px] text-slate-600">
                                By {ev.uploaded_by_name}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {new Date(ev.uploaded_at).toLocaleDateString()}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`badge-stamp px-2 py-0.5 border rounded-xs font-mono text-[10px] font-semibold ${
                                  ev.status === "VERIFIED"
                                    ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                                    : ev.status === "FLAGGED"
                                    ? "border-red-700 bg-red-50 text-red-900"
                                    : "border-slate-500 bg-slate-50 text-slate-700"
                                }`}
                              >
                                {ev.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Inspector & Case Association Panel */}
            <div className="lg:col-span-5 space-y-5">
              {selected ? (
                <div className="bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-4 text-xs">
                  <div className="pb-2 border-b border-[#E8E5DE] flex items-center justify-between">
                    <div>
                      <div className="font-mono text-[10px] uppercase text-[#8C733E] font-semibold">
                        Evidence Dossier
                      </div>
                      <h3 className="font-serif text-base font-bold text-slate-900">
                        {selected.evidence_id}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      {selected.source_type === "CCTV_RECORDING" && (
                        <Link
                          href={`/investigator/cctv-recordings?evidenceId=${encodeURIComponent(
                            selected.evidence_id
                          )}`}
                          className="px-2.5 py-1 bg-[#0F172A] text-white font-semibold rounded-xs text-[11px]"
                        >
                          Play Video
                        </Link>
                      )}
                      <Link
                        href={`/investigator/evidence-verification?evidenceId=${encodeURIComponent(
                          selected.evidence_id
                        )}`}
                        className="px-2.5 py-1 bg-[#8C733E] text-white font-semibold rounded-xs text-[11px]"
                      >
                        Verify Hash
                      </Link>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="font-mono text-[10px] uppercase text-slate-500">
                        Original Filename &amp; Size:
                      </span>
                      <div className="font-semibold text-slate-900">
                        {selected.file_name} ({(selected.file_size / 1024).toFixed(1)} KB)
                      </div>
                    </div>
                    <div>
                      <span className="font-mono text-[10px] uppercase text-slate-500">
                        Uploaded By &amp; Timestamp:
                      </span>
                      <div className="text-slate-800">
                        {selected.uploaded_by_name} ({selected.uploaded_by_id}) on{" "}
                        {new Date(selected.uploaded_at).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <span className="font-mono text-[10px] uppercase text-slate-500">
                        Stored SHA-256 Digest:
                      </span>
                      <div className="font-mono text-[11px] bg-[#FAF9F6] border border-[#E8E5DE] p-1.5 rounded-xs break-all mt-0.5">
                        {selected.sha256_hash}
                      </div>
                    </div>
                    <div>
                      <a
                        href={`/api/evidence/digital/stream/${encodeURIComponent(
                          selected.evidence_id
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block font-mono text-[11px] text-[#8C733E] hover:underline font-semibold"
                      >
                        Open / Download Original Preserved File →
                      </a>
                    </div>
                  </div>

                  {/* Update Description / Status */}
                  <form
                    onSubmit={handleSaveMetadata}
                    className="pt-3 border-t border-[#E8E5DE] space-y-3"
                  >
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                        Track Evidence Status
                      </label>
                      <select
                        value={editStatus}
                        onChange={(e) => setEditStatus(e.target.value)}
                        className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                      >
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                        <option value="VERIFIED">VERIFIED</option>
                        <option value="FLAGGED">FLAGGED</option>
                        <option value="ARCHIVED">ARCHIVED</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                        Evidence Description
                      </label>
                      <textarea
                        rows={2}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                        Tags
                      </label>
                      <input
                        type="text"
                        value={editTags}
                        onChange={(e) => setEditTags(e.target.value)}
                        className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs"
                    >
                      Save Status &amp; Description
                    </button>
                  </form>

                  {/* Associate with Police Cases */}
                  <div className="pt-3 border-t border-[#E8E5DE] space-y-2.5">
                    <div className="font-mono text-[10px] uppercase font-semibold text-slate-600">
                      Associated Police Cases
                    </div>
                    {selected.linked_cases && selected.linked_cases.length > 0 ? (
                      <div className="space-y-1">
                        {selected.linked_cases.map((lc) => (
                          <div
                            key={`${lc.case_id}-${lc.attached_at}`}
                            className="p-2 bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs flex items-center justify-between"
                          >
                            <Link
                              href={`/investigator/cases/${lc.case_id}`}
                              className="font-mono font-semibold text-[#8C733E] hover:underline"
                            >
                              {lc.case_number || lc.case_id}
                            </Link>
                            <span className="text-[10px] text-slate-500">
                              Linked by {lc.attached_by_name}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-slate-500 italic">
                        Not associated with any police case yet.
                      </div>
                    )}

                    <form onSubmit={handleAttachToCase} className="space-y-2 pt-1">
                      <select
                        value={attachCaseId}
                        onChange={(e) => setAttachCaseId(e.target.value)}
                        required
                        className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                      >
                        <option value="">-- Select Case to Associate --</option>
                        {cases.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.caseNumber} ({c.station})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={attachNotes}
                        onChange={(e) => setAttachNotes(e.target.value)}
                        placeholder="Optional linkage note..."
                        className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                      />
                      <button
                        type="submit"
                        disabled={saving || !attachCaseId}
                        className="w-full py-1.5 bg-[#8C733E] text-white font-semibold rounded-xs disabled:opacity-50"
                      >
                        Associate Evidence with Case
                      </button>
                    </form>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-[#D8D5CD] rounded-xs p-6 text-center text-xs text-slate-500">
                  Select an evidence row to view metadata, edit custody status, or associate with a case.
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default function DigitalEvidencePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center font-mono text-xs text-slate-600">
          Loading Digital Evidence vault...
        </div>
      }
    >
      <DigitalEvidenceContent />
    </Suspense>
  );
}


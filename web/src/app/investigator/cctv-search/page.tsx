"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import { EmptyState } from "@/components/EmptyState";
import { CctvDetection, Case } from "@/lib/types";

interface SearchResultItem extends CctvDetection {
  matchScore?: number;
  matchReason?: string;
}

export default function CctvSearchPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [detections, setDetections] = useState<SearchResultItem[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);

  // Search filters
  const [query, setQuery] = useState("");
  const [stationFilter, setStationFilter] = useState("ALL");
  const [labelFilter, setLabelFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Upload & Analyze panel
  const [showUpload, setShowUpload] = useState(false);
  const [showBoxes, setShowBoxes] = useState(true);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [cameraId, setCameraId] = useState("CAM-NGP-SBD-09");
  const [cameraName, setCameraName] = useState("Sitabuldi Metro Gate Cam-09");
  const [uploadStation, setUploadStation] = useState("Sitabuldi (demo)");
  const [uploadLocation, setUploadLocation] = useState("Sitabuldi Metro Station Exit, Nagpur");
  const [linkCaseId, setLinkCaseId] = useState("");
  const [hintDescription, setHintDescription] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const runSearch = useCallback(async (overrideQ?: string) => {
    setLoading(true);
    try {
      const qVal = overrideQ !== undefined ? overrideQ : query;
      const params = new URLSearchParams();
      if (qVal.trim()) params.set("q", qVal.trim());
      if (stationFilter !== "ALL") params.set("station", stationFilter);
      if (labelFilter !== "ALL") params.set("label", labelFilter);
      if (statusFilter !== "ALL") params.set("verificationStatus", statusFilter);

      const res = await fetch(`/api/cctv/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDetections(data.detections || []);
      }
    } catch (err) {
      console.error("CCTV search error:", err);
    } finally {
      setLoading(false);
    }
  }, [query, stationFilter, labelFilter, statusFilter]);

  useEffect(() => {
    async function init() {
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

        const casesRes = await fetch("/api/cases");
        if (casesRes.ok) {
          const cData = await casesRes.json();
          setCases(cData.cases || []);
        }
        await runSearch("");
      } catch (e) {
        console.error(e);
      }
    }
    init();
  }, [router]);

  useEffect(() => {
    if (currentUser) {
      runSearch();
    }
  }, [stationFilter, labelFilter, statusFilter]);

  const handleAnalyzeUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      alert("Please select a CCTV image frame or video clip");
      return;
    }
    setAnalyzing(true);
    setBannerMsg(null);
    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("cameraId", cameraId);
      formData.append("cameraName", cameraName);
      formData.append("station", uploadStation);
      formData.append("location", uploadLocation);
      if (linkCaseId) formData.append("caseId", linkCaseId);
      if (hintDescription) formData.append("hintDescription", hintDescription);

      const res = await fetch("/api/cctv/analyze", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");

      setBannerMsg(
        `Indexed ${data.detection.cameraId} (${data.detection.detectedObjects.length} detection(s), SHA-256: ${data.detection.sha256Hash.slice(0, 16)}...)`
      );
      setUploadFile(null);
      setHintDescription("");
      setShowUpload(false);
      await runSearch();
    } catch (err: any) {
      alert(err.message || "Failed to index CCTV footage");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleVerifyLead = async (
    detectionId: string,
    verificationStatus: "VERIFIED_LEAD" | "DISMISSED",
    selectedCaseId?: string
  ) => {
    try {
      const res = await fetch(`/api/cctv/${detectionId}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verificationStatus,
          caseId: selectedCaseId || undefined,
          notes: `${verificationStatus} by ${currentUser?.name} via CCTV Evidence Search`,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Verification update failed");
      }
      await runSearch();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          {/* Documentary Command Center Header */}
          <div className="relative bg-[#0F172A] border border-[#D8D5CD] rounded-xs overflow-hidden p-5 mb-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="absolute inset-0 z-0 opacity-30 grayscale contrast-110">
              <Image
                src="/images/police_command_center.jpg"
                alt="Police CCTV surveillance operations desk"
                fill
                className="object-cover"
              />
            </div>
            <div className="relative z-10">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                Computer Vision Evidence Index • Process 5.0
              </div>
              <h1 className="font-serif text-2xl font-bold text-white mt-0.5">
                Searchable CCTV Evidence Console
              </h1>
              <p className="text-xs text-slate-200 mt-1 max-w-2xl">
                Search indexed surveillance frames by object class, color, camera ID, locality, or lighting condition. Every uploaded frame is sealed with a SHA-256 fingerprint.
              </p>
            </div>

            <button
              onClick={() => setShowUpload((s) => !s)}
              className="relative z-10 px-3.5 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647] self-start sm:self-auto"
            >
              {showUpload ? "✕ Close Uploader" : "+ Upload & Index CCTV Frame"}
            </button>
          </div>

          {/* Human-in-the-loop Warning Banner (per Report Section III & Table II) */}
          <div className="mb-5 p-3 bg-[#FBF8F1] border border-[#8C733E]/50 rounded-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="text-slate-700">
              <strong className="font-mono text-[11px] text-[#8C733E] uppercase mr-1.5">
                Forensic Lead Policy:
              </strong>
              Object detection accuracy depends on lighting, camera angle, and compression quality. Automated detections are investigative leads only and require human verification.
            </div>
            <span className="font-mono text-[10px] text-red-800 bg-red-50 border border-red-200 px-2 py-0.5 rounded-xs whitespace-nowrap font-semibold">
              MANDATORY OFFICER REVIEW
            </span>
          </div>

          {bannerMsg && (
            <div className="mb-5 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs rounded-xs font-mono">
              [INDEXED] {bannerMsg}
            </div>
          )}

          {/* Upload & OpenCV Analyze Form */}
          {showUpload && (
            <form
              onSubmit={handleAnalyzeUpload}
              className="mb-6 bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-4 text-xs"
            >
              <div className="pb-2 border-b border-[#E8E5DE] flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-slate-900">
                  Index New CCTV Frame or Video Clip (OpenCV + SHA-256)
                </h2>
                <span className="text-[10px] font-mono text-slate-500">
                  Supports JPG, PNG, MP4, AVI
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    CCTV Frame / Video File *
                  </label>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    required
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                    className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Camera ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={cameraId}
                    onChange={(e) => setCameraId(e.target.value)}
                    className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Station Jurisdiction *
                  </label>
                  <select
                    value={uploadStation}
                    onChange={(e) => setUploadStation(e.target.value)}
                    className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="Sitabuldi (demo)">Sitabuldi (demo)</option>
                    <option value="Dharampeth (demo)">Dharampeth (demo)</option>
                    <option value="Sadar (demo)">Sadar (demo)</option>
                    <option value="Itwari (demo)">Itwari (demo)</option>
                    <option value="Lakadganj (demo)">Lakadganj (demo)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Camera Location / Landmark *
                  </label>
                  <input
                    type="text"
                    required
                    value={uploadLocation}
                    onChange={(e) => setUploadLocation(e.target.value)}
                    className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Camera Name
                  </label>
                  <input
                    type="text"
                    value={cameraName}
                    onChange={(e) => setCameraName(e.target.value)}
                    className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Link to Case Dossier (Optional)
                  </label>
                  <select
                    value={linkCaseId}
                    onChange={(e) => setLinkCaseId(e.target.value)}
                    className="w-full p-1.5 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="">-- Unlinked / General Index --</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.caseNumber} ({c.incidentType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                  Capture Context / Officer Observation Hint (Optional)
                </label>
                <input
                  type="text"
                  value={hintDescription}
                  onChange={(e) => setHintDescription(e.target.value)}
                  placeholder="e.g. Two suspects on black Pulsar motorcycle exiting market lane"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={analyzing}
                  className="px-4 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white font-semibold uppercase tracking-wider rounded-xs border border-[#A38647] disabled:opacity-50"
                >
                  {analyzing ? "Running CV Detection & Hashing..." : "Analyze, Hash & Index Frame"}
                </button>
              </div>
            </form>
          )}

          {/* Search & Filter Controls */}
          <div className="bg-white border border-[#D8D5CD] p-4 rounded-xs mb-6 space-y-3 text-xs">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch();
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search CCTV index (e.g. 'black motorcycle sitabuldi', 'red scooter', 'helmet', 'white car')..."
                className="flex-1 p-2 border border-[#D8D5CD] bg-[#FAF9F6] rounded-xs text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold uppercase tracking-wider rounded-xs"
              >
                Search Footage
              </button>
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    runSearch("");
                  }}
                  className="px-3 py-2 border border-[#D8D5CD] bg-[#F1EFEA] text-slate-700 rounded-xs"
                >
                  Reset
                </button>
              )}
            </form>

            {/* Quick Query Chips & Box Overlay Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-slate-500 uppercase mr-1">Quick Queries:</span>
                {["black motorcycle", "helmet", "red scooter", "white car", "Sitabuldi", "Dharampeth"].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setQuery(chip);
                      runSearch(chip);
                    }}
                    className="px-2 py-0.5 bg-[#F1EFEA] hover:bg-[#E4E1D8] border border-[#D8D5CD] text-slate-800 rounded-xs"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showBoxes}
                  onChange={(e) => setShowBoxes(e.target.checked)}
                />
                <span>Show CV Bounding Boxes</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E8E5DE]">
              <div>
                <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                  Station Circle
                </label>
                <select
                  value={stationFilter}
                  onChange={(e) => setStationFilter(e.target.value)}
                  className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] rounded-xs"
                >
                  <option value="ALL">All Nagpur Stations</option>
                  <option value="Sitabuldi">Sitabuldi</option>
                  <option value="Dharampeth">Dharampeth</option>
                  <option value="Sadar">Sadar</option>
                  <option value="Itwari">Itwari</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                  Detected Object Class
                </label>
                <select
                  value={labelFilter}
                  onChange={(e) => setLabelFilter(e.target.value)}
                  className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] rounded-xs"
                >
                  <option value="ALL">All Object Classes</option>
                  <option value="motorcycle">Motorcycle / Two-Wheeler</option>
                  <option value="scooter">Scooter / Activa</option>
                  <option value="car">Car / Utility Van</option>
                  <option value="person">Person / Rider</option>
                  <option value="helmet">Helmet</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                  Officer Review Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] rounded-xs"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING_REVIEW">PENDING REVIEW</option>
                  <option value="VERIFIED_LEAD">VERIFIED LEAD</option>
                  <option value="DISMISSED">DISMISSED</option>
                </select>
              </div>
            </div>
          </div>

          {/* Results */}
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-slate-500">
              Searching indexed CCTV metadata store...
            </div>
          ) : detections.length === 0 ? (
            <EmptyState
              title="No Matching CCTV Detections"
              description="Try broader search terms (e.g., motorcycle, person, Sitabuldi) or upload a new CCTV frame to index."
              showPhoto={false}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {detections.map((d) => (
                <div
                  key={d.id}
                  className={`bg-white border rounded-xs overflow-hidden flex flex-col ${
                    d.verificationStatus === "VERIFIED_LEAD"
                      ? "border-emerald-500"
                      : d.verificationStatus === "DISMISSED"
                      ? "border-red-300 opacity-70"
                      : "border-[#D8D5CD]"
                  }`}
                >
                  {/* Frame or Video Preview with Toggleable Bounding Boxes */}
                  <div className="relative bg-slate-900 aspect-video overflow-hidden border-b border-[#D8D5CD]">
                    {d.mediaType === "video" || /\.(mp4|webm|mov|avi|mkv)$/i.test(d.framePath || "") ? (
                      <video
                        src={d.framePath}
                        poster={d.thumbnailPath}
                        controls
                        playsInline
                        muted
                        preload="metadata"
                        className="w-full h-full object-cover bg-black"
                      />
                    ) : (
                      <img
                        src={d.framePath}
                        alt={d.cameraName}
                        className="w-full h-full object-cover"
                      />
                    )}
                    {showBoxes &&
                      d.detectedObjects.map((obj, idx) => (
                        <div
                          key={idx}
                          style={{
                            left: `${obj.bbox[0]}%`,
                            top: `${obj.bbox[1]}%`,
                            width: `${obj.bbox[2]}%`,
                            height: `${obj.bbox[3]}%`,
                          }}
                          className="absolute border-2 border-amber-400 bg-amber-400/10 pointer-events-none"
                        >
                          <span className="absolute -top-4 left-0 bg-amber-500 text-slate-950 text-[9px] font-mono font-bold px-1 leading-tight whitespace-nowrap">
                            {obj.color ? `${obj.color} ` : ""}
                            {obj.label} {Math.round(obj.confidence * 100)}%
                          </span>
                        </div>
                      ))}
                    <div className="absolute top-2 left-2 pointer-events-none">
                      <span className="text-[9px] font-mono bg-slate-900/85 text-amber-300 px-1.5 py-0.5 rounded-xs border border-slate-700 uppercase">
                        {d.mediaType === "video" || /\.(mp4|webm|mov|avi|mkv)$/i.test(d.framePath || "")
                          ? "VIDEO CLIP"
                          : "CCTV FRAME"}
                      </span>
                    </div>
                    <div className="absolute top-2 right-2 pointer-events-none">
                      <span className="text-[9px] font-mono bg-slate-900/85 text-slate-100 px-1.5 py-0.5 rounded-xs border border-slate-700">
                        {d.lightingCondition} • Quality {Math.round(d.qualityScore * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Metadata & Actions */}
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-xs">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-[11px] font-bold text-[#8C733E]">
                            {d.cameraId} • {d.station}
                          </div>
                          <h3 className="font-serif font-bold text-sm text-slate-900">
                            {d.cameraName}
                          </h3>
                        </div>
                        <StatusStamp
                          status={d.verificationStatus}
                          type={d.verificationStatus === "VERIFIED_LEAD" ? "decision" : "case"}
                        />
                      </div>

                      <div className="text-[11px] text-slate-600">
                        <strong>Location:</strong> {d.location}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        Captured: {new Date(d.capturedAt).toLocaleString("en-GB")}
                      </div>

                      <p className="text-xs text-slate-800 bg-[#FAF9F6] p-2 border border-[#E8E5DE] rounded-xs">
                        {d.sceneDescription}
                      </p>

                      {/* Tags + Match Reason */}
                      <div className="flex flex-wrap gap-1">
                        {d.detectedObjects.map((o, i) => (
                          <span
                            key={i}
                            className="text-[10px] font-mono bg-[#F1EFEA] border border-[#D8D5CD] px-1.5 py-0.5 rounded-xs text-slate-800"
                          >
                            {o.color ? `${o.color} ` : ""}
                            {o.label} ({Math.round(o.confidence * 100)}%)
                          </span>
                        ))}
                      </div>

                      {d.matchReason && query.trim() && (
                        <div className="text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-xs">
                          {d.matchReason} (Relevance: {Math.round((d.matchScore || 0) * 100)}%)
                        </div>
                      )}

                      <div className="text-[10px] font-mono text-slate-500 truncate" title={d.sha256Hash}>
                        SHA-256: {d.sha256Hash}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E8E5DE] flex flex-wrap items-center justify-between gap-2">
                      {d.caseId ? (
                        <Link
                          href={`/investigator/cases/${d.caseId}`}
                          className="text-[11px] font-mono text-indigo-700 hover:underline font-semibold"
                        >
                          Linked Case Dossier →
                        </Link>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-400">
                          Not yet linked to a case
                        </span>
                      )}

                      <div className="flex items-center gap-1.5">
                        {d.verificationStatus !== "VERIFIED_LEAD" && (
                          <button
                            onClick={() => handleVerifyLead(d.id, "VERIFIED_LEAD")}
                            className="px-2 py-1 text-[10px] font-mono font-semibold uppercase bg-emerald-700 hover:bg-emerald-800 text-white rounded-xs"
                          >
                            ✓ Confirm Lead
                          </button>
                        )}
                        {d.verificationStatus !== "DISMISSED" && (
                          <button
                            onClick={() => handleVerifyLead(d.id, "DISMISSED")}
                            className="px-2 py-1 text-[10px] font-mono font-semibold uppercase bg-slate-200 hover:bg-red-100 text-slate-700 hover:text-red-700 border border-slate-300 rounded-xs"
                          >
                            ✕ Dismiss
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}


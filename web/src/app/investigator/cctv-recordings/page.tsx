"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { EmptyState } from "@/components/EmptyState";
import { Case } from "@/lib/types";

interface CctvCamera {
  camera_id: string;
  camera_name: string;
  location: string;
  status: string;
}

interface AiSegmentDetection {
  timestamp_sec: number;
  label: string;
  confidence: number;
}

interface RecordingLinkedCase {
  case_id: string;
  case_number: string;
  attached_by_name?: string;
}

interface CctvRecording {
  evidence_id: string;
  file_name: string;
  file_size: number;
  mime_type: string;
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
  duration_seconds?: number | null;
  linked_cases?: RecordingLinkedCase[];
  ai_analysis_status?: string;
  ai_analysis?: {
    engine?: string;
    model_status?: string;
    disclaimer?: string;
    duration_seconds?: number | null;
    note?: string;
    segments?: Array<{
      frame_index: number;
      timestamp_seconds: number;
      timestamp_label: string;
      detections: Array<{ label: string; confidence: number }>;
    }>;
  } | null;
  ai_human_verified: string;
  ai_verified_by?: string | null;
}

function formatDuration(sec?: number | null): string {
  if (sec === null || sec === undefined || Number.isNaN(sec) || sec <= 0) {
    return "00:00";
  }
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function CctvRecordingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedEvidenceId = searchParams.get("evidenceId");

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [cameras, setCameras] = useState<CctvCamera[]>([]);
  const [cases, setCases] = useState<Case[]>([]);
  const [recordings, setRecordings] = useState<CctvRecording[]>([]);
  const [selected, setSelected] = useState<CctvRecording | null>(null);
  const [loading, setLoading] = useState(true);

  // Upload state
  const [showUpload, setShowUpload] = useState(false);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [cameraId, setCameraId] = useState("");
  const [cameraLocation, setCameraLocation] = useState("");
  const [recordingDate, setRecordingDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [recordingTime, setRecordingTime] = useState("14:30");
  const [caseId, setCaseId] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // Video player ref & controls state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playerDuration, setPlayerDuration] = useState<number>(0);
  const [playerCurrent, setPlayerCurrent] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // AI analysis state
  const [analyzingAi, setAnalyzingAi] = useState(false);

  const loadAll = useCallback(
    async (selectId?: string | null) => {
      setLoading(true);
      try {
        const [camRes, caseRes, recRes] = await Promise.all([
          fetch("/api/cctv/cameras"),
          fetch("/api/cases"),
          fetch("/api/cctv/recordings"),
        ]);

        if (camRes.ok) {
          const camData = await camRes.json();
          const list: CctvCamera[] = camData.cameras || [];
          setCameras(list);
          if (list.length > 0 && !cameraId) {
            setCameraId(list[0].camera_id);
            setCameraLocation(list[0].location);
          }
        }
        if (caseRes.ok) {
          const caseData = await caseRes.json();
          setCases(caseData.cases || []);
        }
        if (recRes.ok) {
          const recData = await recRes.json();
          const recs: CctvRecording[] = recData.recordings || [];
          setRecordings(recs);
          const targetId = selectId || requestedEvidenceId;
          if (targetId) {
            const match = recs.find((r) => r.evidence_id === targetId);
            if (match) setSelected(match);
            else if (recs.length > 0 && !selected) setSelected(recs[0]);
          } else if (recs.length > 0 && !selected) {
            setSelected(recs[0]);
          }
        }
      } catch (err) {
        console.error("Load recordings error:", err);
      } finally {
        setLoading(false);
      }
    },
    [cameraId, requestedEvidenceId, selected]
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
      await loadAll(requestedEvidenceId);
    }
    init();
  }, [router]);

  const handleCameraChange = (cid: string) => {
    setCameraId(cid);
    const cam = cameras.find((c) => c.camera_id === cid);
    if (cam) setCameraLocation(cam.location);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);
    if (!videoFile) {
      setUploadError("Please select a CCTV video file to upload.");
      return;
    }
    if (!cameraId) {
      setUploadError("Please select a registered CCTV camera.");
      return;
    }

    setUploading(true);
    try {
      const chosenCase = cases.find((c) => c.id === caseId);
      const fd = new FormData();
      fd.append("file", videoFile);
      fd.append("camera_id", cameraId);
      fd.append("camera_location", cameraLocation);
      fd.append("recording_date", recordingDate);
      fd.append("recording_time", recordingTime);
      fd.append("case_id", caseId);
      fd.append("case_number", chosenCase?.caseNumber || "");
      fd.append("description", description.trim() || "CCTV video recording upload");
      fd.append("tags", tags.trim());

      const res = await fetch("/api/cctv/recordings", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || "CCTV recording upload failed.");
        return;
      }
      const rec: CctvRecording = data.recording;
      setUploadSuccess(
        `Recording archived (${rec.evidence_id}) | SHA-256: ${rec.sha256_hash}`
      );
      setVideoFile(null);
      setDescription("");
      setTags("");
      setShowUpload(false);
      setSelected(rec);
      setVideoError(null);
      await loadAll(rec.evidence_id);
    } catch (err) {
      console.error(err);
      setUploadError("Network error during CCTV recording upload.");
    } finally {
      setUploading(false);
    }
  };

  const togglePlayPause = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play();
    else v.pause();
  };

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
  };

  const seekToSec = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, sec);
    v.play().catch(() => {});
  };

  const requestFullscreen = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.requestFullscreen) v.requestFullscreen();
  };

  const handleRunAiAnalysis = async () => {
    if (!selected) return;
    setAnalyzingAi(true);
    try {
      const res = await fetch(
        `/api/cctv/recordings/${encodeURIComponent(selected.evidence_id)}/analyze`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Analysis request failed");
        return;
      }
      if (data.recording) {
        setSelected(data.recording);
        setRecordings((prev) =>
          prev.map((r) =>
            r.evidence_id === data.recording.evidence_id ? data.recording : r
          )
        );
      }
    } catch (err) {
      console.error(err);
      alert("Failed to run AI analysis.");
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleAiHumanVerification = async (decision: "VERIFIED" | "REJECTED") => {
    if (!selected) return;
    try {
      const res = await fetch(
        `/api/cctv/recordings/${encodeURIComponent(selected.evidence_id)}/verify-ai`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Verification update failed");
        return;
      }
      if (data.recording) {
        setSelected(data.recording);
        setRecordings((prev) =>
          prev.map((r) =>
            r.evidence_id === data.recording.evidence_id ? data.recording : r
          )
        );
      }
    } catch (err) {
      console.error(err);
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
                Video Archive &amp; Forensic Playback • SHA-256 Protected
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                CCTV Recordings &amp; Video Player
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Upload actual CCTV video files, seal them with SHA-256 digests, review playback with timeline controls, and optionally inspect AI-assisted object segments.
              </p>
            </div>

            <button
              onClick={() => setShowUpload((s) => !s)}
              className="px-4 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647]"
            >
              {showUpload ? "Close Upload Form" : "+ Upload CCTV Recording"}
            </button>
          </div>

          {uploadError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-xs font-mono">
              [UPLOAD ERROR] {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs rounded-xs font-mono">
              [SEALED] {uploadSuccess}
            </div>
          )}

          {/* Upload Form */}
          {showUpload && (
            <form
              onSubmit={handleUploadSubmit}
              className="mb-6 bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-4 text-xs"
            >
              <div className="pb-2 border-b border-[#E8E5DE] flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-slate-900">
                  Upload CCTV Video Recording
                </h2>
                <span className="font-mono text-[10px] text-slate-500">
                  Allowed: MP4, WebM, AVI, MOV, MKV (Max 200 MB)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    CCTV Video File *
                  </label>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/x-msvideo,video/quicktime,.mp4,.webm,.avi,.mov,.mkv,.m4v"
                    required
                    onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Registered Camera *
                  </label>
                  <select
                    value={cameraId}
                    onChange={(e) => handleCameraChange(e.target.value)}
                    required
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    {cameras.map((c) => (
                      <option key={c.camera_id} value={c.camera_id}>
                        {c.camera_id} — {c.camera_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Recording Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={recordingDate}
                    onChange={(e) => setRecordingDate(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Recording Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={recordingTime}
                    onChange={(e) => setRecordingTime(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Associate with Case (Optional)
                  </label>
                  <select
                    value={caseId}
                    onChange={(e) => setCaseId(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="">-- No Case Associated --</option>
                    {cases.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.caseNumber} ({c.station})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Camera Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={cameraLocation}
                    onChange={(e) => setCameraLocation(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Evidence Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="night, highway, white-sedan"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Evidence Description *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe recording window, incident context, or chain-of-custody notes..."
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
                  className="px-4 py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs disabled:opacity-50"
                >
                  {uploading ? "Uploading & Computing SHA-256..." : "Upload & Seal Recording"}
                </button>
              </div>
            </form>
          )}

          {/* Player + Metadata + AI Analysis Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
            {/* Left: Video Player & AI Analysis */}
            <div className="lg:col-span-8 space-y-5">
              <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
                <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                  <div>
                    <h2 className="font-serif text-sm font-bold text-slate-900">
                      {selected
                        ? `Playback • ${selected.evidence_id}`
                        : "CCTV Video Player"}
                    </h2>
                    {selected && (
                      <div className="text-[11px] font-mono text-slate-600">
                        {selected.file_name} • {selected.camera_id} ({selected.recording_date}{" "}
                        {selected.recording_time})
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-[10px] bg-white border border-[#D8D5CD] px-2 py-0.5 rounded-xs text-slate-700">
                    Duration:{" "}
                    {formatDuration(playerDuration || selected?.duration_seconds)}
                  </span>
                </div>

                {selected ? (
                  <div className="p-4 space-y-3">
                    <div className="bg-slate-950 rounded-xs overflow-hidden relative aspect-video flex items-center justify-center">
                      <video
                        key={selected.evidence_id}
                        ref={videoRef}
                        controls
                        preload="metadata"
                        onLoadedMetadata={(e) => {
                          setVideoError(null);
                          setPlayerDuration(e.currentTarget.duration || 0);
                        }}
                        onTimeUpdate={(e) =>
                          setPlayerCurrent(e.currentTarget.currentTime || 0)
                        }
                        onPlay={() => setIsPlaying(true)}
                        onPause={() => setIsPlaying(false)}
                        onError={() =>
                          setVideoError(
                            "Browser could not decode this video file (the codec may be unsupported or the file unavailable)."
                          )
                        }
                        src={`/api/evidence/digital/stream/${encodeURIComponent(
                          selected.evidence_id
                        )}`}
                        className="w-full h-full object-contain"
                      />
                    </div>

                    {videoError && (
                      <div className="p-2.5 bg-amber-50 border border-amber-300 text-amber-900 text-xs font-mono rounded-xs">
                        {videoError}
                      </div>
                    )}

                    {/* Custom Playback Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePlayPause}
                          className="px-3 py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs"
                        >
                          {isPlaying ? "Pause" : "Play / Resume"}
                        </button>
                        <button
                          type="button"
                          onClick={() => seekBy(-10)}
                          className="px-2.5 py-1.5 bg-[#F1EFEA] border border-[#D8D5CD] text-slate-800 rounded-xs font-mono"
                        >
                          -10s
                        </button>
                        <button
                          type="button"
                          onClick={() => seekBy(10)}
                          className="px-2.5 py-1.5 bg-[#F1EFEA] border border-[#D8D5CD] text-slate-800 rounded-xs font-mono"
                        >
                          +10s
                        </button>
                        <span className="font-mono text-[11px] text-slate-600 ml-2">
                          {formatDuration(playerCurrent)} /{" "}
                          {formatDuration(playerDuration || selected.duration_seconds)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={requestFullscreen}
                          className="px-2.5 py-1.5 bg-white border border-[#D8D5CD] text-slate-700 hover:bg-[#F1EFEA] rounded-xs"
                        >
                          Full-Screen
                        </button>
                        <Link
                          href={`/investigator/evidence-verification?evidenceId=${encodeURIComponent(
                            selected.evidence_id
                          )}`}
                          className="px-2.5 py-1.5 bg-[#8C733E] text-white font-semibold rounded-xs"
                        >
                          Verify SHA-256
                        </Link>
                      </div>
                    </div>

                    {/* Metadata Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E8E5DE] text-xs">
                      <div>
                        <div className="font-mono text-[10px] uppercase text-slate-500">
                          Camera Information
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">
                          {selected.camera_id} — {selected.camera_name || "Registered Camera"}
                        </div>
                        <div className="text-slate-600">{selected.camera_location}</div>
                      </div>
                      <div>
                        <div className="font-mono text-[10px] uppercase text-slate-500">
                          Case &amp; Custody Info
                        </div>
                        <div className="mt-0.5">
                          Associated Case:{" "}
                          {selected.linked_cases && selected.linked_cases.length > 0 ? (
                            <span className="inline-flex flex-wrap gap-1.5">
                              {selected.linked_cases.map((lc) => (
                                <Link
                                  key={lc.case_id}
                                  href={`/investigator/cases/${lc.case_id}`}
                                  className="font-mono font-semibold text-[#8C733E] hover:underline"
                                >
                                  {lc.case_number || lc.case_id}
                                </Link>
                              ))}
                            </span>
                          ) : (
                            <span className="text-slate-500">Unlinked</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Uploaded by {selected.uploaded_by_name} on{" "}
                          {new Date(selected.uploaded_at).toLocaleString()}
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <div className="font-mono text-[10px] uppercase text-slate-500">
                          Stored SHA-256 Fingerprint &amp; Description
                        </div>
                        <div className="font-mono text-[11px] text-slate-800 break-all bg-[#FAF9F6] p-1.5 border border-[#E8E5DE] rounded-xs mt-1">
                          {selected.sha256_hash}
                        </div>
                        <p className="text-slate-700 mt-1.5">{selected.description}</p>
                        {selected.tags && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {selected.tags
                              .split(",")
                              .map((t) => t.trim())
                              .filter(Boolean)
                              .map((t) => (
                                <span
                                  key={t}
                                  className="px-2 py-0.5 bg-[#F1EFEA] border border-[#D8D5CD] font-mono text-[10px] rounded-xs text-slate-700"
                                >
                                  #{t}
                                </span>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <EmptyState
                    title="No Recording Selected"
                    description="Upload a CCTV video recording or select an uploaded file from the list to begin playback."
                  />
                )}
              </div>

              {/* AI-Assisted Video Analysis (Honest / Planned-Demo + Mandatory Human Verification) */}
              {selected && (
                <div className="bg-white border border-[#D8D5CD] rounded-xs p-4 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#E8E5DE]">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-serif text-sm font-bold text-slate-900">
                          AI-Assisted Video Analysis
                        </h3>
                        <span className="px-2 py-0.5 bg-amber-50 border border-amber-300 text-amber-900 font-mono text-[10px] uppercase rounded-xs font-semibold">
                          Planned / Demo CV Extension
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Detects people, cars, and two-wheelers only when real OpenCV analysis executes on the video file. No facial recognition or identity attribution is performed. Human verification is mandatory.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={analyzingAi}
                      onClick={handleRunAiAnalysis}
                      className="px-3 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold rounded-xs whitespace-nowrap disabled:opacity-50"
                    >
                      {analyzingAi ? "Analyzing Frames..." : "Run Real CV Scan"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF9F6] border border-[#E8E5DE] p-2.5 rounded-xs font-mono text-[11px]">
                    <div>
                      Analysis Status:{" "}
                      <strong className="text-slate-900">
                        {selected.ai_analysis?.model_status || selected.ai_analysis_status || "PLANNED_DEMO"}
                      </strong>
                      {selected.ai_analysis?.engine && (
                        <span className="text-slate-500 ml-2">
                          ({selected.ai_analysis.engine})
                        </span>
                      )}
                    </div>
                    <div>
                      Officer Review:{" "}
                      <span
                        className={`px-2 py-0.5 border rounded-xs font-semibold ${
                          selected.ai_human_verified === "VERIFIED"
                            ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                            : selected.ai_human_verified === "REJECTED"
                            ? "border-red-700 bg-red-50 text-red-900"
                            : "border-amber-700 bg-amber-50 text-amber-900"
                        }`}
                      >
                        {selected.ai_human_verified}
                      </span>
                    </div>
                  </div>

                  {selected.ai_analysis?.note && (
                    <div className="text-slate-700 bg-[#FBF8F1] border border-[#8C733E]/40 p-2.5 rounded-xs">
                      {selected.ai_analysis.note}
                    </div>
                  )}

                  {(() => {
                    const flatDetections: AiSegmentDetection[] = [];
                    for (const seg of selected.ai_analysis?.segments || []) {
                      for (const det of seg.detections || []) {
                        flatDetections.push({
                          timestamp_sec: seg.timestamp_seconds || 0,
                          label: det.label,
                          confidence: det.confidence,
                        });
                      }
                    }
                    if (flatDetections.length === 0) {
                      return (
                        <div className="text-slate-500 italic py-2">
                          No computer-vision object detections generated for this recording yet. Click &quot;Run Real CV Scan&quot; to analyze real video frames with OpenCV, or treat this section as Planned / Demo until external CV models are connected.
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        <div className="font-mono text-[10px] uppercase text-slate-500">
                          Detected Objects &amp; Timestamps (Click to seek playback)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {flatDetections.map((seg, idx) => (
                            <button
                              type="button"
                              key={`${seg.timestamp_sec}-${seg.label}-${idx}`}
                              onClick={() => seekToSec(seg.timestamp_sec)}
                              className="text-left p-2.5 border border-[#D8D5CD] bg-[#FAF9F6] hover:bg-[#F1EFEA] rounded-xs flex items-center justify-between"
                            >
                              <div>
                                <span className="font-semibold capitalize text-slate-900">
                                  {seg.label}
                                </span>
                                <div className="font-mono text-[10px] text-slate-600">
                                  Timestamp: {formatDuration(seg.timestamp_sec)} (
                                  {seg.timestamp_sec}s)
                                </div>
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-[#8C733E]">
                                {(seg.confidence * 100).toFixed(0)}% conf
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Mandatory Human Review Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E5DE]">
                    <span className="text-[11px] text-slate-600">
                      Mandatory Human Verification before investigative use:
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAiHumanVerification("VERIFIED")}
                        className="px-3 py-1 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xs font-semibold"
                      >
                        Approve / Verify Results
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAiHumanVerification("REJECTED")}
                        className="px-3 py-1 bg-white border border-red-300 text-red-700 hover:bg-red-50 rounded-xs font-semibold"
                      >
                        Reject Results
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Uploaded Recordings Queue */}
            <div className="lg:col-span-4 bg-white border border-[#D8D5CD] rounded-xs overflow-hidden flex flex-col max-h-[820px]">
              <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                <h2 className="font-serif text-sm font-bold text-slate-900">
                  Uploaded Recordings ({recordings.length})
                </h2>
                <Link
                  href="/investigator/cctv-search"
                  className="text-[11px] font-mono text-[#8C733E] hover:underline"
                >
                  Full Search →
                </Link>
              </div>
              <div className="divide-y divide-[#E8E5DE] overflow-y-auto flex-1">
                {loading ? (
                  <div className="p-6 text-center font-mono text-xs text-slate-500">
                    Loading recordings...
                  </div>
                ) : recordings.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No CCTV recordings uploaded yet.
                  </div>
                ) : (
                  recordings.map((rec) => {
                    const isActive = selected?.evidence_id === rec.evidence_id;
                    return (
                      <button
                        type="button"
                        key={rec.evidence_id}
                        onClick={() => {
                          setSelected(rec);
                          setVideoError(null);
                          setPlayerCurrent(0);
                        }}
                        className={`w-full text-left p-3.5 transition-colors text-xs ${
                          isActive
                            ? "bg-[#0F172A] text-white"
                            : "bg-white hover:bg-[#FAF9F6] text-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px]">
                          <span
                            className={
                              isActive ? "text-amber-300 font-semibold" : "text-[#8C733E] font-semibold"
                            }
                          >
                            {rec.evidence_id}
                          </span>
                          <span className={isActive ? "text-slate-300" : "text-slate-500"}>
                            {rec.recording_date} {rec.recording_time}
                          </span>
                        </div>
                        <div className="font-semibold mt-1 truncate">
                          {rec.file_name}
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 truncate ${
                            isActive ? "text-slate-300" : "text-slate-600"
                          }`}
                        >
                          {rec.camera_id} • {rec.camera_location}
                        </div>
                        {rec.linked_cases && rec.linked_cases.length > 0 && (
                          <div
                            className={`mt-1 inline-block font-mono text-[10px] px-1.5 py-0.5 rounded-xs ${
                              isActive
                                ? "bg-slate-800 text-amber-200"
                                : "bg-[#F1EFEA] text-slate-700"
                            }`}
                          >
                            Case: {rec.linked_cases[0].case_number || rec.linked_cases[0].case_id}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default function CctvRecordingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center font-mono text-xs text-slate-600">
          Loading CCTV Recordings console...
        </div>
      }
    >
      <CctvRecordingsContent />
    </Suspense>
  );
}


"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { EmptyState } from "@/components/EmptyState";

interface CctvDashboardStats {
  total_cameras: number;
  active_cameras: number;
  inactive_cameras: number;
  total_recordings: number;
  total_evidence_files: number;
}

interface CctvCamera {
  id: number;
  camera_id: string;
  camera_name: string;
  location: string;
  description: string;
  status: "Active" | "Inactive";
  created_by: string | null;
  created_at: string;
  updated_at: string;
  recording_count: number;
}

export default function CctvCamerasPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [stats, setStats] = useState<CctvDashboardStats>({
    total_cameras: 0,
    active_cameras: 0,
    inactive_cameras: 0,
    total_recordings: 0,
    total_evidence_files: 0,
  });
  const [cameras, setCameras] = useState<CctvCamera[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create form modal/panel state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCameraId, setNewCameraId] = useState("");
  const [newCameraName, setNewCameraName] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newStatus, setNewStatus] = useState<"Active" | "Inactive">("Active");
  const [saving, setSaving] = useState(false);

  // Edit state
  const [editingCamera, setEditingCamera] = useState<CctvCamera | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStatus, setEditStatus] = useState<"Active" | "Inactive">("Active");

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<CctvCamera | null>(null);

  const loadData = useCallback(
    async (qOverride?: string, statusOverride?: string) => {
      setLoading(true);
      try {
        const qVal = qOverride !== undefined ? qOverride : search;
        const stVal = statusOverride !== undefined ? statusOverride : statusFilter;
        const qs = new URLSearchParams();
        if (qVal.trim()) qs.set("search", qVal.trim());
        if (stVal !== "ALL") qs.set("status", stVal);

        const [dashRes, camRes] = await Promise.all([
          fetch("/api/cctv/dashboard"),
          fetch(`/api/cctv/cameras?${qs.toString()}`),
        ]);

        if (dashRes.ok) {
          const d = await dashRes.json();
          setStats(d);
        }
        if (camRes.ok) {
          const c = await camRes.json();
          setCameras(c.cameras || []);
        } else {
          const err = await camRes.json().catch(() => ({}));
          setErrorMsg(err.error || "Unable to fetch CCTV cameras.");
        }
      } catch (err) {
        console.error("Failed loading CCTV dashboard:", err);
        setErrorMsg("Unable to connect to CCTV Evidence backend.");
      } finally {
        setLoading(false);
      }
    },
    [search, statusFilter]
  );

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
        await loadData("", "ALL");
      } catch (e) {
        console.error(e);
      }
    }
    init();
  }, [router]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData(search, statusFilter);
  };

  const handleRegisterCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/cctv/cameras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          camera_id: newCameraId.trim(),
          camera_name: newCameraName.trim(),
          location: newLocation.trim(),
          description: newDescription.trim(),
          status: newStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to register CCTV camera.");
        return;
      }
      setSuccessMsg(`Camera ${data.camera.camera_id} registered in SQLite registry.`);
      setNewCameraId("");
      setNewCameraName("");
      setNewLocation("");
      setNewDescription("");
      setNewStatus("Active");
      setShowCreateForm(false);
      await loadData();
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to register CCTV camera.");
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (cam: CctvCamera) => {
    setEditingCamera(cam);
    setEditName(cam.camera_name);
    setEditLocation(cam.location);
    setEditDescription(cam.description || "");
    setEditStatus(cam.status);
    setErrorMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCamera) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/cctv/cameras/${encodeURIComponent(editingCamera.camera_id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            camera_name: editName.trim(),
            location: editLocation.trim(),
            description: editDescription.trim(),
            status: editStatus,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to update camera record.");
        return;
      }
      setSuccessMsg(`Updated camera ${editingCamera.camera_id}.`);
      setEditingCamera(null);
      await loadData();
    } catch (err) {
      console.error(err);
      setErrorMsg("Error updating camera.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/cctv/cameras/${encodeURIComponent(deleteTarget.camera_id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Cannot delete camera record.");
        setDeleteTarget(null);
        return;
      }
      setSuccessMsg(`Camera ${deleteTarget.camera_id} removed from registry.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to delete camera.");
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
                CCTV Inventory &amp; Digital Custody • SQLite Registry
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                CCTV Camera Management Dashboard
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Register municipal surveillance endpoints, track inventory status, and link archival video recordings to case evidence.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/investigator/cctv-recordings"
                className="px-3 py-2 bg-white hover:bg-[#F1EFEA] text-slate-800 border border-[#D8D5CD] text-xs font-semibold uppercase tracking-wider rounded-xs"
              >
                Upload Recording
              </Link>
              <button
                onClick={() => setShowCreateForm((s) => !s)}
                className="px-3.5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-slate-700"
              >
                {showCreateForm ? "Close Form" : "+ Register Camera"}
              </button>
            </div>
          </div>

          {/* Honest Telemetry Disclaimer */}
          <div className="mb-5 p-3 bg-[#FBF8F1] border border-[#8C733E]/40 rounded-xs text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <strong className="font-mono text-[11px] uppercase text-[#8C733E] mr-1.5">
                Inventory Mode:
              </strong>
              Camera statuses (Active / Inactive) reflect registered deployment records in SQLite. Live RTSP video feeds are not connected; uploaded video files can be reviewed in CCTV Recordings.
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 bg-white border border-[#D8D5CD] text-slate-700 rounded-xs whitespace-nowrap">
              NO SIMULATED STREAMS
            </span>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
            <div className="bg-white border border-[#D8D5CD] rounded-xs p-4">
              <div className="text-[10px] font-mono uppercase text-slate-500">
                Total Cameras
              </div>
              <div className="text-2xl font-serif font-bold text-slate-900 mt-1">
                {stats.total_cameras}
              </div>
            </div>
            <div className="bg-white border border-[#D8D5CD] rounded-xs p-4">
              <div className="text-[10px] font-mono uppercase text-emerald-700">
                Active Cameras
              </div>
              <div className="text-2xl font-serif font-bold text-emerald-800 mt-1">
                {stats.active_cameras}
              </div>
            </div>
            <div className="bg-white border border-[#D8D5CD] rounded-xs p-4">
              <div className="text-[10px] font-mono uppercase text-amber-700">
                Inactive Cameras
              </div>
              <div className="text-2xl font-serif font-bold text-amber-800 mt-1">
                {stats.inactive_cameras}
              </div>
            </div>
            <div className="bg-white border border-[#D8D5CD] rounded-xs p-4">
              <div className="text-[10px] font-mono uppercase text-slate-500">
                Uploaded Recordings
              </div>
              <div className="text-2xl font-serif font-bold text-slate-900 mt-1">
                {stats.total_recordings}
              </div>
            </div>
            <div className="bg-white border border-[#D8D5CD] rounded-xs p-4">
              <div className="text-[10px] font-mono uppercase text-slate-500">
                Total Evidence Files
              </div>
              <div className="text-2xl font-serif font-bold text-slate-900 mt-1">
                {stats.total_evidence_files}
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-xs font-mono">
              [ERROR] {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs rounded-xs font-mono">
              [OK] {successMsg}
            </div>
          )}

          {/* Register New Camera Form */}
          {showCreateForm && (
            <form
              onSubmit={handleRegisterCamera}
              className="mb-6 bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-4 text-xs"
            >
              <div className="pb-2 border-b border-[#E8E5DE] flex items-center justify-between">
                <h2 className="font-serif text-base font-bold text-slate-900">
                  Register New CCTV Camera
                </h2>
                <span className="font-mono text-[10px] text-slate-500">
                  Stored in SQLite (cctv_cameras)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Unique Camera ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCameraId}
                    onChange={(e) => setNewCameraId(e.target.value)}
                    placeholder="e.g., CAM-NGP-SBD-04"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Camera Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCameraName}
                    onChange={(e) => setNewCameraName(e.target.value)}
                    placeholder="e.g., Variety Square North Mast"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Deployment Status *
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(e.target.value as "Active" | "Inactive")
                    }
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Camera Location *
                  </label>
                  <input
                    type="text"
                    required
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="e.g., Sitabuldi Main Road Junction, Nagpur"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Mounting angle, coverage zone, custodian notes"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3 py-1.5 bg-white border border-[#D8D5CD] text-slate-700 rounded-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold rounded-xs disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Camera Record"}
                </button>
              </div>
            </form>
          )}

          {/* Search & Status Filters */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white border border-[#D8D5CD] rounded-xs p-4 mb-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end text-xs"
          >
            <div className="flex-1">
              <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Search Cameras (ID, Name, or Location)
              </label>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g., CAM-NGP, Sitabuldi, Market..."
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              />
            </div>
            <div className="w-full sm:w-44">
              <label className="block font-mono text-[10px] font-semibold uppercase text-slate-600 mb-1">
                Status Filter
              </label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setStatusFilter(val);
                  loadData(search, val);
                }}
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              >
                <option value="ALL">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[#0F172A] hover:bg-slate-800 text-white font-semibold uppercase tracking-wider rounded-xs"
            >
              Filter
            </button>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
                loadData("", "ALL");
              }}
              className="px-3 py-2 bg-white border border-[#D8D5CD] text-slate-700 rounded-xs hover:bg-[#F1EFEA]"
            >
              Reset
            </button>
          </form>

          {/* Cameras Table */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
            <div className="px-4 py-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
              <h2 className="font-serif text-sm font-bold text-slate-900">
                Registered CCTV Cameras ({cameras.length})
              </h2>
              <span className="font-mono text-[10px] text-slate-600">
                Table: cctv_cameras
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center font-mono text-xs text-slate-500">
                Loading registered cameras...
              </div>
            ) : cameras.length === 0 ? (
              <EmptyState
                title="No Matching CCTV Cameras"
                description="No cameras matched the selected filter criteria. Try resetting filters or register a new camera."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-records w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F6] border-b border-[#D8D5CD] font-mono text-[10px] uppercase text-slate-600">
                      <th className="py-2.5 px-4">Camera ID</th>
                      <th className="py-2.5 px-4">Name &amp; Description</th>
                      <th className="py-2.5 px-4">Location</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">Recordings</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E5DE]">
                    {cameras.map((cam) => (
                      <tr key={cam.camera_id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {cam.camera_id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {cam.camera_name}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {cam.description || "No technical description recorded"}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">{cam.location}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`badge-stamp px-2 py-0.5 border rounded-xs font-mono text-[10px] uppercase font-semibold ${
                              cam.status === "Active"
                                ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                                : "border-amber-700 bg-amber-50 text-amber-900"
                            }`}
                          >
                            {cam.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <Link
                            href={`/investigator/cctv-search?camera_id=${encodeURIComponent(
                              cam.camera_id
                            )}`}
                            className="text-[#8C733E] hover:underline font-semibold"
                          >
                            {cam.recording_count} clip(s)
                          </Link>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            onClick={() => openEditModal(cam)}
                            className="px-2.5 py-1 bg-white border border-[#D8D5CD] text-slate-700 hover:bg-[#F1EFEA] rounded-xs font-semibold text-[11px]"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => setDeleteTarget(cam)}
                            className="px-2.5 py-1 bg-white border border-red-300 text-red-700 hover:bg-red-50 rounded-xs font-semibold text-[11px]"
                          >
                            Delete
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

      {/* Edit Modal */}
      {editingCamera && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white border border-[#D8D5CD] rounded-xs max-w-lg w-full p-5 space-y-4 text-xs shadow-lg"
          >
            <div className="pb-2 border-b border-[#D8D5CD] flex items-center justify-between">
              <h3 className="font-serif text-base font-bold text-slate-900">
                Edit Camera • {editingCamera.camera_id}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCamera(null)}
                className="text-slate-500 hover:text-slate-800"
              >
                ✕
              </button>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-600 mb-1">
                Camera Name *
              </label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-600 mb-1">
                Location *
              </label>
              <input
                type="text"
                required
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-600 mb-1">
                Status *
              </label>
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as "Active" | "Inactive")
                }
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase text-slate-600 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCamera(null)}
                className="px-3 py-1.5 bg-white border border-[#D8D5CD] rounded-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs"
              >
                {saving ? "Saving..." : "Update Camera"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D8D5CD] rounded-xs max-w-md w-full p-5 space-y-4 text-xs shadow-lg">
            <h3 className="font-serif text-base font-bold text-red-900">
              Confirm Camera Deletion
            </h3>
            <p className="text-slate-700 leading-relaxed">
              Are you sure you want to delete CCTV camera{" "}
              <strong className="font-mono">{deleteTarget.camera_id}</strong> (
              {deleteTarget.camera_name})? Cameras with uploaded recordings cannot be deleted to preserve forensic chain-of-custody.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 bg-white border border-[#D8D5CD] rounded-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-1.5 bg-red-800 hover:bg-red-900 text-white font-semibold rounded-xs"
              >
                {saving ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}


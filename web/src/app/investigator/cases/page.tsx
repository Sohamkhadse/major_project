"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import { EmptyState } from "@/components/EmptyState";
import { Case } from "@/lib/types";

export default function InvestigatorCasesPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [assignmentScope, setAssignmentScope] = useState<"ALL" | "MINE" | "UNASSIGNED">("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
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

        const res = await fetch("/api/cases");
        if (res.ok) {
          const data = await res.json();
          setCases(data.cases || []);
        }
      } catch (err) {
        console.error("Failed to load cases:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  const assignedToMeCount = cases.filter((c) => c.assignedToId === currentUser?.id).length;
  const unassignedCount = cases.filter((c) => !c.assignedToId).length;

  // Apply filters
  const filteredCases = cases.filter((c) => {
    if (assignmentScope === "MINE" && c.assignedToId !== currentUser?.id) return false;
    if (assignmentScope === "UNASSIGNED" && c.assignedToId) return false;
    if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
    if (priorityFilter !== "ALL" && c.priority !== priorityFilter) return false;
    if (stationFilter !== "ALL" && !c.station.toLowerCase().includes(stationFilter.toLowerCase())) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        c.caseNumber.toLowerCase().includes(q) ||
        c.complaintNumber.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.station.toLowerCase().includes(q)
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
          {/* Documentary Police Archive Header Banner */}
          <div className="relative bg-[#0F172A] border border-[#D8D5CD] rounded-xs overflow-hidden p-5 mb-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="absolute inset-0 z-0 opacity-30 grayscale contrast-110">
              <Image
                src="/images/case_files_archive.jpg"
                alt="Police case records archive"
                fill
                className="object-cover"
              />
            </div>
            <div className="relative z-10">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                Operational Investigation Console
              </div>
              <h1 className="font-serif text-2xl font-bold text-white mt-0.5">
                Active Police Case Dossiers
              </h1>
              <p className="text-xs text-slate-200 mt-1">
                Showing {filteredCases.length} registered investigation cases across Nagpur jurisdictions.
              </p>
            </div>

            <div className="relative z-10 flex flex-wrap gap-2 self-start sm:self-auto">
              <Link
                href="/investigator/crime-map"
                className="px-3 py-2 bg-slate-800/90 hover:bg-slate-700 text-amber-200 text-xs font-mono uppercase tracking-wider rounded-xs border border-slate-600 transition-colors"
              >
                GIS Crime Heat Map
              </Link>
              <Link
                href="/investigator/complaints"
                className="px-3.5 py-2 bg-[#8C733E] hover:bg-[#776133] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647] flex items-center gap-1.5 transition-colors"
              >
                <span>Inspect Incoming Complaints</span>
                <span className="font-mono text-[10px]">→</span>
              </Link>
            </div>
          </div>

          {/* Assignment Scope Toggle: All Cases vs Assigned to Me */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-white border border-[#D8D5CD] rounded-xs p-1 gap-1 text-xs">
              <button
                type="button"
                onClick={() => setAssignmentScope("ALL")}
                className={`px-3 py-1.5 font-mono rounded-xs transition-colors ${
                  assignmentScope === "ALL"
                    ? "bg-[#0F172A] text-white font-semibold"
                    : "text-slate-700 hover:bg-[#F1EFEA]"
                }`}
              >
                All Cases ({cases.length})
              </button>
              <button
                type="button"
                onClick={() => setAssignmentScope("MINE")}
                className={`px-3 py-1.5 font-mono rounded-xs transition-colors ${
                  assignmentScope === "MINE"
                    ? "bg-[#8C733E] text-white font-semibold"
                    : "text-slate-700 hover:bg-[#F1EFEA]"
                }`}
              >
                Assigned to Me ({assignedToMeCount})
              </button>
              {currentUser?.role === "ADMIN" && (
                <button
                  type="button"
                  onClick={() => setAssignmentScope("UNASSIGNED")}
                  className={`px-3 py-1.5 font-mono rounded-xs transition-colors ${
                    assignmentScope === "UNASSIGNED"
                      ? "bg-amber-800 text-white font-semibold"
                      : "text-slate-700 hover:bg-[#F1EFEA]"
                  }`}
                >
                  Unassigned ({unassignedCount})
                </button>
              )}
            </div>
            <span className="text-[11px] font-mono text-slate-600">
              {currentUser?.role === "ADMIN"
                ? "Admin Clearance: Can assign/reassign Investigating Officers inside any dossier"
                : "Investigator Clearance: Viewing all station cases • Assignment managed by Admin"}
            </span>
          </div>

          {/* Filter Bar */}
          <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs mb-6 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs font-sans">
            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Case Status Filter
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Statuses (Active & Closed)</option>
                <option value="REGISTERED">REGISTERED</option>
                <option value="UNDER_INVESTIGATION">UNDER INVESTIGATION</option>
                <option value="EVIDENCE_COLLECTED">EVIDENCE COLLECTED</option>
                <option value="CHARGESHEET_FILED">CHARGESHEET FILED</option>
                <option value="SOLVED">SOLVED (Forwarded)</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Investigation Priority
              </label>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Priority Levels</option>
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Police Station
              </label>
              <select
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Jurisdictions</option>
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
                Quick Search
              </label>
              <input
                type="text"
                placeholder="Case #, complaint #, summary..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Cases Table */}
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-slate-500">
              Loading operational case dossiers...
            </div>
          ) : filteredCases.length === 0 ? (
            <EmptyState
              title="No Case Dossiers Match Filters"
              description="Adjust status or jurisdiction filters to inspect cases, or convert an incoming citizen complaint into a new case."
              showPhoto={false}
            />
          ) : (
            <div className="overflow-x-auto border border-[#D8D5CD] bg-white rounded-xs">
              <table className="table-records">
                <thead>
                  <tr>
                    <th>Case Dossier No.</th>
                    <th>Ref Complaint</th>
                    <th>Station</th>
                    <th>Incident Type</th>
                    <th>Priority</th>
                    <th>Status Stamp</th>
                    <th>Assigned Officer</th>
                    <th>Date Logged</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCases.map((k) => (
                    <tr key={k.id}>
                      <td className="font-mono font-bold text-slate-900">
                        <Link
                          href={`/investigator/cases/${k.id}`}
                          className="text-slate-900 hover:text-[#8C733E] hover:underline"
                        >
                          {k.caseNumber}
                        </Link>
                      </td>
                      <td className="font-mono text-slate-600 text-[11px]">
                        {k.complaintNumber}
                      </td>
                      <td>
                        <span className="font-medium text-slate-800 text-xs">{k.station}</span>
                      </td>
                      <td>
                        <span className="font-mono text-xs text-slate-700">{k.incidentType}</span>
                      </td>
                      <td>
                        <StatusStamp status={k.priority} type="priority" />
                      </td>
                      <td>
                        <StatusStamp status={k.status} type="case" />
                      </td>
                      <td>
                        <span className="text-xs text-slate-800 font-medium">
                          {k.assignedToName || "Unassigned"}
                        </span>
                        {k.assignedToId === currentUser?.id && (
                          <span className="ml-1.5 font-mono text-[9px] px-1.5 py-0.5 bg-[#FBF8F1] border border-[#8C733E]/60 text-[#8C733E] rounded-xs font-semibold">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="font-mono text-[11px] text-slate-500">
                        {new Date(k.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td>
                        <Link
                          href={`/investigator/cases/${k.id}`}
                          className="px-2 py-1 text-[11px] font-sans font-medium bg-[#0F172A] hover:bg-slate-800 text-white border border-slate-700 rounded-xs transition-colors inline-block"
                        >
                          Inspect Dossier →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}

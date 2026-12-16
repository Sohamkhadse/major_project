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
import { Complaint } from "@/lib/types";

export default function MyComplaintsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const userRes = await fetch("/api/auth/me");
        if (!userRes.ok) {
          router.push("/login");
          return;
        }
        const userData = await userRes.json();
        setCurrentUser(userData.user);

        const res = await fetch("/api/complaints");
        if (res.ok) {
          const data = await res.json();
          setComplaints(data.complaints || []);
        }
      } catch (err) {
        console.error("Failed to load complaints:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "CITIZEN"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          {/* Header with Hopeful Sunrise Banner */}
          <div className="relative bg-[#1E293B] border border-[#D8D5CD] rounded-xs overflow-hidden p-5 mb-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="absolute inset-0 z-0 opacity-45 contrast-105">
              <Image
                src="/images/safe_city_sunrise.jpg"
                alt="Peaceful sunlit Indian neighborhood park"
                fill
                className="object-cover"
              />
            </div>
            <div className="absolute inset-0 z-0 bg-gradient-to-r from-[#0F172A]/85 via-[#0F172A]/70 to-[#0F172A]/50" />
            <div className="relative z-10">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                Citizen Portal Records
              </div>
              <h1 className="font-serif text-2xl font-bold text-white mt-0.5">
                My Filed Complaints
              </h1>
              <p className="text-xs text-slate-100 mt-1">
                Records filed under account: <strong>{currentUser?.email}</strong>
              </p>
            </div>

            <Link
              href="/citizen/file-complaint"
              className="relative z-10 px-3.5 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647] flex items-center gap-1.5 self-start sm:self-auto transition-colors"
            >
              <span>+ Draft New Complaint</span>
            </Link>
          </div>

          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-slate-500">
              Retrieving citizen records from database...
            </div>
          ) : complaints.length === 0 ? (
            <EmptyState
              title="No Registered Complaints on Record"
              description="You have not filed any police complaints yet. Use the Smart Complaint Assistant to draft and submit a report."
              actionText="File Your First Complaint"
              onAction={() => router.push("/citizen/file-complaint")}
              showPhoto={true}
            />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-[#D8D5CD] bg-white rounded-xs">
                <table className="table-records">
                  <thead>
                    <tr>
                      <th>Complaint No.</th>
                      <th>Incident Type</th>
                      <th>Location / Station</th>
                      <th>Date Logged</th>
                      <th>Status Stamp</th>
                      <th>Case Linkage</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {complaints.map((c) => (
                      <tr key={c.id}>
                        <td className="font-mono font-bold text-slate-900">
                          {c.complaintNumber}
                        </td>
                        <td>
                          <span className="font-mono text-xs">{c.incidentType}</span>
                        </td>
                        <td>
                          <div className="font-medium text-slate-800">{c.location}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{c.station}</div>
                        </td>
                        <td className="font-mono text-[11px] text-slate-600">
                          {new Date(c.createdAt).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                        <td>
                          <StatusStamp status={c.status} type="complaint" />
                        </td>
                        <td>
                          {c.caseId ? (
                            <div className="space-y-1">
                              <div className="font-mono text-[10px] font-semibold text-slate-700">
                                {c.linkedCaseNumber || "Case Linked"}
                              </div>
                              <StatusStamp
                                status={c.linkedCaseStatus || "REGISTERED"}
                                type="case"
                              />
                            </div>
                          ) : (
                            <span className="text-[10px] font-mono text-slate-400">
                              Under Station Review
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            onClick={() => setSelectedComplaint(c)}
                            className="px-2 py-1 text-[11px] font-medium bg-[#F1EFEA] hover:bg-[#E4E1D8] text-slate-800 border border-[#D8D5CD] rounded-xs transition-colors"
                          >
                            View Record
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Modal / Drawer for Complaint Inspection */}
          {selectedComplaint && (
            <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white border border-[#D8D5CD] rounded-xs max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-md">
                <div className="p-4 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                      Official Dossier Record
                    </span>
                    <h3 className="font-serif text-lg font-bold text-slate-900">
                      {selectedComplaint.complaintNumber}
                    </h3>
                  </div>
                  <button
                    onClick={() => setSelectedComplaint(null)}
                    className="p-1 text-slate-500 hover:text-slate-800 font-mono text-sm"
                  >
                    ✕ Close
                  </button>
                </div>

                <div className="p-5 space-y-4 text-xs font-sans">
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusStamp status={selectedComplaint.status} type="complaint" />
                    {selectedComplaint.linkedCaseStatus && (
                      <StatusStamp status={selectedComplaint.linkedCaseStatus} type="case" />
                    )}
                    <span className="text-slate-600 font-mono">
                      Station: <strong>{selectedComplaint.station}</strong>
                    </span>
                  </div>

                  {selectedComplaint.caseId && (
                    <div
                      className={`p-3 rounded-xs border text-xs ${
                        selectedComplaint.linkedCaseStatus === "SOLVED" ||
                        selectedComplaint.linkedCaseStatus === "CLOSED"
                          ? "bg-emerald-50 border-emerald-400 text-emerald-950"
                          : "bg-[#FBF8F1] border-[#8C733E]/40 text-slate-800"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase font-bold">
                        <span>
                          Case Progress ({selectedComplaint.linkedCaseNumber || selectedComplaint.caseId})
                        </span>
                        <span>
                          Stage:{" "}
                          {(selectedComplaint.linkedCaseStatus || "REGISTERED").replace(/_/g, " ")}
                        </span>
                      </div>
                      {selectedComplaint.linkedCaseResolutionNote ? (
                        <div className="mt-1.5 text-slate-900">
                          <strong>Official Resolution Update:</strong>{" "}
                          {selectedComplaint.linkedCaseResolutionNote}
                          {selectedComplaint.linkedCaseSolvedByName && (
                            <div className="text-[10px] font-mono text-emerald-800 mt-1">
                              Updated by {selectedComplaint.linkedCaseSolvedByName}
                              {selectedComplaint.linkedCaseSolvedAt
                                ? ` on ${new Date(
                                    selectedComplaint.linkedCaseSolvedAt
                                  ).toLocaleString()}`
                                : ""}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="mt-1 text-[11px] text-slate-600">
                          Your complaint has been converted into an active police dossier. Live stage updates will appear here automatically.
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <span className="font-mono text-[10px] uppercase font-bold text-slate-500 block mb-1">
                      Citizen Original Statement
                    </span>
                    <div className="p-3 bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs text-slate-800 leading-relaxed font-sans">
                      {selectedComplaint.rawDescription}
                    </div>
                  </div>

                  {/* Segregated AI Draft View */}
                  {selectedComplaint.aiDraftStructured && (
                    <div className="p-3 bg-[#FBF8F1] border border-[#8C733E]/40 rounded-xs">
                      <div className="flex items-center justify-between mb-2">
                        <StatusStamp status="AI DRAFT" type="ai" />
                        <span className="text-[10px] font-mono text-slate-500">
                          Segregated preliminary extraction
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <strong className="text-slate-600">Items:</strong>{" "}
                          {selectedComplaint.aiDraftStructured.items_stolen_or_damaged.join(", ")}
                        </div>
                        <div>
                          <strong className="text-slate-600">Persons:</strong>{" "}
                          {selectedComplaint.aiDraftStructured.persons_involved.join(", ")}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Confirmed Record */}
                  <div className="p-3 bg-white border border-[#D8D5CD] rounded-xs">
                    <div className="font-mono text-[10px] uppercase font-bold text-slate-700 mb-2 border-b pb-1">
                      Confirmed Official Particulars
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500 block">Location:</span>
                        <span className="font-medium text-slate-900">{selectedComplaint.location}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Incident Datetime:</span>
                        <span className="font-medium text-slate-900">{selectedComplaint.incidentDatetime}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Complainant:</span>
                        <span className="font-medium text-slate-900">{selectedComplaint.complainantName} ({selectedComplaint.complainantPhone})</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Modus Operandi:</span>
                        <span className="font-medium text-slate-900">{selectedComplaint.finalStructured?.modus_operandi || "N/A"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-[#FAF9F6] border-t border-[#D8D5CD] flex justify-end">
                  <button
                    onClick={() => setSelectedComplaint(null)}
                    className="px-3 py-1.5 bg-[#0F172A] text-white text-xs rounded-xs font-medium"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}

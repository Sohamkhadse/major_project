"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { AuditLog } from "@/lib/types";

export default function AdminAuditPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState("ALL");
  const [targetTypeFilter, setTargetTypeFilter] = useState("ALL");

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

        const res = await fetch("/api/audit-logs?limit=200");
        if (res.ok) {
          const data = await res.json();
          setLogs(data.auditLogs || []);
        }
      } catch (err) {
        console.error("Failed to load audit logs:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  const filteredLogs = logs.filter((l) => {
    if (actionFilter !== "ALL" && l.action !== actionFilter) return false;
    if (targetTypeFilter !== "ALL" && l.targetType !== targetTypeFilter) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "ADMIN"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-[#D8D5CD] gap-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#8C733E] font-semibold">
                Governance & Forensic Traceability
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                Central System Audit Ledger
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Chronological record of every create, update, assign, evidence deposit and similarity decision across all terminals.
              </p>
            </div>

            <div className="font-mono text-xs text-slate-600 bg-white border border-[#D8D5CD] px-3 py-1.5 rounded-xs">
              Total Logged Events: <strong>{filteredLogs.length}</strong>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-sans">
            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Filter by Action Type
              </label>
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Actions</option>
                <option value="CASE_CREATED">CASE_CREATED</option>
                <option value="STATUS_UPDATED">STATUS_UPDATED</option>
                <option value="CASE_ASSIGNED">CASE_ASSIGNED</option>
                <option value="EVIDENCE_UPLOADED">EVIDENCE_UPLOADED</option>
                <option value="EVIDENCE_VERIFIED">EVIDENCE_VERIFIED</option>
                <option value="CCTV_INDEXED">CCTV_INDEXED</option>
                <option value="CCTV_LEAD_VERIFIED">CCTV_LEAD_VERIFIED</option>
                <option value="AI_SUMMARY_GENERATED">AI_SUMMARY_GENERATED</option>
                <option value="CHAT_QUERY">CHAT_QUERY</option>
                <option value="CHAT_ACCESS_DENIED">CHAT_ACCESS_DENIED</option>
                <option value="REVIEW_DECISION_RECORDED">REVIEW_DECISION_RECORDED</option>
                <option value="COMPLAINT_CREATED">COMPLAINT_CREATED</option>
                <option value="USER_CREATED">USER_CREATED</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-mono font-semibold uppercase text-slate-500 mb-1">
                Filter by Target Entity
              </label>
              <select
                value={targetTypeFilter}
                onChange={(e) => setTargetTypeFilter(e.target.value)}
                className="w-full p-1.5 border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs text-xs focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Entities</option>
                <option value="CASE">CASE</option>
                <option value="COMPLAINT">COMPLAINT</option>
                <option value="EVIDENCE">EVIDENCE</option>
                <option value="CCTV">CCTV</option>
                <option value="CHAT">CHAT</option>
                <option value="REVIEW">REVIEW</option>
                <option value="USER">USER</option>
              </select>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-slate-500">
              Querying central audit ledger...
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#D8D5CD] bg-white rounded-xs">
              <table className="table-records">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Actor Name</th>
                    <th>Role</th>
                    <th>Target Ref</th>
                    <th>Operational Details Payload</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString("en-GB")}
                      </td>
                      <td>
                        <span className="font-mono font-bold text-[11px] text-slate-800 bg-[#F1EFEA] border border-[#D8D5CD] px-1.5 py-0.5 rounded-xs">
                          {log.action}
                        </span>
                      </td>
                      <td className="font-medium text-slate-900 text-xs">
                        {log.actorName}
                      </td>
                      <td>
                        <span className="font-mono text-[10px] uppercase text-slate-600">
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="font-mono text-xs text-slate-800">
                        {log.targetLabel || log.targetId}
                      </td>
                      <td className="text-[11px] font-mono text-slate-600 max-w-sm truncate">
                        {JSON.stringify(log.details)}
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

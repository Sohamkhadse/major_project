"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import { UserRole } from "@/lib/types";

interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  badgeNumber?: string;
  station?: string;
  phone?: string;
  createdAt: string;
}

export default function AdminUsersPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  // New User Form Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("Password@123");
  const [role, setRole] = useState<UserRole>("INVESTIGATOR");
  const [badgeNumber, setBadgeNumber] = useState("");
  const [station, setStation] = useState("Sitabuldi (demo)");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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

        if (userData.user.role !== "ADMIN") {
          setForbidden(true);
          setLoading(false);
          return;
        }

        const res = await fetch("/api/users");
        if (res.ok) {
          const data = await res.json();
          setUsers(data.users || []);
        } else if (res.status === 403) {
          setForbidden(true);
        }
      } catch (err) {
        console.error("Failed to load users:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [router]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          badgeNumber: badgeNumber || undefined,
          station: station || undefined,
          phone: phone || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create user");
      }

      setUsers((prev) => [data.user, ...prev]);
      setShowAddModal(false);
      setName("");
      setEmail("");
      setBadgeNumber("");
      setPhone("");
    } catch (err: any) {
      setFormError(err.message || "User creation failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (forbidden) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
        <Header user={currentUser} />
        <div className="flex-1 flex max-w-7xl w-full mx-auto">
          <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />
          <main className="flex-1 p-8 text-center flex items-center justify-center">
            <div className="bg-white border border-red-300 p-8 rounded-xs max-w-md shadow-xs">
              <div className="text-red-700 font-mono font-bold text-sm mb-2">
                [403 FORBIDDEN — ACCESS DENIED]
              </div>
              <h2 className="font-serif text-lg font-bold text-slate-900 mb-2">
                Administrator Privilege Required
              </h2>
              <p className="text-xs text-slate-600 mb-4">
                User and identity role provisioning is strictly restricted to ACP / Admin personnel. Your current role is <strong>{currentUser?.role}</strong>.
              </p>
              <button
                onClick={() => router.push("/investigator/cases")}
                className="px-4 py-2 bg-[#0F172A] text-white text-xs font-semibold rounded-xs"
              >
                Return to Operational Cases
              </button>
            </div>
          </main>
        </div>
        <Footer />
      </div>
    );
  }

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
                Administrative Control Panel
              </div>
              <h1 className="font-serif text-2xl font-bold text-slate-900 mt-0.5">
                System User & Role Provisioning
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Manage registered police personnel, assigned badge credentials, station jurisdictions, and citizen accounts.
              </p>
            </div>

            <button
              onClick={() => setShowAddModal(true)}
              className="px-3.5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-slate-700 flex items-center gap-1.5 self-start sm:self-auto transition-colors"
            >
              <span>+ Register New System User</span>
            </button>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-8 text-center font-mono text-xs text-slate-500">
              Retrieving user credentials ledger...
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#D8D5CD] bg-white rounded-xs">
              <table className="table-records">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Official Name</th>
                    <th>Role Clearance</th>
                    <th>Email / Login</th>
                    <th>Badge Number</th>
                    <th>Station Jurisdiction</th>
                    <th>Created On</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="font-mono text-xs text-slate-600 font-bold">
                        {u.id}
                      </td>
                      <td className="font-medium text-slate-900 text-xs">
                        {u.name}
                      </td>
                      <td>
                        <span
                          className={`badge-stamp ${
                            u.role === "ADMIN"
                              ? "border-purple-700 bg-purple-50 text-purple-900 font-bold"
                              : u.role === "INVESTIGATOR"
                              ? "border-amber-700 bg-amber-50 text-amber-900 font-bold"
                              : "border-slate-500 bg-slate-50 text-slate-700"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="font-mono text-xs text-slate-700">
                        {u.email}
                      </td>
                      <td className="font-mono text-[11px] text-slate-700">
                        {u.badgeNumber || "—"}
                      </td>
                      <td className="text-xs text-slate-700">
                        {u.station || "Central Jurisdiction"}
                      </td>
                      <td className="font-mono text-[11px] text-slate-500">
                        {new Date(u.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Modal to Register New User */}
          {showAddModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white border border-[#D8D5CD] rounded-xs max-w-md w-full p-6 shadow-md">
                <div className="pb-3 mb-4 border-b border-[#E8E5DE] flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                      Account Provisioning
                    </span>
                    <h3 className="font-serif text-lg font-bold text-slate-900">
                      Register System User
                    </h3>
                  </div>
                  <button
                    onClick={() => setShowAddModal(false)}
                    className="p-1 text-slate-500 hover:text-slate-800 text-sm font-mono"
                  >
                    ✕
                  </button>
                </div>

                {formError && (
                  <div className="mb-4 p-2.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xs">
                    {formError}
                  </div>
                )}

                <form onSubmit={handleCreateUser} className="space-y-3 text-xs font-sans">
                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Sub-Inspector Amit R. Gaikwad"
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Login Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="gaikwad@sipip.demo"
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Temporary Password *
                    </label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                      Role Clearance Level *
                    </label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                    >
                      <option value="INVESTIGATOR">INVESTIGATOR — Case IO, Evidence Custodian</option>
                      <option value="CITIZEN">CITIZEN — Public Complainant</option>
                      <option value="ADMIN">ADMIN — ACP / Station House Commander</option>
                    </select>
                  </div>

                  {role !== "CITIZEN" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                          Badge Number
                        </label>
                        <input
                          type="text"
                          value={badgeNumber}
                          onChange={(e) => setBadgeNumber(e.target.value)}
                          placeholder="NGP-INV-5510"
                          className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                          Police Station
                        </label>
                        <input
                          type="text"
                          value={station}
                          onChange={(e) => setStation(e.target.value)}
                          placeholder="Sitabuldi (demo)"
                          className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#E8E5DE] flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="px-3 py-1.5 border border-[#D8D5CD] bg-white text-slate-700 rounded-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-xs font-semibold uppercase tracking-wider border border-slate-700 disabled:opacity-50"
                    >
                      {submitting ? "Registering..." : "Provision User"}
                    </button>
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

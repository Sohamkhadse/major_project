"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("investigator@sipip.demo");
  const [password, setPassword] = useState("Password@123");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      // Route based on role
      if (data.user.role === "CITIZEN") {
        router.push("/citizen/file-complaint");
      } else {
        router.push("/investigator/cases");
      }
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Authentication failed. Check credentials.");
    } finally {
      setLoading(false);
    }
  };

  const fillCredentials = (roleEmail: string) => {
    setEmail(roleEmail);
    setPassword("Password@123");
    setError(null);
  };

  return (
    <div
      className="min-h-screen flex flex-col justify-between bg-cover bg-center bg-fixed"
      style={{
        backgroundImage:
          "linear-gradient(rgba(248, 247, 244, 0.65), rgba(248, 247, 244, 0.78)), url('/images/safe_city_sunrise.jpg')",
      }}
    >
      {/* Top Header bar */}
      <div className="bg-[#0F172A] text-white px-6 py-2.5 flex items-center justify-between border-b border-[#D8D5CD]">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-xs bg-[#8C733E] flex items-center justify-center font-serif font-bold text-xs">
            S
          </div>
          <span className="font-serif font-bold text-sm tracking-wider">SIPIP</span>
          <span className="text-[11px] text-slate-400 font-sans hidden sm:inline">
            — Smart Integrated Police Intelligence Platform
          </span>
        </div>
        <div className="text-[11px] font-mono text-amber-300">
          PROTOTYPE DEMO • SYNTHETIC DATA
        </div>
      </div>

      {/* Main split-screen container */}
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-4xl w-full bg-white border border-[#D8D5CD] shadow-xs rounded-xs overflow-hidden grid grid-cols-1 md:grid-cols-12">
          
          {/* Left Documentary Photo Panel */}
          <div className="md:col-span-5 bg-[#0F172A] relative min-h-[220px] md:min-h-[480px] p-6 flex flex-col justify-between overflow-hidden">
            <div className="absolute inset-0 z-0 opacity-40 grayscale contrast-110">
              <Image
                src="/images/case_files_archive.jpg"
                alt="Police archive case files"
                fill
                priority
                className="object-cover"
              />
            </div>
            <div className="relative z-10">
              <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300">
                Official Case Repository
              </div>
              <h2 className="font-serif text-xl sm:text-2xl text-white font-semibold mt-1">
                Case Management & Intelligence Platform
              </h2>
            </div>

            <div className="relative z-10 border-t border-slate-700/80 pt-4 text-xs text-slate-300 space-y-1 font-sans">
              <div className="font-mono text-[11px] text-amber-200">
                Platform Capabilities:
              </div>
              <ul className="text-[11px] text-slate-300 list-disc list-inside space-y-0.5">
                <li>Multilingual AI Draft & Summarization</li>
                <li>Searchable CCTV CV & GIS Crime Heat Map</li>
                <li>SHA-256 Evidence-Integrity Verification</li>
                <li>Dense vector linkage & immutable audit log</li>
              </ul>
              <p className="text-[10px] text-slate-400 pt-2 font-mono">
                Jurisdiction: Sitabuldi (demo)
              </p>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between bg-white">
            <div>
              <div className="border-b border-[#D8D5CD] pb-3 mb-5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8C733E] font-semibold">
                  Station Terminal Access
                </span>
                <h1 className="font-serif text-xl font-bold text-slate-900 mt-0.5">
                  Sign In to System
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  Authenticate using your assigned departmental or citizen credentials.
                </p>
              </div>

              {error && (
                <div className="mb-4 p-2.5 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xs flex items-center gap-2">
                  <span className="font-bold uppercase font-mono">[ACCESS DENIED]</span>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase font-mono tracking-wider mb-1">
                    Username / Official Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs focus:outline-none focus:border-[#0F172A] focus:bg-white font-sans"
                    placeholder="name@sipip.demo"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase font-mono tracking-wider mb-1">
                    Security Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs focus:outline-none focus:border-[#0F172A] focus:bg-white font-mono"
                    placeholder="••••••••"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 px-4 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-medium uppercase tracking-wider rounded-xs border border-slate-700 transition-colors disabled:opacity-50"
                >
                  {loading ? "Authenticating Record..." : "Authorize & Access Records"}
                </button>
              </form>

              {/* Demo Quick-Fill Selectors */}
              <div className="mt-6 pt-4 border-t border-[#D8D5CD]">
                <div className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-500 mb-2">
                  Academic Evaluation Quick-Fill Profiles:
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => fillCredentials("investigator@sipip.demo")}
                    className={`p-2 text-left border rounded-xs transition-colors ${
                      email === "investigator@sipip.demo"
                        ? "border-[#0F172A] bg-slate-100"
                        : "border-[#D8D5CD] hover:bg-[#F8F7F4]"
                    }`}
                  >
                    <div className="font-mono text-[10px] font-bold text-slate-900">INVESTIGATOR</div>
                    <div className="text-[10px] text-slate-500 truncate">SI Rajesh Kadam</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fillCredentials("citizen@sipip.demo")}
                    className={`p-2 text-left border rounded-xs transition-colors ${
                      email === "citizen@sipip.demo"
                        ? "border-[#0F172A] bg-slate-100"
                        : "border-[#D8D5CD] hover:bg-[#F8F7F4]"
                    }`}
                  >
                    <div className="font-mono text-[10px] font-bold text-slate-900">CITIZEN</div>
                    <div className="text-[10px] text-slate-500 truncate">Sunita Sharma</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => fillCredentials("admin@sipip.demo")}
                    className={`p-2 text-left border rounded-xs transition-colors ${
                      email === "admin@sipip.demo"
                        ? "border-[#0F172A] bg-slate-100"
                        : "border-[#D8D5CD] hover:bg-[#F8F7F4]"
                    }`}
                  >
                    <div className="font-mono text-[10px] font-bold text-slate-900">ADMIN</div>
                    <div className="text-[10px] text-slate-500 truncate">ACP Deshpande</div>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 text-[10px] font-mono text-slate-400 border-t border-slate-100 flex justify-between items-center">
              <span>Security Hash: SHA-256 / JWT-HS256</span>
              <span>B.Tech CSE Project Demo</span>
            </div>
          </div>

        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-[#D8D5CD] bg-[#F1EFEA] py-2 px-6 text-center text-slate-600 text-[11px] font-mono">
        SIPIP v1.0.4-phase1 • Prototype - Synthetic Data Only • Do not use government emblems
      </footer>
    </div>
  );
}

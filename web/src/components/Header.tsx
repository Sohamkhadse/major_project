"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRole } from "@/lib/types";
import { StatusStamp } from "./StatusStamp";

interface HeaderProps {
  user?: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    badgeNumber?: string;
    station?: string;
  } | null;
}

export const Header: React.FC<HeaderProps> = ({ user }) => {
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (e) {
      console.error("Logout failed:", e);
    }
  };

  return (
    <header className="border-b border-[#D8D5CD] bg-[#0F172A] text-white">
      {/* Top Banner */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-8 h-8 rounded-sm bg-[#8C733E] flex items-center justify-center font-serif font-bold text-lg text-white border border-[#A38647]">
              S
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif tracking-wider font-bold text-base text-slate-100">
                  SIPIP
                </span>
                <span className="text-[10px] uppercase font-mono tracking-widest text-[#D4AF37] border border-[#8C733E]/50 px-1 py-0.2 rounded-xs">
                  Phase II Prototype
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-sans hidden sm:block">
                Smart Integrated Police Intelligence Platform
              </p>
            </div>
          </Link>
        </div>

        {/* Right side info & user controls */}
        <div className="flex items-center gap-4 text-xs font-sans">
          <div className="hidden md:flex flex-col text-right">
            <span className="text-slate-300 font-mono text-[11px]">
              Jurisdiction: <strong className="text-white">Sitabuldi (demo)</strong>
            </span>
            <span className="text-slate-400 text-[10px]">
              Academic Evaluation Dataset • All Data Synthetic
            </span>
          </div>

          {user ? (
            <div className="flex items-center gap-3 pl-3 border-l border-slate-700">
              <div className="flex flex-col text-right">
                <span className="font-medium text-slate-200">{user.name}</span>
                <div className="flex items-center justify-end gap-1.5 mt-0.5">
                  <span className="text-[10px] font-mono uppercase text-slate-400">
                    {user.role}
                  </span>
                  {user.badgeNumber && (
                    <span className="text-[10px] font-mono text-amber-300 bg-amber-950/60 border border-amber-800/60 px-1 rounded-xs">
                      {user.badgeNumber}
                    </span>
                  )}
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="px-2.5 py-1 text-[11px] font-sans font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-600 rounded-sm transition-colors"
                title="End current session"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="px-3 py-1 text-xs font-medium bg-[#8C733E] hover:bg-[#786234] text-white rounded-sm border border-[#A38647]"
              >
                Staff &amp; Citizen Login
              </Link>
              <Link
                href="/register"
                className="px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-sm border border-slate-600"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

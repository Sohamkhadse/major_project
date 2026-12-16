"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRole } from "@/lib/types";

interface SidebarProps {
  userRole: UserRole;
}

export const Sidebar: React.FC<SidebarProps> = ({ userRole }) => {
  const pathname = usePathname();

  const isInvestigatorOrAdmin = userRole === "INVESTIGATOR" || userRole === "ADMIN";
  const isAdmin = userRole === "ADMIN";
  const isCitizen = userRole === "CITIZEN";

  const navItems = [
    ...(isInvestigatorOrAdmin
      ? [
          {
            label: "Case Dossiers",
            href: "/investigator/cases",
            badge: "Active",
            section: "OPERATIONAL",
          },
          {
            label: "Incoming Complaints",
            href: "/investigator/complaints",
            badge: null,
            section: "OPERATIONAL",
          },
          {
            label: "CCTV Cameras",
            href: "/investigator/cctv-cameras",
            badge: "Registry",
            section: "OPERATIONAL",
          },
          {
            label: "CCTV Recordings",
            href: "/investigator/cctv-recordings",
            badge: "Player",
            section: "OPERATIONAL",
          },
          {
            label: "Evidence Search",
            href: "/investigator/cctv-search",
            badge: "Index",
            section: "OPERATIONAL",
          },
          {
            label: "Digital Evidence",
            href: "/investigator/digital-evidence",
            badge: "Vault",
            section: "OPERATIONAL",
          },
          {
            label: "Evidence Verification",
            href: "/investigator/evidence-verification",
            badge: "SHA-256",
            section: "OPERATIONAL",
          },
          {
            label: "Crime Hotspot Map",
            href: "/investigator/crime-map",
            badge: "GIS Heat",
            section: "OPERATIONAL",
          },
        ]
      : []),
    ...(isCitizen
      ? [
          {
            label: "Draft & File Complaint",
            href: "/citizen/file-complaint",
            badge: "AI Assist",
            section: "CITIZEN SERVICES",
          },
          {
            label: "My Submitted Records",
            href: "/citizen/my-complaints",
            badge: null,
            section: "CITIZEN SERVICES",
          },
          {
            label: "Crime Hotspot Map",
            href: "/citizen/crime-map",
            badge: "Safety Map",
            section: "CITIZEN SERVICES",
          },
          {
            label: "Police News & Alerts",
            href: "/citizen/news",
            badge: "Bulletins",
            section: "CITIZEN SERVICES",
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            label: "Evaluation & Metrics",
            href: "/evaluation",
            badge: "Benchmark",
            section: "INTELLIGENCE & METRICS",
          },
          {
            label: "User Management",
            href: "/admin/users",
            badge: null,
            section: "ADMINISTRATION",
          },
          {
            label: "System Audit Trail",
            href: "/admin/audit",
            badge: "Logs",
            section: "ADMINISTRATION",
          },
          {
            label: "Public News Bulletins",
            href: "/citizen/news",
            badge: "Publish",
            section: "ADMINISTRATION",
          },
        ]
      : []),
  ];

  // Group by section
  const sections: { [key: string]: typeof navItems } = {};
  for (const item of navItems) {
    if (!sections[item.section]) sections[item.section] = [];
    sections[item.section].push(item);
  }

  return (
    <aside className="w-64 bg-[#F1EFEA] border-r border-[#D8D5CD] flex-shrink-0 flex flex-col min-h-[calc(100vh-50px)]">
      <div className="p-3 border-b border-[#D8D5CD] bg-[#E8E5DE]">
        <div className="text-[11px] uppercase font-mono font-bold tracking-wider text-slate-700">
          Navigation Console
        </div>
        <div className="text-[11px] text-slate-500 font-sans mt-0.5">
          Role: <strong className="text-slate-800">{userRole}</strong>
        </div>
      </div>

      <nav className="flex-1 p-2 space-y-4">
        {Object.entries(sections).map(([sectionName, items]) => (
          <div key={sectionName}>
            <div className="px-2 pb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500">
              {sectionName}
            </div>
            <ul className="space-y-0.5">
              {items.map((item) => {
                const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`flex items-center justify-between px-2.5 py-1.5 text-xs font-sans rounded-xs transition-colors ${
                        isActive
                          ? "bg-[#0F172A] text-white font-medium"
                          : "text-slate-800 hover:bg-[#E4E1D8] hover:text-slate-900"
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.badge && (
                        <span
                          className={`text-[9px] font-mono px-1 py-0.2 rounded-xs border ${
                            isActive
                              ? "bg-slate-800 border-slate-700 text-amber-300"
                              : "bg-[#F8F7F4] border-[#D8D5CD] text-slate-600"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Terminal station notice */}
      <div className="p-3 border-t border-[#D8D5CD] bg-[#E8E5DE] text-[11px] text-slate-600 font-mono">
        <div>Station: Sitabuldi</div>
        <div className="text-[10px] text-slate-500 mt-0.5">Build 2026.10-P1</div>
      </div>
    </aside>
  );
};

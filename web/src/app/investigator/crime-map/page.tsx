"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface HotspotItem {
  id: string;
  name: string;
  station: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  count: number;
  activeCases: number;
  intensity: number;
  riskLevel: "CRITICAL" | "HIGH" | "MODERATE" | "NONE";
  dominantCrime: string;
  byType: Record<string, number>;
  recentComplaints: Array<{
    id: string;
    complaintNumber: string;
    incidentType: string;
    location: string;
    status: string;
    caseId?: string;
  }>;
}

interface StationStat {
  station: string;
  count: number;
  activeCases: number;
  sharePct: number;
  dominantCrime: string;
}

export default function CrimeHeatmapPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [incidentType, setIncidentType] = useState("ALL");
  const [showHeatGlow, setShowHeatGlow] = useState(true);
  const [showCctvPins, setShowCctvPins] = useState(true);
  const [showRoads, setShowRoads] = useState(true);

  const [data, setData] = useState<{
    totalComplaints: number;
    totalCases: number;
    topStation: StationStat | null;
    topZone: HotspotItem | null;
    hotspots: HotspotItem[];
    stations: StationStat[];
    cameraPins: any[];
  } | null>(null);

  const [selectedZone, setSelectedZone] = useState<HotspotItem | null>(null);

  const loadHeatmap = useCallback(async (typeFilter: string) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/analytics/crime-heatmap?incidentType=${encodeURIComponent(typeFilter)}`
      );
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setSelectedZone(json.hotspots?.[0] || null);
      }
    } catch (e) {
      console.error("Failed to fetch crime heatmap:", e);
    } finally {
      setLoading(false);
    }
  }, []);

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
        await loadHeatmap("ALL");
      } catch (err) {
        console.error(err);
      }
    }
    init();
  }, [router, loadHeatmap]);

  const handleFilterChange = (val: string) => {
    setIncidentType(val);
    loadHeatmap(val);
  };

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "INVESTIGATOR"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto space-y-6">
          {/* Documentary Police Header Banner */}
          <div className="relative bg-[#0F172A] border border-[#D8D5CD] rounded-xs overflow-hidden p-5 sm:p-6 text-white">
            <div className="absolute inset-0 z-0 opacity-30 grayscale contrast-110">
              <Image
                src="/images/police_patrol_unit.jpg"
                alt="Nagpur urban patrol monitoring"
                fill
                className="object-cover"
              />
            </div>
            <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300 font-semibold">
                  GIS Spatial Intelligence • Nagpur Metropolitan Jurisdictions
                </div>
                <h1 className="font-serif text-2xl font-bold text-white mt-0.5">
                  Crime Rate & Hotspot Heat Map
                </h1>
                <p className="text-xs text-slate-200 mt-1 max-w-2xl">
                  Interactive spatial density map plotting registered complaints, crime-series hotspots, and CCTV camera coverage across Nagpur police station circles.
                </p>
              </div>
              <div className="text-[10px] font-mono bg-slate-900/80 border border-slate-700 px-2.5 py-1 rounded-xs text-amber-200 whitespace-nowrap">
                Synthetic Evaluation Corpus • Live DB Query
              </div>
            </div>
          </div>

          {/* KPI Summary Strip */}
          {data && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs">
                <span className="text-[10px] font-mono uppercase text-slate-500 block">
                  Highest-Crime Station
                </span>
                <span className="font-serif text-lg font-bold text-red-800 block mt-0.5">
                  {data.topStation ? data.topStation.station.replace(" (demo)", "") : "N/A"}
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {data.topStation
                    ? `${data.topStation.count} complaints (${data.topStation.sharePct}%)`
                    : ""}
                </span>
              </div>

              <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs">
                <span className="text-[10px] font-mono uppercase text-slate-500 block">
                  Peak Micro-Hotspot
                </span>
                <span className="font-serif text-base font-bold text-slate-900 block mt-0.5 truncate">
                  {data.topZone ? data.topZone.name : "N/A"}
                </span>
                <span className="text-[10px] font-mono text-[#8C733E]">
                  {data.topZone ? `${data.topZone.count} incidents (${data.topZone.riskLevel})` : ""}
                </span>
              </div>

              <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs">
                <span className="text-[10px] font-mono uppercase text-slate-500 block">
                  Mapped Incidents
                </span>
                <span className="font-serif text-lg font-bold text-slate-900 block mt-0.5">
                  {data.totalComplaints} Complaints
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  {data.totalCases} Active Cases
                </span>
              </div>

              <div className="bg-white border border-[#D8D5CD] p-3 rounded-xs">
                <span className="text-[10px] font-mono uppercase text-slate-500 block">
                  CCTV Coverage Overlay
                </span>
                <span className="font-serif text-lg font-bold text-sky-900 block mt-0.5">
                  {data.cameraPins.length} Cameras
                </span>
                <span className="text-[10px] font-mono text-slate-500">
                  Indexed CV Nodes
                </span>
              </div>
            </div>
          )}

          {/* Map Controls */}
          <div className="bg-white border border-[#D8D5CD] p-3.5 rounded-xs flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase font-bold text-slate-500 mr-1">
                Filter Crime Type:
              </span>
              {[
                { key: "ALL", label: "All Incidents" },
                { key: "CHAIN_SNATCHING", label: "Chain Snatching" },
                { key: "VEHICLE_THEFT", label: "Vehicle Theft" },
                { key: "MOBILE_THEFT", label: "Mobile Theft" },
                { key: "HOUSE_BREAK_IN", label: "Burglary" },
                { key: "CYBER_FRAUD", label: "Cyber Fraud" },
                { key: "ASSAULT", label: "Assault" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => handleFilterChange(opt.key)}
                  className={`px-2.5 py-1 font-mono text-[10px] uppercase rounded-xs border transition-colors ${
                    incidentType === opt.key
                      ? "bg-[#0F172A] text-white border-[#0F172A] font-bold"
                      : "bg-[#FAF9F6] text-slate-700 border-[#D8D5CD] hover:bg-[#F1EFEA]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-700">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHeatGlow}
                  onChange={(e) => setShowHeatGlow(e.target.checked)}
                />
                <span>Heat Glow</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCctvPins}
                  onChange={(e) => setShowCctvPins(e.target.checked)}
                />
                <span>CCTV Pins</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showRoads}
                  onChange={(e) => setShowRoads(e.target.checked)}
                />
                <span>Road Grid</span>
              </label>
            </div>
          </div>

          {/* Interactive Map + Zone Inspector Split */}
          {loading || !data ? (
            <div className="p-10 bg-white border border-[#D8D5CD] rounded-xs text-center font-mono text-xs text-slate-500">
              Computing spatial crime density across Nagpur police zones...
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: SVG Geographic Heat Map */}
              <div className="lg:col-span-8 bg-white border border-[#D8D5CD] rounded-xs overflow-hidden flex flex-col">
                <div className="p-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                  <div>
                    <span className="font-serif font-bold text-sm text-slate-900">
                      Nagpur Metropolitan Crime Density Heat Map
                    </span>
                    <span className="block text-[10px] font-mono text-slate-500">
                      Click any hotspot node to inspect localized complaints and active cases
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-mono">
                    <span className="text-slate-500">Intensity:</span>
                    <span className="px-1.5 py-0.5 bg-amber-200 text-amber-950 rounded-xs">Moderate</span>
                    <span className="px-1.5 py-0.5 bg-orange-500 text-white rounded-xs">High</span>
                    <span className="px-1.5 py-0.5 bg-red-700 text-white rounded-xs">Critical</span>
                  </div>
                </div>

                <div className="relative bg-[#0B1320] p-2">
                  <svg viewBox="0 0 1000 620" className="w-full h-auto rounded-xs">
                    <defs>
                      <radialGradient id="heatCritical" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#EF4444" stopOpacity="0.88" />
                        <stop offset="45%" stopColor="#F97316" stopOpacity="0.52" />
                        <stop offset="80%" stopColor="#F59E0B" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                      </radialGradient>
                      <radialGradient id="heatHigh" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#F97316" stopOpacity="0.78" />
                        <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                      </radialGradient>
                      <radialGradient id="heatModerate" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.62" />
                        <stop offset="60%" stopColor="#F59E0B" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
                      </radialGradient>
                      <pattern id="gisGrid" width="50" height="50" patternUnits="userSpaceOnUse">
                        <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#1E293B" strokeWidth="1" />
                      </pattern>
                    </defs>

                    {/* Dark GIS Cartographic Canvas */}
                    <rect width="1000" height="620" fill="#0B1320" />
                    <rect width="1000" height="620" fill="url(#gisGrid)" />

                    {/* Outer Ring Road & Arterial Corridors */}
                    {showRoads && (
                      <g opacity="0.65">
                        {/* Outer Ring Road */}
                        <ellipse
                          cx="510"
                          cy="315"
                          rx="410"
                          ry="245"
                          fill="none"
                          stroke="#334155"
                          strokeWidth="2.5"
                          strokeDasharray="8 6"
                        />
                        {/* Nag River */}
                        <path
                          d="M 180 310 Q 350 325 500 305 T 880 280"
                          fill="none"
                          stroke="#1D4ED8"
                          strokeWidth="3"
                          opacity="0.55"
                        />
                        {/* Wardha Road (North-South Spine) */}
                        <line x1="485" y1="60" x2="475" y2="590" stroke="#475569" strokeWidth="3" />
                        {/* Central Avenue / Amravati Rd (West-East Spine) */}
                        <line x1="110" y1="300" x2="900" y2="235" stroke="#475569" strokeWidth="3" />
                        {/* Katol / Chhindwara Rd */}
                        <line x1="475" y1="190" x2="365" y2="65" stroke="#334155" strokeWidth="2" />
                        {/* Bhandara Rd */}
                        <line x1="650" y1="260" x2="920" y2="215" stroke="#334155" strokeWidth="2" />
                        {/* Besa Link */}
                        <line x1="480" y1="490" x2="640" y2="570" stroke="#334155" strokeWidth="2" />

                        {/* Corridor Labels */}
                        <text x="492" y="425" fill="#64748B" fontSize="10" fontFamily="monospace">
                          WARDHA RD CORRIDOR
                        </text>
                        <text x="145" y="288" fill="#64748B" fontSize="10" fontFamily="monospace">
                          AMRAVATI RD
                        </text>
                        <text x="720" y="218" fill="#64748B" fontSize="10" fontFamily="monospace">
                          CENTRAL AVE / BHANDARA RD
                        </text>
                      </g>
                    )}

                    {/* Heat Glow Blobs */}
                    {showHeatGlow &&
                      data.hotspots.map((z) => {
                        if (z.count === 0) return null;
                        const radius = 58 + z.intensity * 88;
                        const grad =
                          z.riskLevel === "CRITICAL"
                            ? "url(#heatCritical)"
                            : z.riskLevel === "HIGH"
                            ? "url(#heatHigh)"
                            : "url(#heatModerate)";
                        return (
                          <circle
                            key={`glow-${z.id}`}
                            cx={z.x}
                            cy={z.y}
                            r={radius}
                            fill={grad}
                          />
                        );
                      })}

                    {/* CCTV Camera Pins */}
                    {showCctvPins &&
                      data.cameraPins.map((cam) => (
                        <g key={cam.id} className="pointer-events-none">
                          <rect
                            x={cam.x - 5}
                            y={cam.y - 5}
                            width={10}
                            height={10}
                            rx={2}
                            fill="#0284C7"
                            stroke="#E0F2FE"
                            strokeWidth="1.2"
                          />
                        </g>
                      ))}

                    {/* Interactive Hotspot Markers */}
                    {data.hotspots.map((z) => {
                      const isSelected = selectedZone?.id === z.id;
                      const pinColor =
                        z.count === 0
                          ? "#475569"
                          : z.riskLevel === "CRITICAL"
                          ? "#DC2626"
                          : z.riskLevel === "HIGH"
                          ? "#EA580C"
                          : "#D97706";
                      const pinR = z.count === 0 ? 9 : 12 + Math.round(z.intensity * 8);

                      return (
                        <g
                          key={z.id}
                          onClick={() => setSelectedZone(z)}
                          className="cursor-pointer"
                        >
                          {isSelected && (
                            <circle
                              cx={z.x}
                              cy={z.y}
                              r={pinR + 7}
                              fill="none"
                              stroke="#FBBF24"
                              strokeWidth="2"
                              strokeDasharray="3 2"
                            />
                          )}
                          <circle
                            cx={z.x}
                            cy={z.y}
                            r={pinR}
                            fill={pinColor}
                            fillOpacity={z.count === 0 ? 0.45 : 0.92}
                            stroke="#FFFFFF"
                            strokeWidth={isSelected ? "2.5" : "1.5"}
                          />
                          <text
                            x={z.x}
                            y={z.y + 4}
                            textAnchor="middle"
                            fontSize="11"
                            fontWeight="bold"
                            fill="#FFFFFF"
                            fontFamily="monospace"
                          >
                            {z.count}
                          </text>
                          <text
                            x={z.x}
                            y={z.y + pinR + 13}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight={isSelected ? "bold" : "normal"}
                            fill={isSelected ? "#FDE68A" : "#CBD5E1"}
                            fontFamily="sans-serif"
                          >
                            {z.name.split("&")[0].trim()}
                          </text>
                        </g>
                      );
                    })}

                    {/* Compass & Scale Legend */}
                    <g transform="translate(22, 24)">
                      <rect width="175" height="50" rx="3" fill="#0F172A" fillOpacity="0.88" stroke="#334155" />
                      <text x="10" y="18" fill="#FDE68A" fontSize="10" fontFamily="monospace" fontWeight="bold">
                        NAGPUR GIS SECTOR MAP
                      </text>
                      <text x="10" y="34" fill="#94A3B8" fontSize="9" fontFamily="monospace">
                        21.1458° N, 79.0882° E • N ↑
                      </text>
                    </g>
                  </svg>
                </div>
              </div>

              {/* Right: Selected Hotspot Drill-down */}
              <div className="lg:col-span-4 bg-white border border-[#D8D5CD] rounded-xs p-5 flex flex-col justify-between space-y-4">
                {selectedZone ? (
                  <div className="space-y-4 text-xs">
                    <div className="pb-3 border-b border-[#E8E5DE]">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-mono uppercase text-[#8C733E] font-bold">
                          Selected Hotspot Zone
                        </span>
                        <StatusStamp
                          status={selectedZone.riskLevel}
                          type={selectedZone.riskLevel === "CRITICAL" ? "priority" : "case"}
                        />
                      </div>
                      <h2 className="font-serif text-lg font-bold text-slate-900">
                        {selectedZone.name}
                      </h2>
                      <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                        Station: {selectedZone.station} • {selectedZone.lat}°N, {selectedZone.lng}°E
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-[#FAF9F6] border border-[#E8E5DE] p-2.5 rounded-xs">
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">
                          Incident Count
                        </span>
                        <span className="font-serif text-xl font-bold text-slate-900">
                          {selectedZone.count}
                        </span>
                      </div>
                      <div className="bg-[#FAF9F6] border border-[#E8E5DE] p-2.5 rounded-xs">
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">
                          Active Cases
                        </span>
                        <span className="font-serif text-xl font-bold text-[#8C733E]">
                          {selectedZone.activeCases}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="font-mono text-[10px] uppercase font-bold text-slate-500 block mb-1.5">
                        Crime Composition in Zone
                      </span>
                      {Object.keys(selectedZone.byType).length === 0 ? (
                        <div className="text-[11px] font-mono text-slate-400">
                          No incidents for active filter.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {Object.entries(selectedZone.byType)
                            .sort((a, b) => b[1] - a[1])
                            .map(([t, cnt]) => (
                              <div key={t} className="flex items-center justify-between text-[11px]">
                                <span className="font-mono text-slate-700">{t}</span>
                                <span className="font-mono font-bold text-slate-900 bg-[#F1EFEA] px-1.5 py-0.5 rounded-xs border border-[#D8D5CD]">
                                  {cnt}
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="font-mono text-[10px] uppercase font-bold text-slate-500 block mb-1.5">
                        Recent Zone Records
                      </span>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {selectedZone.recentComplaints.map((rc) => (
                          <div
                            key={rc.id}
                            className="p-2 bg-[#FAF9F6] border border-[#E8E5DE] rounded-xs text-[11px]"
                          >
                            <div className="flex items-center justify-between font-mono">
                              <strong className="text-slate-900">{rc.complaintNumber}</strong>
                              <span className="text-[10px] text-[#8C733E]">{rc.incidentType}</span>
                            </div>
                            <div className="text-slate-600 truncate mt-0.5">{rc.location}</div>
                            {rc.caseId && (
                              <Link
                                href={`/investigator/cases/${rc.caseId}`}
                                className="inline-block mt-1 font-mono text-[10px] text-indigo-700 hover:underline font-semibold"
                              >
                                Inspect Case Dossier →
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Station Crime Rate Table + Comparative Bar Chart */}
          {data && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-[#D8D5CD] rounded-xs overflow-hidden">
                <div className="p-3 bg-[#F1EFEA] border-b border-[#D8D5CD] flex items-center justify-between">
                  <span className="font-serif font-bold text-sm text-slate-900">
                    Jurisdiction Crime Rate Ranking
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Sorted by Incident Volume
                  </span>
                </div>
                <table className="table-records">
                  <thead>
                    <tr>
                      <th>Police Station</th>
                      <th>Incidents</th>
                      <th>Share</th>
                      <th>Active Cases</th>
                      <th>Dominant Offence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stations.map((st) => (
                      <tr key={st.station}>
                        <td className="font-semibold text-slate-900 text-xs">{st.station}</td>
                        <td className="font-mono font-bold text-slate-900">{st.count}</td>
                        <td className="font-mono text-xs text-slate-700">{st.sharePct}%</td>
                        <td className="font-mono text-xs text-[#8C733E] font-bold">{st.activeCases}</td>
                        <td className="font-mono text-[11px] text-slate-700">{st.dominantCrime}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-5 bg-white border border-[#D8D5CD] rounded-xs p-4">
                <h3 className="font-serif text-sm font-bold text-slate-900 mb-3">
                  Station Incident Distribution
                </h3>
                <div className="w-full h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.stations.map((s) => ({
                        station: s.station.replace(" (demo)", ""),
                        Complaints: s.count,
                        Cases: s.activeCases,
                      }))}
                      margin={{ top: 10, right: 10, left: -15, bottom: 5 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD7" vertical={false} />
                      <XAxis dataKey="station" tick={{ fontSize: 10, fill: "#334155" }} />
                      <YAxis tick={{ fontSize: 10, fill: "#64748B" }} />
                      <Tooltip />
                      <Bar dataKey="Complaints" fill="#B91C1C" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="Cases" fill="#8C733E" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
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


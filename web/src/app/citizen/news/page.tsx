"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { EmptyState } from "@/components/EmptyState";

interface NewsBulletin {
  id: string;
  title: string;
  summary: string;
  body: string;
  category:
    | "SAFETY_ALERT"
    | "CYBER_ADVISORY"
    | "TRAFFIC"
    | "COMMUNITY"
    | "PRESS_RELEASE";
  severity: "URGENT" | "ADVISORY" | "INFO";
  station: string;
  publishedAt: string;
  author: string;
  helpline?: string;
  precautions: string[];
  isDynamic?: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  ALL: "All News",
  SAFETY_ALERT: "Safety Alerts",
  CYBER_ADVISORY: "Cyber Advisories",
  TRAFFIC: "Traffic Updates",
  COMMUNITY: "Community Policing",
  PRESS_RELEASE: "Press Releases",
};

export default function CitizenNewsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [newsList, setNewsList] = useState<NewsBulletin[]>([]);
  const [selectedNews, setSelectedNews] = useState<NewsBulletin | null>(null);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState("ALL");
  const [searchQ, setSearchQ] = useState("");

  // Admin / Investigator publish modal
  const [showPublish, setShowPublish] = useState(false);
  const [pubTitle, setPubTitle] = useState("");
  const [pubSummary, setPubSummary] = useState("");
  const [pubBody, setPubBody] = useState("");
  const [pubCategory, setPubCategory] = useState("SAFETY_ALERT");
  const [pubSeverity, setPubSeverity] = useState("ADVISORY");
  const [pubStation, setPubStation] = useState("Nagpur Police HQ");
  const [pubPrecautions, setPubPrecautions] = useState("");
  const [publishing, setPublishing] = useState(false);

  const loadNews = useCallback(async (cat = category, q = searchQ) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (cat && cat !== "ALL") qs.set("category", cat);
      if (q.trim()) qs.set("q", q.trim());

      const res = await fetch(`/api/citizen/news?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const items: NewsBulletin[] = data.news || [];
        setNewsList(items);
        if (items.length > 0) {
          setSelectedNews((prev) =>
            prev && items.some((i) => i.id === prev.id) ? prev : items[0]
          );
        } else {
          setSelectedNews(null);
        }
      }
    } catch (err) {
      console.error("Error loading citizen news:", err);
    } finally {
      setLoading(false);
    }
  }, [category, searchQ]);

  useEffect(() => {
    async function init() {
      const userRes = await fetch("/api/auth/me");
      if (!userRes.ok) {
        router.push("/login");
        return;
      }
      const userData = await userRes.json();
      setCurrentUser(userData.user);
      await loadNews("ALL", "");
    }
    init();
  }, [router]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      const res = await fetch("/api/citizen/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pubTitle,
          summary: pubSummary,
          body: pubBody,
          category: pubCategory,
          severity: pubSeverity,
          station: pubStation,
          precautions: pubPrecautions,
        }),
      });
      if (res.ok) {
        setPubTitle("");
        setPubSummary("");
        setPubBody("");
        setPubPrecautions("");
        setShowPublish(false);
        await loadNews(category, searchQ);
      } else {
        const err = await res.json();
        alert(err.error || "Failed to publish bulletin");
      }
    } finally {
      setPublishing(false);
    }
  };

  const severityStyle = (sev: string) => {
    if (sev === "URGENT") return "border-red-700 bg-red-50 text-red-900";
    if (sev === "ADVISORY") return "border-amber-700 bg-amber-50 text-amber-900";
    return "border-sky-700 bg-sky-50 text-sky-900";
  };

  const canPublish =
    currentUser?.role === "ADMIN" || currentUser?.role === "INVESTIGATOR";

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "CITIZEN"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto space-y-5">
          {/* Top Header */}
          <div className="bg-[#0F172A] border border-[#D8D5CD] rounded-xs p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-amber-300 font-semibold">
                Citizen Information Desk • Official Bulletins &amp; Civic Alerts
              </div>
              <h1 className="font-serif text-2xl font-bold mt-0.5">
                Police News, Advisories &amp; Safety Updates
              </h1>
              <p className="text-xs text-slate-200 mt-1 max-w-2xl">
                Read the latest public safety notices, cyber-fraud alerts, traffic updates, recovery drives, and live zone-level advisories issued across Nagpur jurisdictions.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/citizen/crime-map"
                className="px-3 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold rounded-xs border border-[#A38647] whitespace-nowrap"
              >
                Open Heat Map
              </Link>
              {canPublish && (
                <button
                  type="button"
                  onClick={() => setShowPublish((s) => !s)}
                  className="px-3 py-2 bg-white text-slate-900 hover:bg-[#F1EFEA] text-xs font-semibold rounded-xs whitespace-nowrap"
                >
                  {showPublish ? "Close Form" : "+ Publish News"}
                </button>
              )}
            </div>
          </div>

          {/* Publish Form (Officers / Admin only) */}
          {showPublish && canPublish && (
            <form
              onSubmit={handlePublish}
              className="bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-3 text-xs"
            >
              <h2 className="font-serif text-base font-bold text-slate-900 border-b border-[#E8E5DE] pb-2">
                Publish New Public Safety Bulletin
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-2">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Headline *
                  </label>
                  <input
                    type="text"
                    required
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    placeholder="e.g., Traffic advisory for Zero Mile celebration"
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={pubCategory}
                    onChange={(e) => setPubCategory(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="SAFETY_ALERT">Safety Alert</option>
                    <option value="CYBER_ADVISORY">Cyber Advisory</option>
                    <option value="TRAFFIC">Traffic Update</option>
                    <option value="COMMUNITY">Community Notice</option>
                    <option value="PRESS_RELEASE">Press Release</option>
                  </select>
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Severity
                  </label>
                  <select
                    value={pubSeverity}
                    onChange={(e) => setPubSeverity(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  >
                    <option value="URGENT">URGENT</option>
                    <option value="ADVISORY">ADVISORY</option>
                    <option value="INFO">INFO</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Issuing Station / Unit
                  </label>
                  <input
                    type="text"
                    value={pubStation}
                    onChange={(e) => setPubStation(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Short Summary *
                  </label>
                  <input
                    type="text"
                    required
                    value={pubSummary}
                    onChange={(e) => setPubSummary(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Full News / Bulletin Details
                  </label>
                  <textarea
                    rows={3}
                    value={pubBody}
                    onChange={(e) => setPubBody(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase font-semibold text-slate-600 mb-1">
                    Safety Tips (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={pubPrecautions}
                    onChange={(e) => setPubPrecautions(e.target.value)}
                    className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPublish(false)}
                  className="px-3 py-1.5 bg-white border border-[#D8D5CD] rounded-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="px-4 py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs"
                >
                  {publishing ? "Publishing..." : "Publish Bulletin"}
                </button>
              </div>
            </form>
          )}

          {/* Filter & Search Bar */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setCategory(key);
                    loadNews(key, searchQ);
                  }}
                  className={`px-3 py-1 font-mono text-[11px] rounded-xs border transition-colors ${
                    category === key
                      ? "bg-[#0F172A] text-white border-[#0F172A] font-semibold"
                      : "bg-[#FAF9F6] text-slate-700 border-[#D8D5CD] hover:bg-[#F1EFEA]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadNews(category, searchQ);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search news by topic, locality, helpline, or keyword..."
                className="flex-1 p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6]"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#0F172A] text-white font-semibold rounded-xs"
              >
                Search
              </button>
              {searchQ && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQ("");
                    loadNews(category, "");
                  }}
                  className="px-3 py-2 bg-white border border-[#D8D5CD] rounded-xs"
                >
                  Clear
                </button>
              )}
            </form>
          </div>

          {/* News List + Full Reader Split */}
          {loading ? (
            <div className="p-8 bg-white border border-[#D8D5CD] rounded-xs text-center font-mono text-xs text-slate-500">
              Loading public police news &amp; advisories...
            </div>
          ) : newsList.length === 0 ? (
            <EmptyState
              title="No News Bulletins Found"
              description="Try choosing All News or clearing the search filter."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* News Feed Cards */}
              <div className="lg:col-span-6 space-y-3">
                {newsList.map((item) => {
                  const isSel = selectedNews?.id === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setSelectedNews(item)}
                      className={`w-full text-left p-4 rounded-xs border transition-colors text-xs block ${
                        isSel
                          ? "bg-[#FBF8F1] border-[#8C733E] shadow-xs"
                          : "bg-white border-[#D8D5CD] hover:bg-[#FAF9F6]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`badge-stamp px-2 py-0.5 border rounded-xs font-mono text-[10px] font-semibold ${severityStyle(
                              item.severity
                            )}`}
                          >
                            {item.severity}
                          </span>
                          <span className="font-mono text-[10px] text-[#8C733E] font-semibold">
                            {CATEGORY_LABELS[item.category] || item.category}
                          </span>
                          {item.isDynamic && (
                            <span className="font-mono text-[9px] px-1.5 py-0.5 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xs">
                              LIVE TREND
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10px] text-slate-500">
                          {new Date(item.publishedAt).toLocaleDateString()}
                        </span>
                      </div>

                      <h3 className="font-serif text-sm font-bold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                        {item.summary}
                      </p>
                      <div className="mt-2 font-mono text-[10px] text-slate-500 flex items-center justify-between">
                        <span>Issued by: {item.station}</span>
                        <span className="text-[#8C733E] font-semibold">
                          Read Full Notice →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Full Bulletin Reader */}
              <div className="lg:col-span-6">
                {selectedNews ? (
                  <article className="bg-white border border-[#D8D5CD] rounded-xs p-5 space-y-4 text-xs sticky top-6">
                    <div className="pb-3 border-b border-[#E8E5DE]">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span
                          className={`badge-stamp px-2.5 py-0.5 border rounded-xs font-mono text-[10px] font-semibold ${severityStyle(
                            selectedNews.severity
                          )}`}
                        >
                          {selectedNews.severity} •{" "}
                          {CATEGORY_LABELS[selectedNews.category] || selectedNews.category}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {new Date(selectedNews.publishedAt).toLocaleString()}
                        </span>
                      </div>

                      <h2 className="font-serif text-xl font-bold text-slate-900 leading-snug">
                        {selectedNews.title}
                      </h2>
                      <div className="font-mono text-[11px] text-slate-600 mt-1">
                        {selectedNews.station} • {selectedNews.author}
                      </div>
                    </div>

                    <p className="text-slate-800 leading-relaxed text-[13px]">
                      {selectedNews.body}
                    </p>

                    {selectedNews.precautions && selectedNews.precautions.length > 0 && (
                      <div className="p-3.5 bg-[#FBF8F1] border border-[#8C733E]/40 rounded-xs space-y-1.5">
                        <div className="font-mono text-[10px] uppercase font-bold text-[#8C733E]">
                          Recommended Citizen Precautions
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-700">
                          {selectedNews.precautions.map((tip, idx) => (
                            <li key={idx}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="pt-3 border-t border-[#E8E5DE] flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-[11px] text-slate-700">
                        Emergency / Support Helpline:{" "}
                        <strong className="text-red-800">
                          {selectedNews.helpline || "112"}
                        </strong>
                      </div>
                      <Link
                        href="/citizen/file-complaint"
                        className="px-3 py-1.5 bg-[#0F172A] text-white font-semibold rounded-xs"
                      >
                        Report Related Incident
                      </Link>
                    </div>
                  </article>
                ) : null}
              </div>
            </div>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}


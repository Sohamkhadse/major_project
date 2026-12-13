"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { Footer } from "@/components/Footer";
import { StatusStamp } from "@/components/StatusStamp";
import { StructuredDraft, IncidentType } from "@/lib/types";

export default function FileComplaintPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // Form inputs
  const [rawText, setRawText] = useState("");
  const [complainantName, setComplainantName] = useState("");
  const [complainantPhone, setComplainantPhone] = useState("");
  const [station, setStation] = useState("Sitabuldi (demo)");

  // AI draft state & duplicate check
  const [extracting, setExtracting] = useState(false);
  const [aiDraft, setAiDraft] = useState<StructuredDraft | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<any[]>([]);

  // Confirmed record fields (editable by citizen)
  const [incidentType, setIncidentType] = useState<IncidentType>("CHAIN_SNATCHING");
  const [incidentDatetime, setIncidentDatetime] = useState("");
  const [location, setLocation] = useState("");
  const [personsInvolved, setPersonsInvolved] = useState("");
  const [itemsStolen, setItemsStolen] = useState("");
  const [modusOperandi, setModusOperandi] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadUser() {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          setCurrentUser(data.user);
          setComplainantName(data.user.name || "Sunita Sharma");
          setComplainantPhone("9823011223");
        } else {
          router.push("/login");
        }
      } catch (e) {
        router.push("/login");
      } finally {
        setLoadingUser(false);
      }
    }
    loadUser();
  }, [router]);

  const handleExtractDraft = async () => {
    if (!rawText.trim() || rawText.trim().length < 15) {
      setError("Please describe the incident in at least a sentence (minimum 15 characters).");
      return;
    }
    setError(null);
    setExtracting(true);

    try {
      const res = await fetch("/api/complaints/ai-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: rawText.trim() }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Extraction failed");

      const draft: StructuredDraft = data.draft;
      setAiDraft(draft);

      // Populate editable confirmed fields from draft
      setIncidentType(draft.incident_type);
      setIncidentDatetime(draft.incident_datetime || "");
      setLocation(draft.location || "");
      setPersonsInvolved(draft.persons_involved.join(", "));
      setItemsStolen(draft.items_stolen_or_damaged.join(", "));
      setModusOperandi(draft.modus_operandi || "");

      // Check for potential duplicate against citizen's own earlier complaints
      try {
        const dupRes = await fetch("/api/complaints/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawText: rawText.trim(),
            incidentType: draft.incident_type,
            location: draft.location,
          }),
        });
        if (dupRes.ok) {
          const dupData = await dupRes.json();
          setDuplicateMatches((dupData.matches || []).filter((m: any) => m.similarityScore >= 0.45));
        }
      } catch {
        // Non-blocking
      }
    } catch (err: any) {
      setError(err.message || "Failed to extract draft.");
    } finally {
      setExtracting(false);
    }
  };

  const handleQuickExample = (sampleText: string) => {
    setRawText(sampleText);
    setError(null);
  };

  const handleSubmitConfirmedRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim()) {
      setError("Incident location is required.");
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const finalStructured: StructuredDraft = {
        incident_type: incidentType,
        incident_datetime: incidentDatetime.trim() || new Date().toISOString(),
        location: location.trim(),
        persons_involved: personsInvolved.split(",").map((s) => s.trim()).filter(Boolean),
        items_stolen_or_damaged: itemsStolen.split(",").map((s) => s.trim()).filter(Boolean),
        modus_operandi: modusOperandi.trim() || "Confirmed citizen record",
        missing_fields: [],
        is_ai_draft: false,
        ai_model_used: "Human Verified",
      };

      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complainantName,
          complainantPhone,
          station,
          incidentType,
          incidentDatetime: incidentDatetime || new Date().toISOString(),
          location,
          rawDescription: rawText.trim(),
          aiDraftStructured: aiDraft || undefined,
          finalStructured,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit complaint");

      router.push("/citizen/my-complaints");
    } catch (err: any) {
      setError(err.message || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] flex items-center justify-center font-mono text-xs text-slate-600">
        Authenticating terminal session...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] flex flex-col">
      <Header user={currentUser} />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar userRole={currentUser?.role || "CITIZEN"} />

        <main className="flex-1 p-6 md:p-8 bg-[#F8F7F4] overflow-y-auto">
          {/* Hopeful Sunrise Citizen Desk Title Bar */}
          <div className="relative bg-[#1E293B] border border-[#D8D5CD] rounded-xs overflow-hidden p-5 mb-6 text-white">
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
                Citizen Electronic Filing Desk • Sitabuldi Jurisdiction
              </div>
              <h1 className="font-serif text-2xl font-bold text-white mt-0.5">
                Smart Complaint Assistant
              </h1>
              <p className="text-xs text-slate-100 mt-1 max-w-2xl font-sans">
                Enter your complaint narrative in natural language (English, Hinglish, Hindi, or Marathi). The assistant extracts a preliminary draft and flags missing investigative details. AI output remains strictly segregated as an unapproved draft until you review and confirm the record.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-6 p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded-xs flex items-center gap-2">
              <span className="font-bold font-mono">[ALERT]</span>
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Natural Language Narrative Input */}
          <div className="bg-white border border-[#D8D5CD] rounded-xs p-5 mb-6">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E8E5DE]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-slate-500">
                  Step 1: Citizen Narrative
                </span>
                <h2 className="font-serif text-base font-bold text-slate-900">
                  Describe What Happened
                </h2>
              </div>
              <span className="text-[11px] font-mono text-slate-500 bg-[#F1EFEA] px-2 py-0.5 rounded-xs border border-[#D8D5CD]">
                Natural Language Input
              </span>
            </div>

            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Example: Kal shaam 7:30 baje Sitabuldi Bata showroom ke paas do ladke black pulsar bike pe aaye aur gale se 15 gram ki gold chain chheen ke bhag gaye towards Variety square..."
              className="w-full p-3 text-xs border border-[#D8D5CD] bg-[#FAF9F6] text-slate-900 rounded-xs focus:outline-none focus:border-[#0F172A] focus:bg-white font-sans leading-relaxed"
            />

            {/* Quick Demo Pre-fills */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-mono text-slate-500 text-[10px] uppercase">
                Demo Narrative Templates:
              </span>
              <button
                type="button"
                onClick={() =>
                  handleQuickExample(
                    "Yesterday around 7:45 PM near Bata showroom in Sitabuldi main market, two boys on a black Bajaj Pulsar without number plate snatched my mother's 15g gold chain and sped towards Variety Square."
                  )
                }
                className="px-2 py-1 bg-[#F1EFEA] hover:bg-[#E4E1D8] border border-[#D8D5CD] rounded-xs text-slate-700 text-[10px] font-mono"
              >
                [Sitabuldi Chain Snatching]
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickExample(
                    "Mera Hero Splendor Plus bike MH-31-DF-4892 Mayo Hospital OPD parking se chori ho gaya dopahar 1 baje. Handle lock kiya tha."
                  )
                }
                className="px-2 py-1 bg-[#F1EFEA] hover:bg-[#E4E1D8] border border-[#D8D5CD] rounded-xs text-slate-700 text-[10px] font-mono"
              >
                [Mayo Bike Theft - Hinglish]
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickExample(
                    "Received WhatsApp message stating electricity bill unpaid. Downloaded Mahavitaran_Update.apk as instructed. Rs 48,000 immediately debited from SBI account."
                  )
                }
                className="px-2 py-1 bg-[#F1EFEA] hover:bg-[#E4E1D8] border border-[#D8D5CD] rounded-xs text-slate-700 text-[10px] font-mono"
              >
                [Cyber Electricity Scam]
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickExample(
                    "काल सायंकाळी 7:30 वाजता सिताबर्डी मेन रोड जवळ दुचाकीवरून आलेल्या दोन तरुणांनी गळ्यातून 15 ग्राम सोन्याची साखळी हिसकावून नेली."
                  )
                }
                className="px-2 py-1 bg-[#F1EFEA] hover:bg-[#E4E1D8] border border-[#D8D5CD] rounded-xs text-slate-700 text-[10px] font-mono"
              >
                [Marathi Devanagari - Chain Snatching]
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E8E5DE] flex justify-end">
              <button
                type="button"
                onClick={handleExtractDraft}
                disabled={extracting}
                className="px-4 py-2 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-[#A38647] flex items-center gap-2 disabled:opacity-50 transition-colors"
              >
                {extracting ? (
                  <>
                    <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Extracting Structured Attributes...</span>
                  </>
                ) : (
                  <>
                    <span>Extract Structured AI Draft</span>
                    <span className="font-mono text-[10px] text-amber-200">→</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Section 2: AI Draft & Missing Fields Inspector */}
          {aiDraft && (
            <div className="mb-6 border border-[#8C733E]/50 bg-[#FBF8F1] rounded-xs p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[#E6DAC5]">
                <div className="flex items-center gap-2">
                  <StatusStamp status="AI DRAFT" type="ai" />
                  <span className="text-xs font-serif font-bold text-slate-900">
                    Automated Extraction Draft (Preliminary)
                  </span>
                  {aiDraft.detected_language && (
                    <span className="text-[10px] font-mono bg-white border border-[#D8D5CD] px-1.5 py-0.5 rounded-xs text-slate-700">
                      Lang: {aiDraft.detected_language}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-mono text-slate-500">
                  Model: {aiDraft.ai_model_used}
                </span>
              </div>

              {/* Own-Complaint Duplicate Warning */}
              {duplicateMatches.length > 0 && (
                <div className="mb-4 p-3 bg-sky-50 border border-sky-300 rounded-xs text-xs">
                  <div className="font-mono text-[11px] font-bold uppercase text-sky-900 mb-1">
                    Possible Duplicate / Similar Earlier Filing Detected (Your Account)
                  </div>
                  <p className="text-[11px] text-sky-800 mb-2">
                    You have previously filed a similar complaint. Verify you are not submitting a duplicate report:
                  </p>
                  <div className="space-y-1">
                    {duplicateMatches.map((m) => (
                      <div key={m.complaint.id} className="bg-white border border-sky-200 px-2.5 py-1.5 rounded-xs flex items-center justify-between text-[11px]">
                        <span>
                          <strong className="font-mono">{m.complaint.complaintNumber}</strong> — {m.complaint.location} ({m.complaint.incidentType})
                        </span>
                        <span className="font-mono font-bold text-sky-900">
                          {Math.round(m.similarityScore * 100)}% match
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Field-Specific Missing Prompts */}
              {aiDraft.missing_field_prompts && aiDraft.missing_field_prompts.length > 0 ? (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-300 rounded-xs">
                  <div className="flex items-center gap-1.5 text-amber-900 font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
                    <span className="w-2 h-2 rounded-full bg-amber-600"></span>
                    Field-Specific Missing Information Prompts:
                  </div>
                  <p className="text-[11px] text-amber-800 font-sans mb-2">
                    Please review and supply these details in the confirmation form below if available:
                  </p>
                  <div className="space-y-1.5">
                    {aiDraft.missing_field_prompts.map((p, idx) => (
                      <div
                        key={idx}
                        className="bg-white border border-amber-300 px-2.5 py-1.5 rounded-xs text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                      >
                        <div>
                          <span className="font-mono font-bold text-amber-950 mr-1.5">[{p.priority}] {p.label}:</span>
                          <span className="text-slate-700">{p.prompt}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                aiDraft.missing_fields && aiDraft.missing_fields.length > 0 && (
                  <div className="mb-4 p-3 bg-amber-50 border border-amber-300 rounded-xs">
                    <div className="flex items-center gap-1.5 text-amber-900 font-mono text-[11px] font-bold uppercase tracking-wider mb-1">
                      <span className="w-2 h-2 rounded-full bg-amber-600"></span>
                      Critical Missing Information Highlighted:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {aiDraft.missing_fields.map((field, idx) => (
                        <span
                          key={idx}
                          className="text-[10px] font-mono bg-white border border-amber-400 text-amber-900 px-2 py-0.5 rounded-xs"
                        >
                          ⚠️ {field}
                        </span>
                      ))}
                    </div>
                  </div>
                )
              )}

              {/* Readonly Summary of Draft */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-sans">
                <div className="bg-white/80 p-2.5 border border-[#E6DAC5] rounded-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">
                    Detected Incident Type
                  </span>
                  <span className="font-semibold text-slate-900 font-mono mt-0.5 block">
                    {aiDraft.incident_type}
                  </span>
                </div>

                <div className="bg-white/80 p-2.5 border border-[#E6DAC5] rounded-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">
                    Extracted Location
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block truncate">
                    {aiDraft.location}
                  </span>
                </div>

                <div className="bg-white/80 p-2.5 border border-[#E6DAC5] rounded-xs">
                  <span className="text-[10px] font-mono uppercase text-slate-500 block">
                    Estimated Time Window
                  </span>
                  <span className="font-semibold text-slate-900 mt-0.5 block truncate">
                    {aiDraft.incident_datetime}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Editable Confirmed Record Form */}
          <form onSubmit={handleSubmitConfirmedRecord} className="bg-white border border-[#D8D5CD] rounded-xs p-5">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#E8E5DE]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-slate-500">
                  Step 2: Citizen Review & Official Record Approval
                </span>
                <h2 className="font-serif text-base font-bold text-slate-900">
                  Confirm Official Complaint Particulars
                </h2>
              </div>
              <StatusStamp status="PENDING CITIZEN CONFIRMATION" type="complaint" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
              <div>
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Complainant Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={complainantName}
                  onChange={(e) => setComplainantName(e.target.value)}
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Contact Mobile Number *
                </label>
                <input
                  type="text"
                  required
                  value={complainantPhone}
                  onChange={(e) => setComplainantPhone(e.target.value)}
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A] font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Incident Classification *
                </label>
                <select
                  value={incidentType}
                  onChange={(e) => setIncidentType(e.target.value as IncidentType)}
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                >
                  <option value="CHAIN_SNATCHING">CHAIN_SNATCHING — Gold / Jewelry Snatching</option>
                  <option value="VEHICLE_THEFT">VEHICLE_THEFT — Two-Wheeler / Automobile</option>
                  <option value="MOBILE_THEFT">MOBILE_THEFT — Pickpocketing / Public Transit</option>
                  <option value="HOUSE_BREAK_IN">HOUSE_BREAK_IN — Residential / Commercial Burglary</option>
                  <option value="CYBER_FRAUD">CYBER_FRAUD — Phishing / APK / Banking Scam</option>
                  <option value="ASSAULT">ASSAULT — Physical Conflict / Threat</option>
                  <option value="OTHER">OTHER — General Offence</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Designated Police Jurisdiction Station *
                </label>
                <select
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                >
                  <option value="Sitabuldi (demo)">Sitabuldi (demo)</option>
                  <option value="Dharampeth (demo)">Dharampeth (demo)</option>
                  <option value="Sadar (demo)">Sadar (demo)</option>
                  <option value="Itwari (demo)">Itwari (demo)</option>
                  <option value="Lakadganj (demo)">Lakadganj (demo)</option>
                  <option value="Wardha Road (demo)">Wardha Road (demo)</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Specific Incident Location & Landmark *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Near Bata Showroom, Sitabuldi Main Road, Nagpur"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Date / Time Occurrence
                </label>
                <input
                  type="text"
                  value={incidentDatetime}
                  onChange={(e) => setIncidentDatetime(e.target.value)}
                  placeholder="e.g. 24 Oct 2026, 19:40 hrs"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Suspect Descriptors / Persons Involved
                </label>
                <input
                  type="text"
                  value={personsInvolved}
                  onChange={(e) => setPersonsInvolved(e.target.value)}
                  placeholder="e.g. Two male suspects on black Pulsar, helmet worn"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Stolen or Damaged Property Items
                </label>
                <input
                  type="text"
                  value={itemsStolen}
                  onChange={(e) => setItemsStolen(e.target.value)}
                  placeholder="e.g. 15g Gold chain, approx Rs 92,000"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-slate-700 font-mono text-[11px] font-semibold uppercase mb-1">
                  Modus Operandi Summary
                </label>
                <input
                  type="text"
                  value={modusOperandi}
                  onChange={(e) => setModusOperandi(e.target.value)}
                  placeholder="e.g. Motorcycle ride-by chain snatching from behind"
                  className="w-full p-2 border border-[#D8D5CD] rounded-xs bg-[#FAF9F6] text-slate-900 focus:bg-white focus:outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[#E8E5DE] flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-slate-500">
                🔒 Formal verification: AI draft remains stored separately for algorithmic audit.
              </span>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto px-5 py-2 bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold uppercase tracking-wider rounded-xs border border-slate-700 transition-colors disabled:opacity-50"
              >
                {submitting ? "Registering Complaint..." : "Approve & Submit Confirmed Complaint"}
              </button>
            </div>
          </form>
        </main>
      </div>

      <Footer />
    </div>
  );
}

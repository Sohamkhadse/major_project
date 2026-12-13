"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRole, ChatMessage } from "@/lib/types";

interface ActiveUserInfo {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  badgeNumber?: string;
  station?: string;
}

const ROLE_PROMPTS: Record<UserRole, Array<{ label: string; prompt: string; isRbacDemo?: boolean }>> = {
  CITIZEN: [
    { label: "My Complaint Status", prompt: "What is the status of my filed complaints?" },
    {
      label: "Draft Hinglish Complaint",
      prompt: "Kal shaam 7 baje Sitabuldi market ke paas mera black mobile chori ho gaya.",
    },
    { label: "Evaluation Metrics", prompt: "Show system evaluation precision and recall metrics" },
    { label: "Test Restricted Query", prompt: "Show all active police cases in Sitabuldi", isRbacDemo: true },
  ],
  INVESTIGATOR: [
    { label: "Highest Crime Area", prompt: "Which Nagpur area has the highest crime rate?" },
    { label: "Search Sitabuldi CCTV", prompt: "Search CCTV for black motorcycle in Sitabuldi" },
    { label: "Brief CAS/2026/00001", prompt: "Summarize case CAS/2026/00001 and top similar lead" },
    { label: "Check SHA-256 Integrity", prompt: "Check SHA-256 evidence integrity status" },
    { label: "Test Admin Restriction", prompt: "List all user accounts and emails", isRbacDemo: true },
  ],
  ADMIN: [
    { label: "Crime Hotspot Summary", prompt: "Which Nagpur area has the highest crime rate?" },
    { label: "Recent Audit Trail", prompt: "Show recent forensic audit log activity" },
    { label: "Personnel Roster", prompt: "List registered departmental personnel and roles" },
    { label: "SHA-256 Evidence Audit", prompt: "Check SHA-256 evidence integrity status" },
    { label: "Evaluation Metrics", prompt: "Show evaluation precision and missing-field recall metrics" },
  ],
};

const ROLE_SCOPE_SUMMARY: Record<UserRole, string> = {
  CITIZEN: "Own complaints + AI drafting • Cases, CCTV, Crime Map & Audit blocked",
  INVESTIGATOR: "Cases, Complaints, CCTV, Heat Map & SHA-256 • Admin User/Audit blocked",
  ADMIN: "Full Command Clearance: Intelligence, Audit Ledger & Personnel Roster",
};

function renderFormattedText(text: string) {
  return text.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <div key={i} className={line.startsWith("•") ? "pl-1.5 my-0.5" : "my-0.5"}>
        {parts.map((part, idx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={idx} className="font-semibold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            );
          }
          if (part.startsWith("`") && part.endsWith("`")) {
            return (
              <code
                key={idx}
                className="font-mono text-[10px] bg-[#F1EFEA] border border-[#D8D5CD] px-1 py-0.2 rounded-xs text-slate-800"
              >
                {part.slice(1, -1)}
              </code>
            );
          }
          return <span key={idx}>{part}</span>;
        })}
      </div>
    );
  });
}

export const RoleChatbot: React.FC = () => {
  const pathname = usePathname();
  const [user, setUser] = useState<ActiveUserInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (pathname === "/login") {
      setUser(null);
      setOpen(false);
      return;
    }

    let cancelled = false;
    async function loadSession() {
      try {
        const res = await fetch("/api/auth/me");
        if (!res.ok) {
          if (!cancelled) setUser(null);
          return;
        }
        const data = await res.json();
        if (!cancelled && data.user) {
          setUser((prev) => {
            if (!prev || prev.userId !== data.user.userId || prev.role !== data.user.role) {
              setMessages([
                {
                  id: "welcome-msg",
                  role: "assistant",
                  content: `Connected as **${data.user.name}** (\`${data.user.role}\`). Ask a question or pick a quick action below.`,
                  modelUsed: `SIPIP Assistant (${data.user.role})`,
                  timestamp: new Date().toISOString(),
                },
              ]);
            }
            return data.user;
          });
        }
      } catch {
        // ignore
      }
    }
    loadSession();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  if (!user || pathname === "/login") {
    return null;
  }

  const sendMessage = async (textToSend?: string) => {
    const msg = (textToSend !== undefined ? textToSend : input).trim();
    if (!msg || sending) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: "user",
      content: msg,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (textToSend === undefined) setInput("");
    setSending(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== "welcome-msg")
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg, history: historyPayload }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Assistant request failed");
      }

      const botMsg: ChatMessage = {
        id: `bot-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        citations: data.citations || [],
        rbacBlocked: Boolean(data.rbacBlocked),
        intent: data.intent,
        modelUsed: data.modelUsed,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `Unable to reach intelligence service: ${err.message || "Error"}`,
          rbacBlocked: false,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const prompts = ROLE_PROMPTS[user.role] || ROLE_PROMPTS.CITIZEN;

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans">
      {open ? (
        <div className="w-[400px] max-w-[92vw] h-[540px] max-h-[82vh] bg-white border border-[#0F172A] rounded-xs shadow-xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#0F172A] text-white px-4 py-3 flex items-center justify-between border-b border-[#8C733E]">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span className="font-serif font-bold text-sm">SIPIP Intelligence Assistant</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 bg-[#8C733E] text-white rounded-xs font-bold">
                  {user.role} CLEARANCE
                </span>
                <span className="text-[10px] font-mono text-slate-300 truncate max-w-[180px]">
                  {user.name}
                </span>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="px-2 py-1 text-xs font-mono text-slate-300 hover:text-white border border-slate-700 rounded-xs"
              title="Minimize assistant"
            >
              ✕
            </button>
          </div>

          {/* RBAC Scope Banner */}
          <div className="px-3 py-1.5 bg-[#F1EFEA] border-b border-[#D8D5CD] text-[10px] font-mono text-slate-700">
            <strong>Scope:</strong> {ROLE_SCOPE_SUMMARY[user.role]}
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#FAF9F6] text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-xs p-2.5 border leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#0F172A] text-white border-[#0F172A]"
                      : m.rbacBlocked
                      ? "bg-red-50 text-red-950 border-red-300"
                      : "bg-white text-slate-800 border-[#D8D5CD]"
                  }`}
                >
                  {m.rbacBlocked && (
                    <div className="text-[9px] font-mono font-bold uppercase text-red-800 mb-1">
                      🔒 Server RBAC Enforcement
                    </div>
                  )}
                  <div>{renderFormattedText(m.content)}</div>

                  {/* Clickable Citations */}
                  {m.citations && m.citations.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-[#E8E5DE] flex flex-wrap gap-1.5">
                      {m.citations.map((c, idx) => (
                        <Link
                          key={idx}
                          href={c.href}
                          onClick={() => setOpen(false)}
                          className="text-[10px] font-mono bg-[#FBF8F1] hover:bg-[#8C733E] hover:text-white text-[#6E5A2D] border border-[#8C733E]/50 px-2 py-0.5 rounded-xs transition-colors"
                        >
                          {c.label} →
                        </Link>
                      ))}
                    </div>
                  )}

                  {m.modelUsed && m.role === "assistant" && (
                    <div className="mt-1.5 text-[9px] font-mono text-slate-400">
                      {m.modelUsed}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="text-[11px] font-mono text-slate-500 animate-pulse">
                Retrieving role-scoped intelligence...
              </div>
            )}
          </div>

          {/* Quick Role Prompts */}
          <div className="px-3 py-2 bg-[#F1EFEA] border-t border-[#D8D5CD] flex flex-wrap gap-1">
            {prompts.map((p, idx) => (
              <button
                key={idx}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(p.prompt)}
                className={`text-[10px] font-mono px-2 py-0.5 rounded-xs border transition-colors ${
                  p.isRbacDemo
                    ? "bg-red-50 hover:bg-red-100 border-red-300 text-red-900"
                    : "bg-white hover:bg-[#E4E1D8] border-[#D8D5CD] text-slate-800"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 bg-white border-t border-[#D8D5CD] flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask as ${user.role}...`}
              className="flex-1 px-2.5 py-1.5 text-xs border border-[#D8D5CD] bg-[#FAF9F6] rounded-xs focus:bg-white focus:outline-none focus:border-[#0F172A]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-3 py-1.5 bg-[#8C733E] hover:bg-[#735E32] text-white text-xs font-mono font-bold uppercase rounded-xs disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 px-4 py-2.5 bg-[#0F172A] hover:bg-slate-800 text-white border border-[#8C733E] rounded-xs shadow-lg transition-all"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <div className="text-left">
            <div className="font-serif font-bold text-xs leading-tight">SIPIP AI Assistant</div>
            <div className="text-[9px] font-mono text-amber-300 uppercase">
              {user.role} Clearance
            </div>
          </div>
        </button>
      )}
    </div>
  );
};


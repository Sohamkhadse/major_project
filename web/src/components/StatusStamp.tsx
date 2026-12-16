import React from "react";
import { CaseStatus, ComplaintStatus, CasePriority } from "@/lib/types";

interface StatusStampProps {
  status: CaseStatus | ComplaintStatus | CasePriority | string;
  type?: "case" | "complaint" | "priority" | "ai" | "decision";
}

export const StatusStamp: React.FC<StatusStampProps> = ({ status, type = "case" }) => {
  const s = (status || "").toUpperCase();

  let colorClasses = "border-slate-500 bg-slate-50 text-slate-700";

  if (type === "case" || type === "complaint") {
    switch (s) {
      case "REGISTERED":
      case "SUBMITTED":
        colorClasses = "border-slate-600 bg-slate-100 text-slate-800";
        break;
      case "UNDER_INVESTIGATION":
        colorClasses = "border-amber-700 bg-amber-50 text-amber-900";
        break;
      case "EVIDENCE_COLLECTED":
        colorClasses = "border-sky-700 bg-sky-50 text-sky-900";
        break;
      case "CHARGESHEET_FILED":
        colorClasses = "border-purple-700 bg-purple-50 text-purple-900";
        break;
      case "SOLVED":
        colorClasses = "border-emerald-800 bg-emerald-100 text-emerald-950 font-bold";
        break;
      case "CLOSED":
        colorClasses = "border-emerald-700 bg-emerald-50 text-emerald-900";
        break;
      case "CONVERTED_TO_CASE":
        colorClasses = "border-indigo-700 bg-indigo-50 text-indigo-900";
        break;
      case "REJECTED":
        colorClasses = "border-red-700 bg-red-50 text-red-900";
        break;
    }
  } else if (type === "priority") {
    switch (s) {
      case "CRITICAL":
        colorClasses = "border-red-700 bg-red-50 text-red-900 font-bold";
        break;
      case "HIGH":
        colorClasses = "border-amber-700 bg-amber-50 text-amber-900";
        break;
      case "MEDIUM":
        colorClasses = "border-blue-700 bg-blue-50 text-blue-900";
        break;
      case "LOW":
        colorClasses = "border-slate-500 bg-slate-50 text-slate-700";
        break;
    }
  } else if (type === "decision") {
    if (s === "CONFIRMED") {
      colorClasses = "border-emerald-700 bg-emerald-50 text-emerald-900 font-bold";
    } else if (s === "REJECTED") {
      colorClasses = "border-red-700 bg-red-50 text-red-900";
    }
  } else if (type === "ai") {
    colorClasses = "border-[#8C733E] bg-[#FBF8F1] text-[#6E5A2D] font-mono";
  }

  const label = s.replace(/_/g, " ");

  return (
    <span className={`badge-stamp ${colorClasses}`}>
      {type === "ai" && <span className="w-1.5 h-1.5 rounded-full bg-[#8C733E] inline-block animate-pulse"></span>}
      {label}
    </span>
  );
};

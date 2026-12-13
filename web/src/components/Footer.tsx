import React from "react";

export const Footer: React.FC = () => {
  return (
    <footer className="mt-auto border-t border-[#D8D5CD] bg-[#F1EFEA] text-slate-600 text-xs py-3 px-4 font-sans">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <div>
          <span className="font-serif font-bold text-slate-800">SIPIP</span>
          <span className="mx-1.5 text-slate-400">|</span>
          <span>Smart Integrated Police Intelligence Platform</span>
          <span className="mx-1.5 text-slate-400">•</span>
          <span className="font-mono text-[11px] text-[#8C733E]">v1.0.4-phase1 (academic prototype)</span>
        </div>
        <div className="font-mono text-[11px] text-slate-500">
          Synthetic Data for Demonstration • Jurisdictional Zone: Sitabuldi (demo) • Build 2026.10.25
        </div>
      </div>
    </footer>
  );
};

import type { Metadata } from "next";
import "./globals.css";
import { RoleChatbot } from "@/components/RoleChatbot";

export const metadata: Metadata = {
  title: "SIPIP — Smart Integrated Police Intelligence Platform (Demo)",
  description: "B.Tech CSE Final-Year Academic Prototype: Smart case management, AI draft extraction, and vector similarity intelligence for police records.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#F8F7F4] text-[#111827]">
        {children}
        <RoleChatbot />
      </body>
    </html>
  );
}

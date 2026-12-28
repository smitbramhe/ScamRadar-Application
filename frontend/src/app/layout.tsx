import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import ScamRadarChat from "@/components/ScamRadarChat";

export const metadata: Metadata = {
  title: "ScamRadar — Catching Scam Waves Before They Spread",
  description:
    "Check suspicious messages, links, and screenshots, inspect scam server risk, spot spreading scam waves, and generate 1930-ready cybercrime reports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="grid-bg min-h-screen antialiased">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
        <footer className="no-print border-t border-slate-800/70 py-5 text-center text-xs text-slate-500">
          ScamRadar • OpenVerse Hackathon Prototype • Always verify alerts with official bank apps or call{" "}
          <span className="font-semibold text-slate-300">1930</span> / visit{" "}
          <span className="font-semibold text-slate-300">cybercrime.gov.in</span>
        </footer>
        <ScamRadarChat />
      </body>
    </html>
  );
}

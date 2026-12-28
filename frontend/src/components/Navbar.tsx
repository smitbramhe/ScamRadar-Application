"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Archive,
  PhoneCall,
  QrCode,
  Radar,
  Search,
  Users,
} from "lucide-react";

const navItems = [
  { href: "/", label: "Scam Scanner", icon: Search },
  { href: "/dashboard", label: "URL & QR", icon: QrCode },
  { href: "/waves", label: "Scam Waves", icon: Radar },
  { href: "/family", label: "Family Shield", icon: Users },
  { href: "/report", label: "Emergency Help", icon: PhoneCall, danger: true },
  { href: "/vault", label: "History", icon: Archive },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="no-print sticky top-0 z-50 border-b border-slate-800/80 bg-[#060913]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/15 text-red-400 shadow-[0_0_16px_rgba(239,68,68,0.28)]">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white">
              Scam<span className="text-red-400">Radar</span>
            </div>
            <div className="text-[11px] text-slate-400">
              Catching Scam Waves Early
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition sm:px-3 sm:text-sm ${
                  active
                    ? item.danger
                      ? "border border-red-500/50 bg-red-600/25 text-red-200"
                      : "border border-cyan-500/40 bg-cyan-500/15 text-white"
                    : item.danger
                    ? "border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                    : "border border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Archive, Download, Printer, Trash2 } from "lucide-react";
import { VaultItem, deleteVaultApi, fetchVaultApi } from "@/lib/api";

export default function VaultPage() {
  const [items, setItems] = useState<VaultItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await fetchVaultApi();
      setItems(res.items);
    } catch {}
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id: number) {
    await deleteVaultApi(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "scamradar-evidence-vault.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-400">
            <Archive className="h-4 w-4" />
            Evidence Vault
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            Saved Report History
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Sensitive details (OTPs, PAN, Aadhaar, phone numbers, emails) are masked automatically before saving.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="cyber-card rounded-2xl p-10 text-center text-sm text-slate-400">
          Loading saved history...
        </div>
      ) : items.length === 0 ? (
        <div className="cyber-card rounded-2xl p-12 text-center">
          <Archive className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <h2 className="text-base font-semibold text-white">No saved evidence yet</h2>
          <p className="mt-1 text-xs text-slate-400">
            Scan a message on the Scam Scanner page and click &ldquo;Save Evidence&rdquo; to keep a redacted record here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="cyber-card rounded-2xl p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">{item.title}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        item.risk_level === "high"
                          ? "bg-red-500/20 text-red-300"
                          : item.risk_level === "suspicious"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-emerald-500/20 text-emerald-300"
                      }`}
                    >
                      Risk {item.risk_score}/100
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Saved {new Date(item.created_at).toLocaleString()}
                    {item.url ? ` • ${item.url}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="no-print inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-400 hover:border-red-500/50 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
              <p className="mt-2.5 rounded-lg border border-slate-800 bg-[#070d1c] p-3 text-xs text-slate-200">
                {item.redacted_text}
              </p>
              {item.notes && (
                <p className="mt-2 text-[11px] text-slate-400">{item.notes}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  Globe,
  MapPin,
  Phone,
  Radar,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import IndiaWaveMap from "@/components/IndiaWaveMap";
import {
  ScamWave,
  StatsResponse,
  WaveAnalytics,
  fetchStatsApi,
  fetchWavesApi,
} from "@/lib/api";

const CATEGORIES = [
  { value: "all", label: "All Categories" },
  { value: "electricity_bill", label: "Electricity Bill" },
  { value: "fake_kyc", label: "Fake KYC" },
  { value: "upi_scam", label: "UPI / QR" },
  { value: "digital_arrest", label: "Digital Arrest" },
  { value: "job_scam", label: "Job / Investment" },
  { value: "courier_scam", label: "Courier / Parcel" },
];

export default function WavesPage() {
  const [waves, setWaves] = useState<ScamWave[]>([]);
  const [analytics, setAnalytics] = useState<WaveAnalytics | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [syntheticTotal, setSyntheticTotal] = useState(0);
  const [realTotal, setRealTotal] = useState(0);
  const [category, setCategory] = useState("all");
  const [days, setDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  async function loadAll(cat = category, d = days) {
    setLoading(true);
    try {
      const [wRes, sRes] = await Promise.all([fetchWavesApi(cat, d), fetchStatsApi()]);
      setWaves(wRes.waves);
      setAnalytics(wRes.analytics);
      setSyntheticTotal(wRes.synthetic_reports);
      setRealTotal(wRes.real_reports);
      setStats(sRes);
      if (wRes.waves.length > 0) setSelected(wRes.waves[0].wave_id);
      else setSelected(null);
    } catch {}
    setLoading(false);
  }

  useEffect(() => {
    loadAll(category, days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, days]);

  const activeWave = waves.find((w) => w.wave_id === selected) || waves[0];
  const maxTimeline = Math.max(1, ...(analytics?.timeline.map((t) => t.count) || [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Radar className="h-4 w-4" />
            Scam DNA & Early Warning
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
            Live Scam Waves
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Groups related reports even when wording, numbers, or domains change.
            Unverified clusters are marked as suspected.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#0b1224] px-3 py-2 text-xs text-white"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-[#0b1224] px-3 py-2 text-xs text-white"
          >
            <option value={0}>All Time</option>
            <option value={1}>Last 24 Hours</option>
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
          </select>
          <button
            type="button"
            onClick={() => loadAll()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-500/50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Honest Data Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
        <span>
          <strong>Data Transparency:</strong> Showing{" "}
          <strong>{realTotal}</strong> user-submitted report(s) and{" "}
          <strong>{syntheticTotal}</strong> labeled synthetic demo report(s).
        </span>
        {stats?.model_metrics?.accuracy && (
          <span className="flex items-center gap-1 text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Accuracy {stats.model_metrics.accuracy}% • F1 {stats.model_metrics.scam_f1 ?? "—"}% • False-Positive {stats.model_metrics.false_positive_rate ?? "—"}%
          </span>
        )}
      </div>

      {/* Trend Chart + India Regional Map */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="cyber-card rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
            <BarChart3 className="h-4 w-4" /> Report Timeline
          </div>
          {!analytics?.timeline?.length ? (
            <div className="py-16 text-center text-xs text-slate-400">
              No reports match the selected filter yet.
            </div>
          ) : (
            <div className="flex h-48 items-end gap-3 pt-6">
              {analytics.timeline.map((t) => (
                <div key={t.date} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-xs font-bold text-white">{t.count}</span>
                  <div
                    className="w-full max-w-[54px] rounded-t-lg bg-gradient-to-t from-red-600 to-amber-400 transition-all"
                    style={{ height: `${Math.max(12, (t.count / maxTimeline) * 140)}px` }}
                  />
                  <span className="text-[11px] text-slate-400">{t.date}</span>
                </div>
              ))}
            </div>
          )}

          {analytics?.categories && analytics.categories.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4">
              {analytics.categories.map((c) => (
                <span
                  key={c.name}
                  className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-[11px] text-slate-200"
                >
                  {c.name}: <strong className="text-red-400">{c.count}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="cyber-card rounded-2xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
            <MapPin className="h-4 w-4" /> Approximate India Region Clusters
          </div>
          <IndiaWaveMap regions={analytics?.regions || []} />
        </div>
      </div>

      {/* Clusters List + Detail View */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          {waves.length === 0 ? (
            <div className="cyber-card rounded-2xl p-6 text-center text-xs text-slate-400">
              No waves found for this filter.
            </div>
          ) : (
            waves.map((w) => {
              const isActive = activeWave?.wave_id === w.wave_id;
              return (
                <button
                  key={w.wave_id}
                  type="button"
                  onClick={() => setSelected(w.wave_id)}
                  className={`cyber-card w-full rounded-2xl p-4 text-left transition ${
                    isActive ? "border-red-500/50 bg-red-500/10" : "hover:border-slate-600"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] text-slate-400">{w.wave_id}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            w.status === "Suspected Wave"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {w.status}
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                          <TrendingUp className="h-2.5 w-2.5" /> {w.trend}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-white">{w.title}</h3>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Confidence: {w.confidence} •{" "}
                        {w.synthetic_count > 0 && w.real_count === 0
                          ? "Synthetic demo"
                          : w.real_count > 0 && w.synthetic_count > 0
                          ? `${w.real_count} real + ${w.synthetic_count} demo`
                          : `${w.real_count} real`}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-extrabold text-red-400">{w.report_count}</div>
                      <div className="text-[10px] uppercase text-slate-400">Reports</div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="cyber-card rounded-2xl p-5 lg:col-span-7">
          {!activeWave ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Select a suspected campaign on the left to inspect its shared indicators.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border-b border-slate-800 pb-4">
                <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-semibold text-red-300">
                  <AlertTriangle className="h-3 w-3" />
                  {activeWave.wave_id} • {activeWave.status} • Confidence: {activeWave.confidence}
                </span>
                <h2 className="mt-1.5 text-xl font-bold text-white">{activeWave.title}</h2>
                <p className="text-xs text-slate-400">
                  First seen: {new Date(activeWave.first_seen).toLocaleDateString()} • Last seen:{" "}
                  {new Date(activeWave.latest_seen).toLocaleDateString()} • Regions:{" "}
                  {activeWave.regions.join(", ")}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activeWave.evidence_tags.map((e) => (
                    <span
                      key={e}
                      className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-200"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                  <div className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase text-red-400">
                    <Globe className="h-3.5 w-3.5" /> Connected Domains
                  </div>
                  {activeWave.domains.length === 0 ? (
                    <div className="text-xs text-slate-500">None</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeWave.domains.map((d) => (
                        <Link
                          key={d}
                          href={`/dashboard?url=${encodeURIComponent("http://" + d)}`}
                          className="rounded-md border border-red-500/35 bg-red-500/10 px-2 py-1 font-mono text-xs text-red-300 hover:bg-red-500/20"
                        >
                          {d}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                  <div className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase text-amber-400">
                    <Phone className="h-3.5 w-3.5" /> Masked Phone Indicators
                  </div>
                  {activeWave.phone_numbers.length === 0 ? (
                    <div className="text-xs text-slate-500">None</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeWave.phone_numbers.map((p) => (
                        <span
                          key={p}
                          className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1 font-mono text-xs text-amber-300"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Redacted Cluster Reports ({activeWave.report_count})
                </div>
                <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                  {activeWave.reports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-800/80 bg-[#070d1c] p-3 text-xs"
                    >
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-cyan-300">
                          {r.channel} • {r.region}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              r.is_synthetic
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {r.is_synthetic ? "Demo" : "Real"}
                          </span>
                          <span className="rounded bg-red-500/20 px-1.5 py-0.5 font-semibold text-red-300">
                            Risk {r.risk_score}/100
                          </span>
                        </div>
                      </div>
                      <p className="text-slate-200">{r.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

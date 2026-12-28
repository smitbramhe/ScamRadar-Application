"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileWarning,
  Globe,
  Loader2,
  QrCode,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import RiskGauge from "@/components/RiskGauge";
import WorldGeoMap from "@/components/WorldGeoMap";
import {
  OfficialChannel,
  UpiCheckResult,
  UrlIntelResult,
  analyzeUrlApi,
  checkUpiApi,
  fetchDirectoryApi,
  saveLastCase,
} from "@/lib/api";

const DEMO_URLS = [
  "http://sbi-kyc-update.xyz/verify",
  "http://bescom-quickpay.xyz",
  "https://sbi.co.in",
];

function DashboardInner() {
  const params = useSearchParams();
  const initialUrl = params.get("url") || "http://sbi-kyc-update.xyz/verify";
  const [tab, setTab] = useState<"url" | "upi">("url");

  // URL checker state
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [data, setData] = useState<UrlIntelResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // UPI / QR checker state
  const [upiInput, setUpiInput] = useState("");
  const [upiNote, setUpiNote] = useState("");
  const [upiResult, setUpiResult] = useState<UpiCheckResult | null>(null);
  const [upiLoading, setUpiLoading] = useState(false);
  const [upiError, setUpiError] = useState("");

  // Official Directory
  const [dirQuery, setDirQuery] = useState("");
  const [channels, setChannels] = useState<OfficialChannel[]>([]);

  async function runCheck(target: string) {
    if (!target.trim()) return;
    setLoading(true);
    setError("");
    try {
      const res = await analyzeUrlApi(target.trim());
      setData(res);
      saveLastCase({
        source_feature: "URL Checker",
        message: "",
        url: res.url,
        category:
          res.risk_score >= 70
            ? "High-Risk Suspicious Link"
            : res.risk_score >= 35
            ? "Suspicious Website Link"
            : "Official / Safe Website Link",
        risk_score: String(res.risk_score),
        server_info: `IP ${res.ip_address} (${res.geo_location.city}, ${res.geo_location.country}), ISP: ${res.details.isp}`,
        reasons: res.signals.join("; "),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not inspect link.");
    } finally {
      setLoading(false);
    }
  }

  async function runUpiCheck(payloadOverride?: string) {
    const val = (payloadOverride ?? upiInput).trim();
    if (!val) {
      setUpiError("Paste a UPI ID, payment link, or upload a QR image.");
      return;
    }
    setUpiError("");
    setUpiLoading(true);
    try {
      const res = await checkUpiApi({ payload: val, note: upiNote });
      setUpiResult(res);
    } catch (err) {
      setUpiError(err instanceof Error ? err.message : "Could not check UPI / QR.");
    } finally {
      setUpiLoading(false);
    }
  }

  async function handleQrUpload(file: File | null) {
    if (!file) return;
    setUpiError("");
    try {
      const jsQR = (await import("jsqr")).default;
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height);
      if (code?.data) {
        setUpiInput(code.data);
        await runUpiCheck(code.data);
      } else {
        setUpiError("No readable QR code found in this image. Try a clearer photo.");
      }
    } catch {
      setUpiError("Could not decode QR image. Please try another file or paste the UPI ID.");
    }
  }

  useEffect(() => {
    runCheck(initialUrl);
    fetchDirectoryApi("").then((r) => setChannels(r.channels)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  useEffect(() => {
    fetchDirectoryApi(dirQuery).then((r) => setChannels(r.channels)).catch(() => {});
  }, [dirQuery]);

  const statusPill = (status: string) => {
    if (status === "flagged") return "border-red-500/40 bg-red-500/15 text-red-300";
    if (status === "checked" || status === "clean") return "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";
    return "border-slate-700 bg-slate-800/80 text-slate-300";
  };

  return (
    <div className="space-y-6">
      {/* Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            URL & QR Safety Checker
          </h1>
          <p className="text-sm text-slate-400">
            Inspect links without opening them, decode UPI QR codes without paying, and verify official channels.
          </p>
        </div>

        <div className="flex gap-1.5 rounded-xl border border-slate-800 bg-[#0b1224] p-1">
          <button
            type="button"
            onClick={() => setTab("url")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === "url" ? "bg-cyan-500/20 text-cyan-200" : "text-slate-400 hover:text-white"
            }`}
          >
            <Globe className="h-3.5 w-3.5" /> URL & Domain
          </button>
          <button
            type="button"
            onClick={() => setTab("upi")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === "upi" ? "bg-cyan-500/20 text-cyan-200" : "text-slate-400 hover:text-white"
            }`}
          >
            <QrCode className="h-3.5 w-3.5" /> UPI & QR Code
          </button>
        </div>
      </div>

      {tab === "url" ? (
        <>
          <div className="cyber-card flex flex-col gap-4 rounded-2xl p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-500/40 bg-red-500/15 text-red-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-white">Link & Domain Risk Report</h2>
                <p className="text-xs text-slate-400">
                  Checks link structure, redirects, and server hosting safely without accessing private networks.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runCheck(urlInput);
              }}
              className="flex w-full max-w-md flex-col gap-2"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Enter link (e.g. sbi-kyc-update.xyz)"
                  className="w-full rounded-xl border border-slate-700 bg-[#070d1c] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Check
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DEMO_URLS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => {
                      setUrlInput(u);
                      runCheck(u);
                    }}
                    className="rounded-md border border-slate-800 bg-slate-900/70 px-2 py-0.5 text-[11px] text-slate-400 hover:text-white"
                  >
                    {u.replace(/^https?:\/\//, "").split("/")[0]}
                  </button>
                ))}
              </div>
            </form>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
              {error}
            </div>
          )}

          {data && (
            <>
              <div className="grid gap-4 md:grid-cols-4">
                <div className="cyber-card rounded-2xl p-4 md:col-span-3">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <div className="text-xs uppercase text-slate-400">Server IP</div>
                      <div className="mt-1 font-mono text-xl font-bold text-cyan-300">
                        {data.ip_address}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-400">{data.domain}</div>
                    </div>
                    <div>
                      <div className="text-xs uppercase text-slate-400">Risk Score</div>
                      <div
                        className={`mt-1 text-xl font-bold ${
                          data.risk_score >= 70
                            ? "text-red-400"
                            : data.risk_score >= 35
                            ? "text-amber-400"
                            : "text-emerald-400"
                        }`}
                      >
                        {data.risk_score} / 100
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">{data.risk_level}</div>
                    </div>
                    <div>
                      <div className="text-xs uppercase text-slate-400">Domain Age</div>
                      <div className="mt-1 text-sm font-semibold text-white">
                        {data.details.domain_age}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        New age alone does not prove fraud.
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 border-t border-slate-800/80 pt-2.5 text-xs text-slate-400">
                    {data.note}
                  </p>

                  {data.check_statuses && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {data.check_statuses.map((c) => (
                        <span
                          key={c.name}
                          title={c.detail || ""}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${statusPill(
                            c.status
                          )}`}
                        >
                          {c.name}: {c.status}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="cyber-card flex items-center justify-center rounded-2xl p-4">
                  <RiskGauge score={data.risk_score} label={data.risk_level} />
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="cyber-card rounded-2xl p-5 lg:col-span-6">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    <Globe className="h-4 w-4" /> Approximate Hosting Location
                  </div>
                  <WorldGeoMap
                    country={data.geo_location.country}
                    region={data.geo_location.region}
                    city={data.geo_location.city}
                    latitude={data.geo_location.latitude}
                    longitude={data.geo_location.longitude}
                    isHighRisk={data.risk_score >= 35}
                  />
                </div>

                <div className="cyber-card rounded-2xl p-5 lg:col-span-6">
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                    <AlertCircle className="h-4 w-4" /> Risk Checks & Action
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {data.risk_indicators.map((ind) => (
                      <div
                        key={ind.label}
                        className="flex items-center justify-between rounded-lg border border-slate-800/70 bg-slate-900/50 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-300">{ind.label}</span>
                        <span
                          className={`font-semibold ${
                            ind.level === "High" || ind.level === "Listed"
                              ? "text-red-400"
                              : ind.level === "Medium"
                              ? "text-amber-300"
                              : ind.level === "Unavailable" || ind.level === "Unknown"
                              ? "text-slate-400"
                              : "text-emerald-300"
                          }`}
                        >
                          {ind.level}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 rounded-xl border border-slate-800 bg-[#070d1c] p-3.5 text-xs">
                    <div className="mb-2 flex items-center gap-2 font-semibold text-white">
                      {data.risk_score >= 70 ? (
                        <ShieldAlert className="h-4 w-4 text-red-400" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      )}
                      {data.recommendation}
                    </div>
                    <ul className="space-y-1 text-slate-400">
                      {data.signals.map((s, i) => (
                        <li key={i}>• {s}</li>
                      ))}
                    </ul>
                    <Link
                      href="/report"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
                    >
                      <FileWarning className="h-3.5 w-3.5" /> Prepare 1930 Report
                    </Link>
                  </div>
                </div>
              </div>

              <div className="cyber-card rounded-2xl p-5">
                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <Server className="h-4 w-4 text-cyan-400" /> Server Details
                </div>
                <div className="grid gap-x-8 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  {[
                    ["IP", data.details.ip_address],
                    ["ASN", data.details.asn],
                    ["ISP / Host", data.details.isp],
                    ["Registrar", data.details.registrar || "Unknown"],
                    ["Abuse Contact (Takedown)", data.details.abuse_email || "Unavailable"],
                    ["Registered On", data.details.registered_on || "Unknown"],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-slate-800/70 bg-slate-900/50 p-2.5">
                      <div className="text-[10px] uppercase text-slate-400">{k}</div>
                      <div className="mt-0.5 truncate font-mono font-medium text-white" title={v}>{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        /* UPI & QR CHECKER TAB */
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="cyber-card space-y-4 rounded-2xl p-5 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-white">UPI ID & QR Code Checker</h2>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25">
                <Upload className="h-3.5 w-3.5" /> Upload QR Image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleQrUpload(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              <strong>Important:</strong> Scanning here does NOT initiate any payment.
              Entering your UPI PIN always authorizes <strong>sending money</strong> — never receiving it.
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const s = "upi://pay?pa=cashback-refund@ybl&pn=ClaimReward&am=4999&tn=Receive%20Cashback%20Now";
                  setUpiInput(s);
                  runUpiCheck(s);
                }}
                className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-xs text-slate-300 hover:text-white"
              >
                Sample Fake Reward QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setUpiInput("sharmakirana@okaxis");
                  setUpiNote("Grocery bill");
                  runUpiCheck("sharmakirana@okaxis");
                }}
                className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-xs text-slate-300 hover:text-white"
              >
                Sample Shop UPI
              </button>
            </div>

            <textarea
              rows={3}
              value={upiInput}
              onChange={(e) => setUpiInput(e.target.value)}
              placeholder="Paste UPI ID (name@bank) or decoded upi://pay?... text"
              className="w-full rounded-xl border border-slate-700 bg-[#070d1c] p-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
            <input
              value={upiNote}
              onChange={(e) => setUpiNote(e.target.value)}
              placeholder="What did the sender tell you? (e.g. 'scan to receive refund')"
              className="w-full rounded-xl border border-slate-700 bg-[#070d1c] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />

            {upiError && (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {upiError}
              </div>
            )}

            <button
              type="button"
              onClick={() => runUpiCheck()}
              disabled={upiLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-3 text-sm font-semibold text-white hover:from-cyan-500 hover:to-blue-500"
            >
              {upiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              Check UPI / QR Safety
            </button>
          </div>

          <div className="cyber-card rounded-2xl p-5 lg:col-span-6">
            {!upiResult ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-slate-400">
                <QrCode className="mb-3 h-10 w-10 text-slate-500" />
                <p className="text-sm">Upload a QR image or paste a UPI ID to inspect it safely.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-semibold text-cyan-300">{upiResult.input_type}</div>
                    <h3 className="font-mono text-lg font-bold text-white">{upiResult.upi_id}</h3>
                    <div className="text-[11px] text-slate-400">{upiResult.verified_status}</div>
                  </div>
                  <RiskGauge score={upiResult.risk_score} label={upiResult.risk_level} />
                </div>

                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Payee Name</div>
                    <div className="font-semibold text-white">{upiResult.payee_name}</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5">
                    <div className="text-[10px] uppercase text-slate-400">Amount Requested</div>
                    <div className="font-semibold text-amber-300">{upiResult.amount}</div>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs text-slate-200">
                  {upiResult.warnings.map((w, i) => (
                    <li key={i} className="rounded-lg border border-slate-800 bg-[#070d1c] px-3 py-2">
                      {upiResult.risk_score >= 35 ? "⚠️ " : "✓ "}
                      {w}
                    </li>
                  ))}
                </ul>

                <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs font-medium text-red-200">
                  {upiResult.pin_warning}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Official Channel Verification Directory */}
      <div className="cyber-card rounded-2xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Official Channel Directory
            </h2>
            <p className="text-xs text-slate-400">
              Never call numbers copied from a suspicious message. Verify directly here.
            </p>
          </div>
          <input
            value={dirQuery}
            onChange={(e) => setDirQuery(e.target.value)}
            placeholder="Search bank, electricity, courier..."
            className="w-full max-w-xs rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {channels.slice(0, 9).map((ch) => (
            <div
              key={ch.name}
              className="flex flex-col justify-between gap-1.5 rounded-xl border border-slate-800 bg-[#070d1c] p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">{ch.name}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                  {ch.type}
                </span>
              </div>
              <div className="text-slate-400">Helpline: {ch.helpline}</div>
              <a
                href={ch.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-cyan-300 hover:underline"
              >
                {ch.website.replace(/^https?:\/\//, "")}
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-400">Loading checker...</div>}>
      <DashboardInner />
    </Suspense>
  );
}

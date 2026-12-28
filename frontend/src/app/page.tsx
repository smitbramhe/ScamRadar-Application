"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileWarning,
  Globe,
  Image as ImageIcon,
  Loader2,
  PhoneCall,
  Radar,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react";
import RiskGauge from "@/components/RiskGauge";
import {
  AnalyzeResult,
  StatsResponse,
  analyzeMessageApi,
  fetchStatsApi,
  saveLastCase,
  saveVaultApi,
  submitFeedbackApi,
} from "@/lib/api";

const SAMPLES = [
  {
    label: "Electricity Bill",
    message:
      "BESCOM Alert: Your electricity power will be disconnected tonight at 9:30 PM because last month bill was unpaid. Call officer 9823456712 immediately.",
  },
  {
    label: "Fake KYC SMS",
    message:
      "Dear customer your SBI account will be blocked today. Update KYC immediately at http://sbi-kyc-update.xyz/verify",
  },
  {
    label: "UPI QR Scam",
    message:
      "OLX buyer sent Rs 10000. Scan this QR code and enter your UPI PIN to receive money immediately.",
  },
  {
    label: "Digital Arrest",
    message:
      "This is Mumbai Crime Branch. A parcel in your name contains illegal drugs. You are under digital arrest. Transfer bail amount immediately.",
  },
  {
    label: "Genuine Bank OTP",
    message:
      "654321 is your OTP for SBI NetBanking login. Do not share this OTP with anyone. Valid for 10 minutes.",
  },
];

export default function HomePage() {
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [channel, setChannel] = useState("SMS");
  const [region, setRegion] = useState("Pune, Maharashtra");
  const [consentShare, setConsentShare] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [ocrNotice, setOcrNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [expLang, setExpLang] = useState<"en" | "hi" | "hinglish">("en");
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedVault, setSavedVault] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<string | null>(null);

  useEffect(() => {
    fetchStatsApi().then(setStats).catch(() => {});
  }, []);

  async function handleAnalyze(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!message.trim() && !url.trim()) {
      setError("Paste a message, enter a link, or upload a screenshot first.");
      return;
    }
    setError("");
    setFeedbackSent(null);
    setSavedVault(false);
    setLoading(true);
    try {
      const data = await analyzeMessageApi({
        message,
        url,
        channel,
        region,
        save_to_waves: consentShare,
      });
      setResult(data);
      saveLastCase({
        source_feature: "Scam Scanner",
        message: message.trim(),
        url: url.trim() || data.urls[0] || "",
        category: data.category_label,
        risk_score: String(data.risk_score),
        server_info: data.url_intel
          ? `IP ${data.url_intel.ip_address} (${data.url_intel.geo_location.city}, ${data.url_intel.geo_location.country})`
          : "",
        reasons: data.reasons.join("; "),
      });
      fetchStatsApi().then(setStats).catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach backend server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleScreenshotUpload(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid image file (PNG, JPG, or WebP).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Image is too large. Please upload a screenshot smaller than 8 MB.");
      return;
    }
    setError("");
    setOcrNotice("");
    setOcrLoading(true);
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      const ret = await worker.recognize(file);
      await worker.terminate();
      const extracted = ret.data.text.trim();
      if (extracted && extracted.length >= 6) {
        setMessage(extracted);
        setOcrNotice("Text extracted from screenshot. Please review and remove any private details before scanning.");
      } else {
        setError("This screenshot looks blurry or has very little text. Try a sharper crop or type the message.");
      }
    } catch {
      setError("Could not read this screenshot. Please paste the message text manually.");
    } finally {
      setOcrLoading(false);
    }
  }

  function handleSpeak() {
    if (!result || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const text =
      expLang === "hi"
        ? result.hindi_warning
        : expLang === "hinglish"
        ? result.hinglish_warning
        : `${result.verdict}. Risk score ${result.risk_score} out of 100. ${result.simple_advice}`;
    const utter = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const target = expLang === "hi" ? "hi-IN" : "en-IN";
    const match =
      voices.find((v) => v.lang.toLowerCase() === target.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(target.split("-")[0])) ||
      voices[0];
    if (match) {
      utter.voice = match;
      utter.lang = match.lang;
    }
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  }

  async function handleSaveVault() {
    if (!result) return;
    try {
      await saveVaultApi({
        title: result.category_label,
        category: result.category,
        risk_level: result.risk_level,
        risk_score: result.risk_score,
        text: message || url,
        url: url || result.urls[0] || "",
        notes: result.reasons.join(" | "),
      });
      setSavedVault(true);
    } catch {
      setError("Could not save to report history right now.");
    }
  }

  async function handleCopyWarning() {
    if (!result) return;
    await navigator.clipboard.writeText(result.family_warning_text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleFeedback(verdict: "confirmed_scam" | "actually_safe") {
    if (!result?.saved_report_id) {
      setFeedbackSent(verdict);
      return;
    }
    try {
      await submitFeedbackApi(result.saved_report_id, verdict);
      setFeedbackSent(verdict);
    } catch {}
  }

  return (
    <div className="space-y-7">
      {/* Emergency Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-gradient-to-r from-red-950/60 via-red-900/30 to-[#0c1222] px-4 py-3">
        <div className="flex items-center gap-2.5 text-sm text-red-100">
          <PhoneCall className="h-4 w-4 shrink-0 text-red-400" />
          <span>
            Already sent money or clicked a suspicious payment link? Act immediately.
          </span>
        </div>
        <Link
          href="/report"
          className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-red-500 sm:text-sm"
        >
          I Already Paid — Emergency Help
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Hero */}
      <section className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <Radar className="h-3.5 w-3.5" />
            Scam Detection & Early Wave Warning
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Catch Scam Messages &{" "}
            <span className="bg-gradient-to-r from-red-400 to-orange-400 bg-clip-text text-transparent">
              Spreading Waves
            </span>{" "}
            Before Anyone Loses Money
          </h1>
          <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
            Paste an SMS, WhatsApp message, email, or upload a screenshot. Get a clear
            risk score, highlighted red flags, official helpline options, and simple next steps.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:min-w-[330px]">
          <div className="cyber-card rounded-xl p-3 text-center">
            <div className="text-2xl font-bold text-white">
              {stats ? stats.active_waves : "—"}
            </div>
            <div className="text-[11px] text-slate-400">Suspected Waves</div>
          </div>
          <div className="cyber-card rounded-xl p-3 text-center">
            <div className="text-2xl font-bold text-red-400">
              {stats ? stats.high_risk_reports : "—"}
            </div>
            <div className="text-[11px] text-slate-400">Risk Reports</div>
          </div>
          <div className="cyber-card rounded-xl p-3 text-center">
            <div className="text-2xl font-bold text-emerald-400">
              {stats?.model_metrics?.accuracy ? `${stats.model_metrics.accuracy}%` : "—"}
            </div>
            <div className="text-[11px] text-slate-400">Accuracy</div>
          </div>
        </div>
      </section>

      {/* Main Scanner Grid */}
      <section className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleAnalyze}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleScreenshotUpload(e.dataTransfer.files?.[0] || null);
          }}
          className={`cyber-card space-y-4 rounded-2xl p-5 lg:col-span-6 ${
            dragging ? "border-cyan-400 ring-2 ring-cyan-500/30" : ""
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-white">
              Scan Message or Screenshot
            </h2>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/25">
              {ocrLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5" />
              )}
              {ocrLoading ? "Reading..." : "Upload Screenshot"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleScreenshotUpload(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SAMPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setMessage(s.message);
                  setUrl("");
                  setOcrNotice("");
                  setError("");
                }}
                className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-xs text-slate-300 transition hover:border-cyan-500/50 hover:text-white"
              >
                {s.label}
              </button>
            ))}
          </div>

          {ocrNotice && (
            <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
              {ocrNotice}
            </div>
          )}

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            placeholder="Paste SMS / WhatsApp / email text here — or drag & drop a screenshot onto this box."
            className="w-full rounded-xl border border-slate-700/80 bg-[#070d1c] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Optional link"
              className="rounded-xl border border-slate-700/80 bg-[#070d1c] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="rounded-xl border border-slate-700/80 bg-[#070d1c] px-3 py-2.5 text-sm text-white focus:border-cyan-500/60 focus:outline-none"
            >
              <option>SMS</option>
              <option>WhatsApp</option>
              <option>Call / WhatsApp</option>
              <option>Telegram / SMS</option>
              <option>Email</option>
            </select>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="City / State"
              className="rounded-xl border border-slate-700/80 bg-[#070d1c] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={consentShare}
              onChange={(e) => setConsentShare(e.target.checked)}
              className="mt-0.5 accent-cyan-500"
            />
            <span>
              Help warn others: anonymously share a <strong>redacted</strong> version (personal phone numbers, OTPs, PAN, Aadhaar, and emails masked) to detect emerging scam waves.
            </span>
          </label>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-red-900/30 transition hover:from-red-500 hover:to-orange-500 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Message...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" />
                Scan Message Now
              </>
            )}
          </button>
        </form>

        {/* Verdict Panel */}
        <div
          className={`cyber-card flex flex-col justify-between rounded-2xl p-5 lg:col-span-6 ${
            result?.risk_level === "high" ? "cyber-glow-red border-red-500/40" : ""
          }`}
        >
          {!result ? (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-700 bg-slate-900/80 text-slate-400">
                <Radar className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-semibold text-white">Ready to Check</h3>
              <p className="mt-1.5 max-w-sm text-sm text-slate-400">
                Pick a sample button or drop a screenshot to inspect risk score,
                highlighted phrases, confidence level, and recommended next steps.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top Verdict + Separate Confidence */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="space-y-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                      result.risk_level === "high"
                        ? "bg-red-500/20 text-red-300"
                        : result.risk_level === "suspicious"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {result.risk_level === "safe" ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    {result.category_label}
                  </span>
                  <h3 className="text-2xl font-bold text-white">{result.verdict}</h3>
                  <p className="text-xs text-slate-400">
                    Confidence:{" "}
                    <span className="font-semibold text-slate-200">
                      {result.confidence_level}
                    </span>{" "}
                    — {result.confidence_note}
                  </p>
                </div>
                <RiskGauge score={result.risk_score} label={result.verdict} />
              </div>

              {/* Suspicious Phrase Highlights */}
              {result.highlights?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Highlighted Red Flags
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {result.highlights.map((h, i) => (
                      <span
                        key={i}
                        title={h.reason}
                        className={`rounded-md border px-2 py-1 text-xs font-semibold ${
                          h.severity === "high"
                            ? "border-red-500/45 bg-red-500/15 text-red-300"
                            : "border-amber-500/45 bg-amber-500/15 text-amber-200"
                        }`}
                      >
                        {h.phrase}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Language Switcher for Explanations */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {(["en", "hi", "hinglish"] as const).map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setExpLang(l)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                          expLang === l
                            ? "bg-cyan-500/20 text-cyan-300"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {l === "en" ? "English" : l === "hi" ? "Hindi" : "Hinglish"}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
                  >
                    <Volume2 className="h-3 w-3" /> Read Aloud
                  </button>
                </div>

                {expLang === "en" ? (
                  <ul className="space-y-1 text-xs text-slate-200">
                    {result.reasons.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs leading-relaxed text-slate-200">
                    {expLang === "hi" ? result.hindi_warning : result.hinglish_warning}
                  </p>
                )}
              </div>

              {/* Next Steps (Smart Action Assistant) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  Recommended Next Steps
                </div>
                <ul className="space-y-1 text-xs text-slate-200">
                  {result.next_steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Official Channel Verification */}
              {result.official_channels?.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
                  <span className="font-semibold">Verify officially:</span>
                  {result.official_channels.map((ch) => (
                    <a
                      key={ch.name}
                      href={ch.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-[#070d1c] px-2 py-0.5 font-semibold text-cyan-300 hover:underline"
                    >
                      {ch.name} ({ch.helpline})
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              )}

              {/* Wave Match Banner */}
              {result.wave_match?.report_count > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <span>
                    <strong>Suspected Scam Wave:</strong> Matches{" "}
                    <strong>{result.wave_match.report_count}</strong> related reports (
                    {result.wave_match.title}).
                  </span>
                  <Link
                    href="/waves"
                    className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:underline"
                  >
                    View Wave <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyWarning}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? "Copied!" : "Copy Warning"}
                </button>
                <button
                  type="button"
                  onClick={handleSaveVault}
                  disabled={savedVault}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:text-emerald-300"
                >
                  <Archive className="h-3.5 w-3.5" />
                  {savedVault ? "Saved to History" : "Save Evidence"}
                </button>
                {result.url_intel && (
                  <Link
                    href={`/dashboard?url=${encodeURIComponent(result.url_intel.url)}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Inspect Link
                  </Link>
                )}
                <Link
                  href="/report"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/25"
                >
                  <FileWarning className="h-3.5 w-3.5" />
                  Emergency / 1930
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                <span>Was this helpful?</span>
                {feedbackSent ? (
                  <span className="text-emerald-400">Thank you for your feedback.</span>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleFeedback("confirmed_scam")}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 hover:border-red-500/50 hover:text-red-300"
                    >
                      <ThumbsUp className="h-3 w-3" /> Confirm Scam
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFeedback("actually_safe")}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      <ThumbsDown className="h-3 w-3" /> Looks Safe
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

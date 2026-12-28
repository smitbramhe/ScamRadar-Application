"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Copy,
  ExternalLink,
  FileWarning,
  Globe2,
  Loader2,
  PhoneCall,
  Printer,
  Share2,
  Sparkles,
} from "lucide-react";
import { generateReportApi, loadLastCase } from "@/lib/api";

const CARD_LANGUAGES = [
  "English",
  "Hindi",
  "Hinglish",
  "Marathi",
  "Gujarati",
  "Tamil",
  "Telugu",
  "Bengali",
  "Punjabi",
  "Kannada",
];

function ReportInner() {
  const params = useSearchParams();

  const [category, setCategory] = useState(params.get("cat") || "");
  const [riskScore, setRiskScore] = useState(params.get("score") || "");
  const [scamUrl, setScamUrl] = useState(params.get("url") || "");
  const [rawProblem, setRawProblem] = useState(params.get("msg") || "");
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [amountLost, setAmountLost] = useState("0");

  const [editableScamText, setEditableScamText] = useState("");
  const [userEdited, setUserEdited] = useState(false);

  const [cardLang, setCardLang] = useState("Hindi");
  const [cyberSummary, setCyberSummary] = useState("");
  const [familyCard, setFamilyCard] = useState("");
  const [generating, setGenerating] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  async function runGenerate(overrides?: {
    message?: string;
    url?: string;
    language?: string;
    editedText?: string;
    keepEdited?: boolean;
  }) {
    setGenerating(true);
    try {
      const res = await generateReportApi({
        message: overrides?.message ?? rawProblem,
        url: overrides?.url ?? scamUrl,
        category,
        risk_score: riskScore,
        incident_date: incidentDate,
        amount_lost: amountLost,
        language: overrides?.language ?? cardLang,
        edited_scam_text:
          overrides?.editedText !== undefined
            ? overrides.editedText
            : userEdited
            ? editableScamText
            : "",
      });
      setCategory(res.verified_category);
      setRiskScore(res.verified_risk_score);
      if (res.verified_url) setScamUrl(res.verified_url);
      if (!overrides?.keepEdited) setEditableScamText(res.easy_scam_text);
      setCyberSummary(res.cybercrime_summary);
      setFamilyCard(res.family_warning_card);
    } finally {
      setGenerating(false);
    }
  }

  useEffect(() => {
    const saved = loadLastCase();
    const urlMsg = params.get("msg") || saved?.message || "";
    const urlLink = params.get("url") || saved?.url || "";
    setRawProblem(urlMsg);
    setScamUrl(urlLink);
    if (urlMsg || urlLink) {
      runGenerate({ message: urlMsg, url: urlLink, language: "Hindi", editedText: "" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function copyText(text: string, which: "report" | "card") {
    await navigator.clipboard.writeText(text);
    if (which === "report") {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } else {
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    }
  }

  return (
    <div className="space-y-6">
      {/* Emergency Action Banner */}
      <div className="no-print cyber-card border-red-500/45 bg-gradient-to-r from-red-950/60 via-[#150c12] to-[#0b1224] rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-400">
              <FileWarning className="h-4 w-4" />
              Emergency Help — India
            </div>
            <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
              Already Paid or Shared OTP? Act Now.
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Reporting quickly helps banks freeze suspicious transfers.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="tel:1930"
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-500"
            >
              <PhoneCall className="h-4 w-4" /> Call 1930
            </a>
            <a
              href="https://cybercrime.gov.in/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-3 text-sm font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              cybercrime.gov.in <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="https://sancharsaathi.gov.in/sfc/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              Chakshu (SMS/Calls) <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div className="mt-4 grid gap-2 text-xs text-slate-200 sm:grid-cols-3">
          <div className="rounded-lg border border-red-500/25 bg-black/25 p-2.5">
            <strong>1. Freeze immediately:</strong> Call 1930 and contact your bank/UPI app through official support.
          </div>
          <div className="rounded-lg border border-red-500/25 bg-black/25 p-2.5">
            <strong>2. Keep proof ready:</strong> Save screenshots, timestamps, sender number, link, and transaction UTR ID.
          </div>
          <div className="rounded-lg border border-red-500/25 bg-black/25 p-2.5">
            <strong>3. Official filing:</strong> Exporting a summary below does <strong>not</strong> submit a complaint — submit it on cybercrime.gov.in.
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="no-print cyber-card space-y-4 rounded-2xl p-5 lg:col-span-5">
          <h2 className="text-base font-semibold text-white">Incident Details</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Category</label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Filled after check"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Date</label>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Risk Score (0–100)</label>
              <input
                value={riskScore}
                onChange={(e) => setRiskScore(e.target.value)}
                placeholder="—"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Amount Lost (Rs.)</label>
              <input
                value={amountLost}
                onChange={(e) => setAmountLost(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Website / Suspicious Link</label>
            <input
              value={scamUrl}
              onChange={(e) => {
                setScamUrl(e.target.value);
                setCategory("");
                setRiskScore("");
                setUserEdited(false);
                setEditableScamText("");
              }}
              placeholder="Paste link to check & report"
              className="w-full rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Original Message / Your Problem
            </label>
            <textarea
              rows={3}
              value={rawProblem}
              onChange={(e) => {
                setRawProblem(e.target.value);
                setUserEdited(false);
              }}
              placeholder="Paste what happened or what the sender wrote..."
              className="w-full rounded-lg border border-slate-700 bg-[#070d1c] px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-cyan-300">
                Scam Description (Editable)
              </label>
              {userEdited && <span className="text-[10px] text-amber-300">Edited</span>}
            </div>
            <textarea
              rows={4}
              value={editableScamText}
              onChange={(e) => {
                setEditableScamText(e.target.value);
                setUserEdited(true);
              }}
              placeholder="A simple description appears here. You can edit it anytime."
              className="w-full rounded-lg border border-cyan-500/40 bg-[#070d1c] px-3 py-2 text-xs leading-relaxed text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={() =>
              runGenerate({
                editedText: userEdited ? editableScamText : "",
                keepEdited: userEdited,
              })
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-cyan-500 hover:to-blue-500 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking & Preparing Report...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate / Update Report
              </>
            )}
          </button>
        </div>

        <div className="space-y-5 lg:col-span-7">
          <div className="cyber-card rounded-2xl p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Cybercrime Portal Summary
                </h2>
                <p className="text-[11px] text-slate-400">
                  Copy and paste into cybercrime.gov.in (this does not auto-submit)
                </p>
              </div>
              <div className="no-print flex gap-2">
                <button
                  type="button"
                  disabled={!cyberSummary}
                  onClick={() => copyText(cyberSummary, "report")}
                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 disabled:opacity-50"
                >
                  {copiedReport ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedReport ? "Copied" : "Copy Summary"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </button>
              </div>
            </div>
            <pre className="min-h-[160px] whitespace-pre-wrap rounded-xl border border-slate-800 bg-[#070d1c] p-4 font-mono text-xs leading-relaxed text-slate-200">
              {generating && !cyberSummary
                ? "Verifying details and preparing summary..."
                : cyberSummary || "Enter a message or link and click Generate Report."}
            </pre>
          </div>

          <div className="cyber-card rounded-2xl border-emerald-500/30 p-5">
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-200">
                <Globe2 className="h-4 w-4 text-emerald-400" />
                <span>Language:</span>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={cardLang}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setCardLang(nextLang);
                    runGenerate({
                      language: nextLang,
                      editedText: userEdited ? editableScamText : "",
                      keepEdited: userEdited,
                    });
                  }}
                  aria-label="Choose language for Family Warning Card"
                  className="rounded-lg border border-emerald-500/40 bg-[#070d1c] px-2.5 py-1 text-xs font-semibold text-emerald-200 focus:outline-none"
                >
                  {CARD_LANGUAGES.map((l) => (
                    <option key={l} value={l} className="bg-slate-900">
                      {l}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={generating || !familyCard}
                  onClick={() => copyText(familyCard, "card")}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 disabled:opacity-50"
                >
                  {copiedCard ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCard ? "Copied!" : "Copy for WhatsApp"}
                </button>
              </div>
            </div>

            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <Share2 className="h-4 w-4" />
              Family Warning Card ({cardLang})
            </div>

            <pre className="min-h-[150px] whitespace-pre-wrap rounded-xl border border-emerald-500/20 bg-emerald-950/20 p-4 text-xs leading-relaxed text-slate-100">
              {generating
                ? `Preparing card in ${cardLang}...`
                : familyCard || "Choose a language above and click Generate Report."}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-400">Loading...</div>}>
      <ReportInner />
    </Suspense>
  );
}

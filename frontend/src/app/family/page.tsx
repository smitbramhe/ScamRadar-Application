"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  Check,
  Copy,
  Globe2,
  Loader2,
  Share2,
  Shield,
  Users,
} from "lucide-react";
import {
  AlertPrefs,
  TriggeredAlert,
  fetchAlertsApi,
  generateReportApi,
  loadLastCase,
  saveAlertPrefsApi,
} from "@/lib/api";

const ALERT_CATS = [
  { key: "fake_kyc", label: "Fake Bank / KYC" },
  { key: "electricity_bill", label: "Electricity Bill" },
  { key: "upi_scam", label: "UPI / QR Fraud" },
  { key: "digital_arrest", label: "Digital Arrest" },
  { key: "job_scam", label: "Job / Investment" },
  { key: "courier_scam", label: "Courier / Parcel" },
];

const CARD_LANGUAGES = [
  "Hindi",
  "English",
  "Hinglish",
  "Marathi",
  "Gujarati",
  "Tamil",
  "Telugu",
  "Bengali",
  "Punjabi",
  "Kannada",
];

export default function FamilyShieldPage() {
  const [prefs, setPrefs] = useState<AlertPrefs>({
    enabled: true,
    categories: ALERT_CATS.map((c) => c.key),
    region: "All India",
  });
  const [alerts, setAlerts] = useState<TriggeredAlert[]>([]);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState("");

  // Warning card generator
  const [cardLang, setCardLang] = useState("Hindi");
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("");
  const [cardText, setCardText] = useState("");
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchAlertsApi()
      .then((res) => {
        setPrefs(res.prefs);
        setAlerts(res.alerts);
      })
      .catch(() => {});

    const saved = loadLastCase();
    if (saved) {
      setMessage(saved.message || "");
      setUrl(saved.url || "");
    }
  }, []);

  function toggleCategory(key: string) {
    setPrefs((prev) => ({
      ...prev,
      categories: prev.categories.includes(key)
        ? prev.categories.filter((c) => c !== key)
        : [...prev.categories, key],
    }));
  }

  async function savePrefs() {
    setSavingPrefs(true);
    setPrefsSavedMsg("");
    try {
      await saveAlertPrefsApi(prefs);
      const fresh = await fetchAlertsApi();
      setAlerts(fresh.alerts);
      setPrefsSavedMsg("Alert preferences saved.");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function createCard(lang = cardLang) {
    if (!message.trim() && !url.trim()) return;
    setGenerating(true);
    try {
      const res = await generateReportApi({
        message,
        url,
        category: "",
        risk_score: "",
        language: lang,
      });
      setCardText(res.family_warning_card);
    } finally {
      setGenerating(false);
    }
  }

  async function shareWhatsApp() {
    if (!cardText) return;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(cardText)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Users className="h-4 w-4" />
          Family Shield
        </div>
        <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">
          Protect Parents, Family & Trusted Groups
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Create redacted WhatsApp warning cards only when you choose to share — private
          messages and personal details are never sent automatically.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Warning Card Builder */}
        <div className="cyber-card space-y-4 rounded-2xl p-5 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Share2 className="h-4 w-4 text-emerald-400" />
              Family Warning Card
            </h2>
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-2 py-1">
              <Globe2 className="h-3.5 w-3.5 text-emerald-400" />
              <select
                value={cardLang}
                onChange={(e) => {
                  const l = e.target.value;
                  setCardLang(l);
                  if (message || url) createCard(l);
                }}
                className="bg-transparent text-xs font-semibold text-emerald-200 focus:outline-none"
              >
                {CARD_LANGUAGES.map((l) => (
                  <option key={l} value={l} className="bg-slate-900">
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Paste a suspicious message to turn into a family alert..."
            className="w-full rounded-xl border border-slate-700 bg-[#070d1c] p-3 text-xs text-white placeholder:text-slate-500"
          />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Suspicious link (optional)"
            className="w-full rounded-xl border border-slate-700 bg-[#070d1c] px-3 py-2 text-xs text-white placeholder:text-slate-500"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={generating || (!message.trim() && !url.trim())}
              onClick={() => createCard()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Shield className="h-3.5 w-3.5" />}
              Create Warning Card
            </button>
            {cardText && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(cardText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied!" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={shareWhatsApp}
                  className="inline-flex items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-300"
                >
                  <Share2 className="h-3.5 w-3.5" /> Open WhatsApp
                </button>
              </>
            )}
          </div>

          {cardText && (
            <pre className="whitespace-pre-wrap rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-4 text-xs leading-relaxed text-slate-100">
              {cardText}
            </pre>
          )}
        </div>

        {/* Personalized Scam Alerts */}
        <div className="cyber-card space-y-4 rounded-2xl p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-white">
              <Bell className="h-4 w-4 text-amber-400" />
              Personalized Scam Alerts
            </h2>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={prefs.enabled}
                onChange={(e) => setPrefs({ ...prefs, enabled: e.target.checked })}
                className="accent-cyan-500"
              />
              {prefs.enabled ? "Enabled" : "Disabled"}
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {ALERT_CATS.map((c) => {
              const active = prefs.categories.includes(c.key);
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => toggleCategory(c.key)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "border-cyan-500/50 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  {active ? "✓ " : ""}
                  {c.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={savePrefs}
              disabled={savingPrefs}
              className="rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
            >
              {savingPrefs ? "Saving..." : "Save Alert Preferences"}
            </button>
            {prefsSavedMsg && (
              <span className="text-xs text-emerald-400">{prefsSavedMsg}</span>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-800 pt-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active Alerts ({alerts.length})
            </div>
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No active campaign alerts for your current preferences.
              </p>
            ) : (
              alerts.map((a) => (
                <div
                  key={a.wave_id}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-amber-200">
                    <span>{a.title}</span>
                    <span>{a.trend}</span>
                  </div>
                  <p className="mt-1 text-slate-200">{a.why}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Regions: {a.regions.join(", ")}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

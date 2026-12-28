export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface CheckStatus {
  name: string;
  status: string;
  detail?: string;
}

export interface UrlIntelResult {
  url: string;
  domain: string;
  ip_address: string;
  risk_score: number;
  risk_level: "High Risk" | "Suspicious" | "Low Risk";
  data_source: string;
  note: string;
  check_statuses?: CheckStatus[];
  redirects?: { status: string; hops: string[]; final_url: string };
  threat_intel?: { service: string; status: string; detail: string };
  risk_summary: {
    vpn_proxy: boolean;
    tor_node: boolean;
    hosting_datacenter: boolean;
    known_attacker: boolean;
    spam_source: boolean;
    abuse_confidence: "High" | "Medium" | "Low";
  };
  geo_location: {
    country: string;
    region: string;
    city: string;
    latitude: number;
    longitude: number;
  };
  risk_indicators: { label: string; level: string }[];
  details: {
    ip_address: string;
    asn: string;
    isp: string;
    connection_type: string;
    usage_type: string;
    domain: string;
    time_zone: string;
    local_time: string;
    domain_age: string;
    last_seen: string;
    registered_on?: string;
    registrar?: string;
    abuse_email?: string;
  };
  signals: string[];
  recommendation: string;
}

export interface OfficialChannel {
  name: string;
  type: string;
  website: string;
  helpline: string;
  keywords: string[];
}

export interface PhraseHighlight {
  phrase: string;
  reason: string;
  severity: "high" | "medium";
}

export interface AnalyzeResult {
  verdict: string;
  risk_level: "high" | "suspicious" | "safe";
  risk_score: number;
  confidence_level: "High" | "Medium" | "Low";
  confidence_note: string;
  ml_confidence: number;
  category: string;
  category_label: string;
  reasons: string[];
  highlights: PhraseHighlight[];
  next_steps: string[];
  official_channels: OfficialChannel[];
  simple_advice: string;
  urls: string[];
  phone_numbers: string[];
  upi_ids: string[];
  redacted_preview: string;
  primary_domain: string;
  url_intel: UrlIntelResult | null;
  family_warning_text: string;
  hindi_warning: string;
  hinglish_warning: string;
  saved_report_id: number | null;
  shared_with_waves?: boolean;
  wave_match: { wave_id: string | null; title: string; report_count: number; regions: string[]; trend?: string };
}

export interface ScamReport {
  id: number;
  message: string;
  url: string;
  domain: string;
  phone_numbers: string[];
  upi_ids?: string[];
  channel: string;
  region: string;
  category: string;
  risk_level: string;
  risk_score: number;
  reasons: string[];
  source: string;
  is_synthetic?: boolean;
  created_at: string;
}

export interface ScamWave {
  wave_id: string;
  title: string;
  category: string;
  report_count: number;
  avg_risk_score: number;
  status: string;
  confidence: string;
  trend: string;
  recent_24h: number;
  synthetic_count: number;
  real_count: number;
  evidence_tags: string[];
  domains: string[];
  phone_numbers: string[];
  upi_ids: string[];
  regions: string[];
  channels: string[];
  first_seen: string;
  latest_seen: string;
  reports: ScamReport[];
}

export interface WaveAnalytics {
  timeline: { date: string; count: number }[];
  regions: { state: string; lat: number; lon: number; count: number }[];
  categories: { name: string; count: number }[];
}

export interface StatsResponse {
  total_reports: number;
  high_risk_reports: number;
  suspicious_reports: number;
  safe_reports: number;
  synthetic_reports: number;
  real_reports: number;
  active_waves: number;
  total_waves: number;
  tracked_domains: number;
  model_metrics: {
    accuracy?: number;
    test_samples?: number;
    total_samples?: number;
    scam_precision?: number;
    scam_recall?: number;
    scam_f1?: number;
    false_positive_rate?: number;
  };
}

export interface UpiCheckResult {
  input_type: string;
  upi_id: string;
  handle: string;
  payee_name: string;
  amount: string;
  note: string;
  is_payment_request: boolean;
  verified_status: string;
  risk_score: number;
  risk_level: "High Risk" | "Suspicious" | "Low Risk";
  pin_warning: string;
  warnings: string[];
}

export interface VaultItem {
  id: number;
  title: string;
  category: string;
  risk_level: string;
  risk_score: number;
  redacted_text: string;
  url: string;
  tx_ref: string;
  notes: string;
  created_at: string;
}

export interface AlertPrefs {
  enabled: boolean;
  categories: string[];
  region: string;
}

export interface TriggeredAlert {
  wave_id: string;
  title: string;
  category: string;
  report_count: number;
  trend: string;
  regions: string[];
  why: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  reply: string;
  source: "gemini" | "builtin_assistant";
  model: string;
}

export interface SavedCaseContext {
  source_feature: string;
  message: string;
  url: string;
  category: string;
  risk_score: string;
  server_info?: string;
  reasons?: string;
}

export interface GeneratedReportResult {
  easy_scam_text: string;
  cybercrime_summary: string;
  family_warning_card: string;
  verified_category: string;
  verified_risk_score: string;
  verified_url: string;
  verified_server_info: string;
  source: "gemini" | "template_fallback";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(err.detail || "Request failed");
  }
  return res.json();
}

export const analyzeMessageApi = (payload: {
  message: string;
  url?: string;
  channel?: string;
  region?: string;
  save_to_waves?: boolean;
}) => request<AnalyzeResult>("/api/analyze", { method: "POST", body: JSON.stringify(payload) });

export const analyzeUrlApi = (url: string) =>
  request<UrlIntelResult>("/api/url-intel", { method: "POST", body: JSON.stringify({ url }) });

export const checkUpiApi = (payload: { payload: string; note?: string }) =>
  request<UpiCheckResult>("/api/upi-check", { method: "POST", body: JSON.stringify(payload) });

export const fetchDirectoryApi = (q = "") =>
  request<{ channels: OfficialChannel[] }>(`/api/official-directory?q=${encodeURIComponent(q)}`, { cache: "no-store" });

export const fetchWavesApi = (category = "all", days = 0) =>
  request<{
    waves: ScamWave[];
    analytics: WaveAnalytics;
    total_reports: number;
    synthetic_reports: number;
    real_reports: number;
  }>(`/api/waves?category=${encodeURIComponent(category)}&days=${days}`, { cache: "no-store" });

export const fetchStatsApi = () =>
  request<StatsResponse>("/api/stats", { cache: "no-store" });

export const submitFeedbackApi = (reportId: number, userVerdict: "confirmed_scam" | "actually_safe", note = "") =>
  request("/api/feedback", { method: "POST", body: JSON.stringify({ report_id: reportId, user_verdict: userVerdict, note }) });

export const fetchVaultApi = () =>
  request<{ items: VaultItem[] }>("/api/vault", { cache: "no-store" });

export const saveVaultApi = (item: {
  title: string;
  category: string;
  risk_level: string;
  risk_score: number;
  text: string;
  url?: string;
  tx_ref?: string;
  notes?: string;
}) => request<VaultItem>("/api/vault", { method: "POST", body: JSON.stringify(item) });

export const deleteVaultApi = (id: number) =>
  request<{ deleted: boolean }>(`/api/vault/${id}`, { method: "DELETE" });

export const fetchAlertsApi = () =>
  request<{ prefs: AlertPrefs; alerts: TriggeredAlert[] }>("/api/alerts", { cache: "no-store" });

export const saveAlertPrefsApi = (prefs: AlertPrefs) =>
  request<{ prefs: AlertPrefs }>("/api/alerts", { method: "POST", body: JSON.stringify(prefs) });

export const chatWithAiApi = (payload: { message: string; history: ChatTurn[]; language: string }) =>
  request<ChatResponse>("/api/chat", { method: "POST", body: JSON.stringify(payload) });

export const generateReportApi = (payload: {
  message: string;
  url: string;
  category: string;
  risk_score: string;
  server_info?: string;
  reasons?: string;
  incident_date?: string;
  amount_lost?: string;
  language: string;
  edited_scam_text?: string;
}) => request<GeneratedReportResult>("/api/generate-report", { method: "POST", body: JSON.stringify(payload) });

const LAST_CASE_KEY = "scamradar_last_case";

export function saveLastCase(ctx: SavedCaseContext) {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(LAST_CASE_KEY, JSON.stringify(ctx));
    } catch {}
  }
}

export function loadLastCase(): SavedCaseContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_CASE_KEY);
    return raw ? (JSON.parse(raw) as SavedCaseContext) : null;
  } catch {
    return null;
  }
}

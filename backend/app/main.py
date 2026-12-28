from typing import Dict, List, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .chatbot import chat_with_assistant
from .classifier import analyze_message, load_metrics
from .database import (
    add_vault_item,
    delete_vault_item,
    get_alert_prefs,
    init_db,
    list_reports,
    list_vault_items,
    save_feedback,
    save_report,
    update_alert_prefs,
)
from .report_gen import generate_report_bundle
from .security import RateLimiter, sanitize_text
from .upi_directory import inspect_upi_or_qr, search_official_directory
from .url_intel import analyze_url
from .wave_engine import build_wave_analytics, detect_scam_waves, find_matching_wave_count

app = FastAPI(title="ScamRadar API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

limiter = RateLimiter(max_requests=60, window_seconds=60)


@app.on_event("startup")
def startup_event():
    init_db()


def _check_rate(req: Request) -> None:
    ip = req.client.host if req.client else "local"
    if not limiter.allow(ip):
        raise HTTPException(status_code=429, detail="Too many requests. Please wait a moment and try again.")


class AnalyzeRequest(BaseModel):
    message: str = Field(default="", max_length=3000)
    url: str = Field(default="", max_length=600)
    channel: str = "SMS"
    region: str = "India"
    save_to_waves: bool = False  # Consent-based by default


class UrlAnalyzeRequest(BaseModel):
    url: str = Field(max_length=600)


class UpiCheckRequest(BaseModel):
    payload: str = Field(max_length=1200)
    note: str = Field(default="", max_length=500)


class FeedbackRequest(BaseModel):
    report_id: int
    user_verdict: str
    note: Optional[str] = ""


class VaultCreateRequest(BaseModel):
    title: str = Field(default="Saved Scan", max_length=160)
    category: str = "general"
    risk_level: str = "suspicious"
    risk_score: int = 0
    text: str = Field(default="", max_length=3000)
    url: str = Field(default="", max_length=600)
    tx_ref: str = Field(default="", max_length=120)
    notes: str = Field(default="", max_length=800)


class AlertPrefsRequest(BaseModel):
    enabled: bool = True
    categories: List[str] = []
    region: str = "All India"


class ChatRequest(BaseModel):
    message: str = Field(max_length=1500)
    history: List[Dict[str, str]] = []
    language: str = "English"


class ReportGenRequest(BaseModel):
    message: str = Field(default="", max_length=3000)
    url: str = Field(default="", max_length=600)
    category: str = ""
    risk_score: str = ""
    server_info: str = ""
    reasons: str = ""
    incident_date: str = ""
    amount_lost: str = "0"
    language: str = "English"
    edited_scam_text: str = Field(default="", max_length=1500)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "ScamRadar API"}


@app.get("/api/stats")
def get_stats():
    reports = list_reports(limit=500)
    waves = detect_scam_waves(reports)
    return {
        "total_reports": len(reports),
        "high_risk_reports": sum(1 for r in reports if r["risk_level"] == "high"),
        "suspicious_reports": sum(1 for r in reports if r["risk_level"] == "suspicious"),
        "safe_reports": sum(1 for r in reports if r["risk_level"] == "safe"),
        "synthetic_reports": sum(1 for r in reports if r.get("is_synthetic")),
        "real_reports": sum(1 for r in reports if not r.get("is_synthetic")),
        "active_waves": sum(1 for w in waves if w["status"] == "Suspected Wave"),
        "total_waves": len(waves),
        "tracked_domains": len({r["domain"] for r in reports if r["domain"]}),
        "model_metrics": load_metrics(),
    }


@app.post("/api/analyze")
def analyze_endpoint(req: AnalyzeRequest, http_req: Request):
    _check_rate(http_req)
    msg = sanitize_text(req.message)
    url = sanitize_text(req.url, 500)
    if not msg and not url:
        raise HTTPException(status_code=400, detail="Please enter a message or link to check.")

    result = analyze_message(msg, url)
    saved_report = None
    if req.save_to_waves and result["risk_level"] in ("high", "suspicious"):
        saved_report = save_report(
            message=msg or url,
            url=url or (result["urls"][0] if result["urls"] else ""),
            domain=result["primary_domain"],
            phone_numbers=result["phone_numbers"],
            upi_ids=result["upi_ids"],
            channel=req.channel,
            region=req.region,
            category=result["category"],
            risk_level=result["risk_level"],
            risk_score=result["risk_score"],
            reasons=result["reasons"],
            source="community_report",
            is_synthetic=False,
        )

    reports = list_reports(limit=500)
    result["saved_report_id"] = saved_report["id"] if saved_report else None
    result["shared_with_waves"] = bool(saved_report)
    result["wave_match"] = find_matching_wave_count(msg, result["category"], result["primary_domain"], reports)
    return result


@app.post("/api/url-intel")
def url_intel_endpoint(req: UrlAnalyzeRequest, http_req: Request):
    _check_rate(http_req)
    if not req.url.strip():
        raise HTTPException(status_code=400, detail="Please enter a URL or domain.")
    data = analyze_url(req.url)
    if "error" in data:
        raise HTTPException(status_code=400, detail=data["error"])
    return data


@app.post("/api/upi-check")
def upi_check_endpoint(req: UpiCheckRequest, http_req: Request):
    _check_rate(http_req)
    if not req.payload.strip():
        raise HTTPException(status_code=400, detail="Please paste a UPI ID or scan a QR code.")
    return inspect_upi_or_qr(req.payload, req.note)


@app.get("/api/official-directory")
def official_directory_endpoint(q: str = ""):
    return {"channels": search_official_directory(q)}


@app.get("/api/waves")
def get_waves(category: str = "all", days: int = 0):
    reports = list_reports(limit=500)
    waves = detect_scam_waves(reports, category_filter=category, days_filter=days or None)
    analytics = build_wave_analytics(waves)
    return {
        "waves": waves,
        "analytics": analytics,
        "total_reports": len(reports),
        "synthetic_reports": sum(1 for r in reports if r.get("is_synthetic")),
        "real_reports": sum(1 for r in reports if not r.get("is_synthetic")),
    }


@app.get("/api/reports")
def get_reports(limit: int = 50):
    return {"reports": list_reports(limit=min(limit, 200))}


@app.post("/api/feedback")
def submit_feedback(req: FeedbackRequest, http_req: Request):
    _check_rate(http_req)
    if req.user_verdict not in ("confirmed_scam", "actually_safe"):
        raise HTTPException(status_code=400, detail="Invalid feedback verdict.")
    return save_feedback(req.report_id, req.user_verdict, req.note or "")


@app.get("/api/vault")
def vault_list():
    return {"items": list_vault_items()}


@app.post("/api/vault")
def vault_create(req: VaultCreateRequest, http_req: Request):
    _check_rate(http_req)
    return add_vault_item(req.model_dump())


@app.delete("/api/vault/{item_id}")
def vault_delete(item_id: int):
    if not delete_vault_item(item_id):
        raise HTTPException(status_code=404, detail="Evidence item not found.")
    return {"deleted": True, "id": item_id}


@app.get("/api/alerts")
def alerts_get():
    prefs = get_alert_prefs()
    triggered = []
    if prefs["enabled"]:
        reports = list_reports(limit=500)
        for w in detect_scam_waves(reports):
            if w["report_count"] >= 2 and (not prefs["categories"] or w["category"] in prefs["categories"]):
                triggered.append(
                    {
                        "wave_id": w["wave_id"],
                        "title": w["title"],
                        "category": w["category"],
                        "report_count": w["report_count"],
                        "trend": w["trend"],
                        "regions": w["regions"],
                        "why": f"{w['report_count']} related reports grouped ({', '.join(w['evidence_tags'])}).",
                    }
                )
    return {"prefs": prefs, "alerts": triggered}


@app.post("/api/alerts")
def alerts_update(req: AlertPrefsRequest):
    return {"prefs": update_alert_prefs(req.enabled, req.categories, req.region)}


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest, http_req: Request):
    _check_rate(http_req)
    if not req.message.strip():
        raise HTTPException(status_code=400, detail="Please enter or speak a question.")
    reply, source, model = await chat_with_assistant(req.message, req.history, req.language)
    return {"reply": reply, "source": source, "model": model}


@app.post("/api/generate-report")
async def generate_report_endpoint(req: ReportGenRequest, http_req: Request):
    _check_rate(http_req)
    return await generate_report_bundle(req.model_dump())

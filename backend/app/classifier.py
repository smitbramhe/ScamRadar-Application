import json
import re
from pathlib import Path
from typing import Any, Dict, List

import joblib

from .security import redact_pii, sanitize_text
from .upi_directory import search_official_directory
from .url_intel import analyze_url, extract_domain_parts

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "models" / "scam_model.joblib"
METRICS_PATH = BASE_DIR / "models" / "metrics.json"

URL_RE = re.compile(
    r"(https?://[^\s<>'\"]+|www\.[^\s<>'\"]+|[a-zA-Z0-9-]+\.(?:xyz|top|click|online|site|icu|info|vip|live|loan|buzz|shop|club|win|com|in|co\.in|gov\.in|org)(?:/[^\s<>'\"]*)?)",
    re.I,
)
PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{9}")
UPI_RE = re.compile(r"\b[a-zA-Z0-9._-]{2,64}@(?:ybl|ibl|axl|okaxis|okhdfcbank|okicici|oksbi|paytm|apl|upi|fbl|kotak|sbi|hdfcbank|icici)\b", re.I)

CATEGORY_RULES = {
    "fake_kyc": ("kyc", "pan update", "yono", "netbanking", "fastag", "account will be blocked", "wallet will be blocked", "केवाईसी", "खाता बंद"),
    "electricity_bill": ("electricity", "power will be disconnected", "power supply", "power cut", "meter", "bescom", "msedcl", "bses", "tatapower", "uhbvn", "adani", "बिजली", "बिल"),
    "upi_scam": ("upi", "qr code", "collect request", "cashback", "scratch card", "pin to receive", "send rs", "transfer rs", "यूपीआई", "पिन"),
    "digital_arrest": ("digital arrest", "crime branch", "cbi", "trai", "fedex", "customs", "money laundering", "enforcement directorate", "police", "fir", "डिजिटल अरेस्ट", "पुलिस"),
    "job_scam": ("part-time job", "work from home", "liking youtube", "telegram", "crypto profit", "registration fee", "नौकरी", "निवेश"),
    "lottery_reward": ("lottery", "kbc", "lucky draw", "won iphone", "free recharge", "free data", "congratulations", "लॉटरी", "इनाम"),
    "courier_scam": ("parcel", "india post", "indiapost", "bluedart", "dtdc", "delivery address", "customs duty", "पार्सल"),
    "remote_access": ("anydesk", "teamviewer", "quicksupport", "rustdesk"),
    "otp_scam": ("send the 6 digit", "send it back", "share otp", "verification code", "ओटीपी"),
    "impersonation": ("phone is broken", "lost my phone", "friend's upi", "return tomorrow", "hi mom", "hi dad"),
}
URGENCY_WORDS = ("urgent", "immediately", "tonight", "within 2 hours", "24 hours", "blocked", "suspended", "disconnected", "power cut", "cut tonight", "arrest", "penalty", "final warning", "तुरंत", "आज रात")
RISK_CONTEXT_WORDS = ("rs", "inr", "otp", "pin", "upi", "kyc", "pan", "bank", "account", "bill", "power", "parcel", "refund", "job", "lottery", "police", "cbi", "code", "fee", "link", "pay", "transfer", "send", "पैसे", "बिल", "खाता")
SAFE_WORDS = ("do not share this otp", "never share otp", "avl bal:", "available balance", "debited from", "credited with rs", "official app", "thank you for paying")

SCAM_PHRASE_RULES = (
    (("enter your upi pin", "pin to receive", "scan this qr code", "approve the collect"), 36, "Real UPI payments never require you to enter your PIN or approve a request to receive money."),
    (("anydesk", "teamviewer", "quicksupport", "rustdesk"), 38, "Asks you to install a remote screen-sharing app so scammers can control your phone."),
    (("digital arrest", "crime branch", "cbi officer", "transfer bail", "डिजिटल अरेस्ट"), 38, "Police, CBI, and courts never conduct a 'digital arrest' or ask for bail money over video call."),
    (("registration fee", "delivery charge", "liking youtube", "telegram"), 32, "Asks for upfront fees or promotes suspicious Telegram daily-earning job/reward tasks."),
    (("send it back", "share otp", "send the 6 digit", "verification code"), 34, "Tries to trick you into sharing a private OTP or verification code."),
    (("phone is broken", "lost my phone", "friend's upi", "return tomorrow"), 36, "Common impersonation scam asking for urgent money to an unknown UPI/account."),
    (("power supply will be cut", "power will be disconnected", "electricity meter will be", "unpaid bill", "बिजली कट"), 30, "Threatens sudden electricity disconnection to force an urgent payment or phone call."),
)

CATEGORY_LABELS = {
    "fake_kyc": "Fake Bank / KYC Scam", "electricity_bill": "Fake Electricity Bill Scam",
    "upi_scam": "UPI / QR Code Scam", "digital_arrest": "Digital Arrest / Fake Police Threat",
    "job_scam": "Fake Job / Investment Scam", "lottery_reward": "Fake Lottery / Free Reward Scam",
    "courier_scam": "Fake Courier / Parcel Scam", "remote_access": "Remote Screen-Share App Scam",
    "otp_scam": "OTP Stealing Scam", "phishing_link": "Suspicious Phishing Link",
    "impersonation": "Friend / Family Impersonation Scam", "general": "Normal / Safe Message",
}

NEXT_STEPS_BY_CATEGORY = {
    "fake_kyc": [
        "Open your bank's official app independently (never via the message link).",
        "Never share OTP, PAN, or netbanking passwords over SMS or phone.",
        "If unsure, visit your nearest branch or call the official bank helpline.",
    ],
    "electricity_bill": [
        "Check your real bill inside your official electricity provider app/website.",
        "Do not call personal mobile numbers shared inside SMS alerts.",
        "Electricity boards do not ask you to download AnyDesk/QuickSupport.",
    ],
    "upi_scam": [
        "Do NOT enter your UPI PIN or scan a QR code to receive money.",
        "Decline any unexpected collect request inside PhonePe, GPay, or Paytm.",
        "If money already left your account, call 1930 immediately.",
    ],
    "digital_arrest": [
        "End the call immediately — real police/CBI never arrest over video call.",
        "Do not transfer money to any 'safe' or 'verification' account.",
        "Tell a trusted family member and report the number on Chakshu / 1930.",
    ],
    "job_scam": [
        "Do not pay any registration fee, deposit, or Telegram task recharge.",
        "Block the sender and leave the Telegram/WhatsApp group.",
        "Warn friends so others do not get pulled in.",
    ],
    "remote_access": [
        "Do NOT install AnyDesk, TeamViewer, or QuickSupport for strangers.",
        "If already installed, turn off Wi-Fi/mobile data and uninstall it immediately.",
        "Call your bank and 1930 right away if any transaction happened.",
    ],
}

_MODEL_CACHE = None


def load_model():
    global _MODEL_CACHE
    if _MODEL_CACHE is None and MODEL_PATH.exists():
        _MODEL_CACHE = joblib.load(MODEL_PATH)
    return _MODEL_CACHE


def load_metrics() -> Dict[str, Any]:
    return json.loads(METRICS_PATH.read_text(encoding="utf-8")) if METRICS_PATH.exists() else {}


def extract_urls(text: str) -> List[str]:
    return list(dict.fromkeys(u.rstrip(".,;:!?)") for u in URL_RE.findall(text or "")))


def extract_domain(text_or_url: str) -> str:
    urls = extract_urls(text_or_url)
    return extract_domain_parts(urls[0])["host"] if urls else ""


def extract_phones(text: str) -> List[str]:
    return sorted({re.sub(r"[\s-]", "", p) for p in PHONE_RE.findall(text or "")})


def extract_upi_ids(text: str) -> List[str]:
    return sorted({u.lower() for u in UPI_RE.findall(text or "")})


def detect_category(text: str) -> str:
    low = (text or "").lower()
    cat, hits = max(((c, sum(k in low for k in kws)) for c, kws in CATEGORY_RULES.items()), key=lambda x: x[1])
    return cat if hits > 0 else "general"


def analyze_message(message: str, explicit_url: str = "") -> Dict[str, Any]:
    text = sanitize_text(message)
    urls = extract_urls(text)
    exp_url = sanitize_text(explicit_url, 500)
    if exp_url and exp_url not in urls:
        urls.insert(0, exp_url)

    phones = extract_phones(text)
    upi_ids = extract_upi_ids(text)
    cat = detect_category(text)
    low = text.lower()

    url_reports = [r for r in (analyze_url(u) for u in urls[:3]) if "error" not in r]
    top_url = max(url_reports, key=lambda r: r.get("risk_score", 0)) if url_reports else None

    model = load_model()
    ml_prob = 0.0
    if model and text:
        try:
            probs = model.predict_proba([text])[0]
            classes = list(model.classes_)
            ml_prob = float(probs[classes.index("scam") if "scam" in classes else 1])
        except Exception:
            pass

    reasons: List[str] = []
    highlights: List[Dict[str, str]] = []
    boost = 0
    has_risk_context = bool(urls or phones or upi_ids or any(w in low for w in RISK_CONTEXT_WORDS))
    urgency = [w for w in URGENCY_WORDS if w in low]
    if urgency and has_risk_context:
        boost += min(18, len(urgency) * 8)
        reasons.append(f'Uses scary or urgent wording ("{urgency[0]}") to rush you into acting quickly.')
        highlights.append({"phrase": urgency[0], "reason": "Creates urgency to stop you from verifying calmly.", "severity": "medium"})

    phrase_hit = False
    for phrases, pts, msg in SCAM_PHRASE_RULES:
        matched = next((p for p in phrases if p in low), None)
        if matched:
            phrase_hit = True
            boost += pts
            reasons.append(msg)
            highlights.append({"phrase": matched, "reason": msg, "severity": "high"})

    if phones and (urgency or cat in {"electricity_bill", "fake_kyc", "lottery_reward", "job_scam", "upi_scam"}):
        boost += 14
        reasons.append(f"Shares an unofficial contact number ({phones[0]}) instead of a verified helpline.")
        highlights.append({"phrase": phones[0], "reason": "Unofficial personal number shared in message.", "severity": "medium"})

    safe_hit = any(p in low for p in SAFE_WORDS) and (not top_url or top_url["risk_score"] < 35) and not phrase_hit
    safe_penalty = 0
    if safe_hit:
        safe_penalty = 35
        reasons.append("Matches genuine bank or service alert wording (no suspicious link found).")

    if top_url:
        if top_url["risk_score"] >= 70:
            reasons.insert(0, f"Contains a high-risk link ({top_url['domain']}) showing scam signs.")
            highlights.insert(0, {"phrase": top_url["domain"], "reason": "High-risk unofficial or lookalike link.", "severity": "high"})
        elif top_url["risk_score"] >= 35:
            reasons.insert(0, f"Contains a suspicious link ({top_url['domain']}) — verify before clicking.")
            highlights.insert(0, {"phrase": top_url["domain"], "reason": "Suspicious link — verify independently.", "severity": "medium"})
        else:
            reasons.append(f"Link ({top_url['domain']}) looks official or low risk.")

    ml_score, url_score = ml_prob * 75.0, (top_url["risk_score"] * 0.55) if top_url else 0.0
    if top_url and top_url["risk_score"] >= 75:
        combined = max(ml_score + boost, top_url["risk_score"], url_score + 42)
    elif not text and top_url:
        combined = top_url["risk_score"]
    elif safe_hit:
        combined = ml_score + (boost * 0.5) - safe_penalty
    elif phrase_hit and boost >= 32:
        combined = max(ml_score + (boost * 0.85) + (url_score * 0.45), 72.0)
    elif not has_risk_context and ml_prob < 0.78:
        combined = ml_prob * 35.0
    else:
        combined = ml_score + (boost * 0.85) + (url_score * 0.45)

    score = int(max(2, min(99, round(combined))))
    # Confidence is separate from risk score (honest uncertainty when text is short/ambiguous)
    evidence_count = len(highlights) + (1 if top_url else 0) + (1 if len(text.split()) >= 8 else 0)
    confidence_level = "High" if (evidence_count >= 2 or safe_hit) else ("Medium" if len(text.split()) >= 5 else "Low")
    confidence_note = (
        "Strong evidence found." if confidence_level == "High"
        else "Moderate evidence — verify independently if unsure." if confidence_level == "Medium"
        else "Very short text — treat result cautiously and double-check officially."
    )

    if score >= 70:
        level, verdict = "high", "High Risk"
        advice = "Do NOT click any link, call the number, or share OTP / UPI PIN. Warn your family and call 1930 if money was asked or lost."
    elif score >= 40:
        level, verdict = "suspicious", "Suspicious"
        advice = "Double-check inside the official bank or service app before taking any action."
    else:
        level, verdict = "safe", "Low Risk"
        advice = "No strong scam indicators found. This is not a guarantee — never share OTPs, passwords, or UPI PINs."

    if not reasons:
        reasons.append("No clear scam phrasing or risky link detected in this message.")

    if level == "safe":
        cat_label = "Genuine Bank / Service Alert" if safe_hit else "Low-Risk Message"
        display_cat = "general"
        next_steps = [
            "Still never share OTP, password, or UPI PIN with anyone.",
            "If you need to act on an alert, open the official app directly.",
        ]
    else:
        cat_label = CATEGORY_LABELS.get(cat, "Suspicious Message")
        display_cat = cat
        next_steps = NEXT_STEPS_BY_CATEGORY.get(cat, [
            "Do not click links or call numbers mentioned in this message.",
            "Verify independently through an official app or helpline.",
            "If money is lost, call 1930 immediately.",
        ])

    official_matches = search_official_directory(text)[:2] if level != "safe" else []

    warning_card = (
        f"SCAM ALERT — Please Stay Safe!\nType: {cat_label}\n"
        f"Risk Score: {score}/100 ({verdict})\n"
        f"Reason: {reasons[0]}\n"
        f"Next step: {next_steps[0]} If money is lost, call 1930."
    )
    hindi_explanation = (
        f"सावधान! यह संदेश '{cat_label}' जैसा लग रहा है (खतरा स्कोर: {score}/100)। "
        f"किसी अनजान लिंक पर क्लिक न करें, OTP या UPI PIN किसी को न बताएं। "
        f"मदद के लिए 1930 पर कॉल करें।"
        if level in ("high", "suspicious")
        else f"इस संदेश में बड़ा खतरा नहीं मिला (स्कोर: {score}/100)। फिर भी कभी OTP या UPI PIN किसी को न बताएं।"
    )
    hinglish_explanation = (
        f"Savdhaan! Yeh message '{cat_label}' jaisa lag raha hai (Risk: {score}/100). "
        f"Link par click mat karo aur OTP ya UPI PIN kisi ko mat do. Paise gaye toh 1930 par call karo."
        if level in ("high", "suspicious")
        else f"Is message mein bada khatra nahi mila (Risk: {score}/100). Phir bhi OTP ya UPI PIN kabhi share mat karo."
    )

    return {
        "verdict": verdict,
        "risk_level": level,
        "risk_score": score,
        "confidence_level": confidence_level,
        "confidence_note": confidence_note,
        "ml_confidence": round(ml_prob * 100, 1),
        "category": display_cat,
        "category_label": cat_label,
        "reasons": reasons[:4],
        "highlights": highlights[:6],
        "next_steps": next_steps,
        "official_channels": official_matches,
        "simple_advice": advice,
        "urls": urls,
        "phone_numbers": phones,
        "upi_ids": upi_ids,
        "redacted_preview": redact_pii(text),
        "primary_domain": top_url["domain"] if top_url else "",
        "url_intel": top_url,
        "family_warning_text": warning_card,
        "hindi_warning": hindi_explanation,
        "hinglish_warning": hinglish_explanation,
    }

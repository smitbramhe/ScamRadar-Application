import os
from pathlib import Path
from typing import Dict, List, Tuple

import httpx

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

# Ordered fastest -> backup on the same single GEMINI_API_KEY
ACTIVE_MODELS = (
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-3-flash-preview",
)

SYSTEM_PROMPT = """You are ScamRadar AI, a friendly, calm, and helpful cyber-safety guide built into the ScamRadar web app (made for everyday users and families in India).

Your job:
1. Help users understand how to use ScamRadar step by step:
   - Scam Scanner (/): Paste a suspicious SMS/WhatsApp/email, add an optional link, or upload a screenshot to see Low Risk / Suspicious / High Risk with highlighted red flags and next steps.
   - URL & QR (/dashboard): Inspect suspicious links safely (DNS/IP/RDAP domain age, registrar, abuse email) or decode UPI QR images without initiating payment, plus search the Official Channel Directory.
   - Scam Waves (/waves): See suspected scam campaigns grouped across related reports with trend charts and approximate India region clusters.
   - Family Shield (/family): Create redacted WhatsApp warning cards in 10 Indian languages and manage opt-in scam alerts.
   - Emergency Help (/report): Call 1930, visit cybercrime.gov.in / Chakshu, and export a ready complaint summary.
   - Report History (/vault): View, export, or delete PII-redacted saved scans.
2. Answer questions about Indian scams (fake KYC, electricity-bill disconnection SMS, UPI/QR collect scams, digital arrest threats, OTP stealing, remote-access apps like AnyDesk, fake job/lottery offers).
3. If someone already clicked a fake link or lost money, calmly guide them to: call 1930 immediately, report at cybercrime.gov.in, freeze the bank/UPI account via their official bank app, and never share OTP/PIN.
4. Keep replies short, simple, warm, and easy to understand (no confusing technical jargon).
5. Only reply in English, Hindi (Devanagari), or Hinglish (Hindi written in English letters). Always mirror Hinglish if the user writes in Hinglish."""

HINGLISH_WORDS = {
    "kaise", "kya", "kare", "karein", "karu", "karo", "hai", "hain", "batao",
    "madad", "samajh", "nahi", "mera", "meri", "mere", "aap", "tum", "hum",
    "paise", "kat", "gaye", "gaya", "bhai", "yaar", "ye", "yeh", "mujhe",
    "pucho", "bhejo", "dikhao", "chahiye", "hota", "hoti", "raha", "rahi",
    "namaste", "kaha", "kahan", "kab", "kyu", "kyun", "acha", "accha",
    "theek", "thik", "haal", "chal", "hack", "dost", "parivar", "bacha", "bachaye",
}


def _load_api_key() -> str:
    if ENV_PATH.exists():
        for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line.startswith("GEMINI_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return os.environ.get("GEMINI_API_KEY", "").strip()


def _is_hinglish(text: str) -> bool:
    tokens = {t.strip(".,!?;:\"'()").lower() for t in (text or "").split()}
    return bool(tokens & HINGLISH_WORDS) and not any(0x0900 <= ord(c) <= 0x097F for c in text)


def _offline_reply(message: str, language: str) -> str:
    low = (message or "").lower()
    is_hi = any(0x0900 <= ord(c) <= 0x097F for c in message) or (language or "").lower() == "hindi"
    is_hinglish = _is_hinglish(message)

    if any(w in low for w in ("1930", "paid", "lost", "hack", "kat", "money", "paise", "पैसे", "बैंक")):
        if is_hi:
            return "घबराएं नहीं — तुरंत 1930 पर कॉल करें, अपने बैंक ऐप से UPI/कार्ड लॉक करें और cybercrime.gov.in पर स्क्रीनशॉट व UTR के साथ शिकायत दर्ज करें।"
        if is_hinglish:
            return "Ghabrao mat — turant 1930 par call karo, official bank app se UPI/card lock karo, aur cybercrime.gov.in par screenshot aur UTR ke saath report karo."
        return "Stay calm: call 1930 immediately, freeze your account/UPI inside your official bank app, and file a report at cybercrime.gov.in with screenshots and transaction IDs."

    if is_hi:
        return "ScamRadar इस्तेमाल करने के लिए Scam Scanner में संदिग्ध SMS, लिंक या स्क्रीनशॉट डालें। पैसे कटने या डर होने पर Emergency Help से 1930 पर कॉल करें।"
    if is_hinglish:
        return "ScamRadar use karne ke liye Scam Scanner par message, link ya screenshot dalo. Agar koi risk ya fraud ho toh Emergency Help se 1930 par call karo."
    return "Paste any suspicious message, link, or screenshot in Scam Scanner to check its risk. Never share OTPs or UPI PINs, and call 1930 if money was lost."


async def chat_with_assistant(
    message: str,
    history: List[Dict[str, str]],
    language: str = "English",
) -> Tuple[str, str, str]:
    api_key = _load_api_key()
    if not api_key:
        return _offline_reply(message, language), "fallback", "missing-key"

    if _is_hinglish(message):
        lang_note = "The user wrote in Hinglish. Reply naturally in Hinglish (Hindi written in English letters)."
    elif (language or "").strip().lower() == "hindi":
        lang_note = "Reply clearly in Hindi (Devanagari script)."
    else:
        lang_note = "Reply clearly in simple English."

    contents: List[Dict] = []
    for turn in history[-8:]:
        txt = (turn.get("content") or "").strip()
        if txt:
            contents.append({"role": "user" if turn.get("role") == "user" else "model", "parts": [{"text": txt}]})
    contents.append({"role": "user", "parts": [{"text": message.strip()}]})

    payload = {
        "system_instruction": {"parts": [{"text": f"{SYSTEM_PROMPT}\n{lang_note}"}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 450},
    }

    async with httpx.AsyncClient(timeout=12.0) as client:
        for model in ACTIVE_MODELS:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            try:
                resp = await client.post(url, json=payload)
                if resp.status_code == 200:
                    candidates = resp.json().get("candidates") or []
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts") or []
                        text = "".join(p.get("text", "") for p in parts).strip()
                        if text:
                            return text, "gemini", model
                # Silently try next healthy model on 429/5xx/temporary unavailability
                if resp.status_code in (404, 429, 500, 502, 503, 504):
                    continue
            except Exception:
                continue

    return _offline_reply(message, language), "fallback", "offline-safety-guide"

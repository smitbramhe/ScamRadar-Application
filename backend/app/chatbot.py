import os
from pathlib import Path
from typing import Dict, List, Tuple

import httpx

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = BASE_DIR / ".env"

SYSTEM_PROMPT = """You are ScamRadar AI, a friendly, calm, and helpful cyber-safety guide built into the ScamRadar web app (made for everyday users and families in India).

Your job:
1. Help users understand how to use ScamRadar step by step:
   - Quick Check (/): Paste a suspicious SMS/WhatsApp message, add an optional link, or click "Upload Screenshot" to scan it and see Safe / Suspicious / High-Risk with reasons.
   - Link Dashboard (/dashboard): Paste a suspicious link to inspect the server IP, approximate server location map, domain age, proxy/hosting flags, and blacklist status.
   - Scam Waves (/waves): See active scam campaigns grouped from multiple complaints so families get warned early.
   - 1930 Report (/report): Create a ready-to-file cybercrime.gov.in / 1930 evidence summary and a WhatsApp Family Warning Card.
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


async def chat_with_assistant(
    message: str,
    history: List[Dict[str, str]],
    language: str = "English",
) -> Tuple[str, str, str]:
    api_key = _load_api_key()
    if not api_key:
        return (
            "Chatbot API key is missing. Please add GEMINI_API_KEY in backend/.env and restart the server.",
            "builtin_assistant",
            "missing-key",
        )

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

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key={api_key}"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, json=payload)
        if resp.status_code == 200:
            data = resp.json()
            candidates = data.get("candidates") or []
            if candidates:
                parts = candidates[0].get("content", {}).get("parts") or []
                text = "".join(p.get("text", "") for p in parts).strip()
                if text:
                    return text, "gemini", "gemini-flash-lite-latest"
        err_msg = resp.text[:220]
        return (
            f"Gemini API returned status {resp.status_code}. Please verify the API key or quota. ({err_msg})",
            "builtin_assistant",
            f"http-{resp.status_code}",
        )
    except Exception as exc:
        return (
            f"Could not connect to Gemini API right now: {exc.__class__.__name__}",
            "builtin_assistant",
            "connection-error",
        )

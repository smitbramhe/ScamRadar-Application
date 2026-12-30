import json
from typing import Any, Dict

import httpx

from .chatbot import _load_api_key
from .classifier import analyze_message
from .url_intel import analyze_url

SUPPORTED_LANGUAGES = (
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
)

REGIONAL_CARD_TEMPLATES: Dict[str, str] = {
    "English": (
        "FAMILY SCAM ALERT — Please Stay Safe!\n"
        "Type: {category}\nRisk Score: {risk_score}/100\n"
        "Link: {url}\n\n"
        "{easy_text}\n\n"
        "Safety Tips:\n"
        "• Do not click unknown links or share OTP / UPI PIN.\n"
        "• Check directly in the official bank or service app.\n"
        "• If money is lost, call 1930 immediately."
    ),
    "Hindi": (
        "परिवार सुरक्षा अलर्ट — सावधान रहें!\n"
        "प्रकार: {category}\nखतरा स्कोर: {risk_score}/100\n"
        "लिंक: {url}\n\n"
        "{easy_text}\n\n"
        "सुरक्षा सुझाव:\n"
        "• अनजान लिंक पर क्लिक न करें और OTP / UPI PIN न बताएं।\n"
        "• केवल आधिकारिक बैंक या कंपनी ऐप में जांचें।\n"
        "• पैसे कटने पर तुरंत 1930 पर कॉल करें।"
    ),
    "Hinglish": (
        "FAMILY SCAM ALERT — Savdhaan Rahein!\n"
        "Type: {category}\nRisk Score: {risk_score}/100\n"
        "Link: {url}\n\n"
        "{easy_text}\n\n"
        "Yaad rakhein:\n"
        "• Unknown link par click na karein, OTP ya UPI PIN kisi ko na dein.\n"
        "• Official bank ya company app mein hi check karein.\n"
        "• Paise kat jayein toh turant 1930 par call karein."
    ),
    "Marathi": (
        "कुटुंब सुरक्षा अलर्ट — काळजी घ्या!\n"
        "प्रकार: {category}\nधोका स्कोर: {risk_score}/100\n"
        "लिंक: {url}\n\n"
        "{easy_text}\n\n"
        "सुरक्षा टिप्स:\n"
        "• अनोळखी लिंकवर क्लिक करू नका आणि OTP / UPI PIN शेअर करू नका.\n"
        "• फक्त अधिकृत ॲपमध्ये तपासा.\n"
        "• पैसे गेल्यास लगेच 1930 वर कॉल करा."
    ),
    "Gujarati": (
        "પરિવાર સુરક્ષા એલર્ટ — સાવધાન રહો!\n"
        "પ્રકાર: {category}\nજોખમ સ્કોર: {risk_score}/100\n"
        "લિંક: {url}\n\n"
        "{easy_text}\n\n"
        "સુરક્ષા સૂચનો:\n"
        "• અજાણી લિંક પર ક્લિક ન કરો અને OTP / UPI PIN શેર ન કરો.\n"
        "• ફક્ત સત્તાવાર એપમાં જ તપાસો.\n"
        "• પૈસા જાય તો તરત 1930 પર કોલ કરો."
    ),
    "Tamil": (
        "குடும்ப பாதுகாப்பு எச்சரிக்கை!\n"
        "வகை: {category}\nஆபத்து மதிப்பு: {risk_score}/100\n"
        "இணைப்பு: {url}\n\n"
        "{easy_text}\n\n"
        "பாதுகாப்பு குறிப்புகள்:\n"
        "• தெரியாத இணைப்பை கிளிக் செய்ய வேண்டாம்; OTP / UPI PIN பகிர வேண்டாம்.\n"
        "• பணம் இழந்தால் உடனே 1930 எண்ணுக்கு அழைக்கவும்."
    ),
    "Telugu": (
        "కుటుంబ భద్రతా హెచ్చరిక — జాగ్రత్త!\n"
        "రకం: {category}\nప్రమాద స్కోర్: {risk_score}/100\n"
        "లింక్: {url}\n\n"
        "{easy_text}\n\n"
        "భద్రతా సూచనలు:\n"
        "• తెలియని లింక్ క్లిక్ చేయకండి, OTP / UPI PIN పంచుకోకండి.\n"
        "• డబ్బు పోతే వెంటనే 1930 కు కాల్ చేయండి."
    ),
    "Bengali": (
        "পরিবার নিরাপত্তা সতর্কবার্তা — সাবধান থাকুন!\n"
        "ধরন: {category}\nঝুঁকি স্কোর: {risk_score}/100\n"
        "লিংক: {url}\n\n"
        "{easy_text}\n\n"
        "নিরাপত্তা পরামর্শ:\n"
        "• অজানা লিংকে ক্লিক করবেন না, OTP বা UPI PIN দেবেন না।\n"
        "• টাকা হারালে সাথে সাথে 1930 নম্বরে কল করুন।"
    ),
    "Punjabi": (
        "ਪਰਿਵਾਰ ਸੁਰੱਖਿਆ ਅਲਰਟ — ਸਾਵਧਾਨ ਰਹੋ!\n"
        "ਕਿਸਮ: {category}\nਖ਼ਤਰਾ ਸਕੋਰ: {risk_score}/100\n"
        "ਲਿੰਕ: {url}\n\n"
        "{easy_text}\n\n"
        "ਸੁਰੱਖਿਆ ਸੁਝਾਅ:\n"
        "• ਅਣਜਾਣ ਲਿੰਕ 'ਤੇ ਕਲਿੱਕ ਨਾ ਕਰੋ ਅਤੇ OTP / UPI PIN ਨਾ ਦੱਸੋ।\n"
        "• ਪੈਸੇ ਜਾਣ 'ਤੇ ਤੁਰੰਤ 1930 'ਤੇ ਕਾਲ ਕਰੋ।"
    ),
    "Kannada": (
        "ಕುಟುಂಬ ಭದ್ರತಾ ಎಚ್ಚರಿಕೆ — ಜಾಗೃತರಾಗಿರಿ!\n"
        "ಪ್ರಕಾರ: {category}\nಅಪಾಯ ಸ್ಕೋರ್: {risk_score}/100\n"
        "ಲಿಂಕ್: {url}\n\n"
        "{easy_text}\n\n"
        "ಭದ್ರತಾ ಸಲಹೆಗಳು:\n"
        "• ಅಪರಿಚಿತ ಲಿಂಕ್ ಕ್ಲಿಕ್ ಮಾಡಬೇಡಿ, OTP / UPI PIN ಹಂಚಿಕೊಳ್ಳಬೇಡಿ.\n"
        "• ಹಣ ಕಳೆದುಕೊಂಡರೆ ತಕ್ಷಣ 1930 ಗೆ ಕರೆ ಮಾಡಿ."
    ),
}


def _verify_live_facts(data: Dict[str, Any]) -> Dict[str, Any]:
    """Always re-check the exact URL/message submitted so stale data can never enter a report."""
    raw_msg = (data.get("message") or "").strip()
    raw_url = (data.get("url") or "").strip()
    server_info = ""
    reasons = ""

    if raw_msg:
        checked = analyze_message(raw_msg, raw_url)
        risk_score = int(checked["risk_score"])
        category = checked["category_label"]
        reasons = "; ".join(checked.get("reasons", []))
        if checked.get("url_intel"):
            ui = checked["url_intel"]
            raw_url = ui["url"]
            server_info = (
                f"IP {ui['ip_address']} ({ui['geo_location']['city']}, {ui['geo_location']['country']}), "
                f"ISP: {ui['details']['isp']}, Domain Age: {ui['details']['domain_age']}, "
                f"Registrar: {ui['details'].get('registrar', 'Unknown')}, "
                f"Abuse Contact: {ui['details'].get('abuse_email', 'Unavailable')}"
            )
    elif raw_url:
        ui = analyze_url(raw_url)
        if "error" not in ui:
            risk_score = int(ui["risk_score"])
            category = (
                "High-Risk Suspicious Link"
                if risk_score >= 70
                else "Suspicious Website Link"
                if risk_score >= 35
                else "Official / Safe Website Link"
            )
            raw_url = ui["url"]
            server_info = (
                f"IP {ui['ip_address']} ({ui['geo_location']['city']}, {ui['geo_location']['country']}), "
                f"ISP: {ui['details']['isp']}, Domain Age: {ui['details']['domain_age']}, "
                f"Registrar: {ui['details'].get('registrar', 'Unknown')}, "
                f"Abuse Contact: {ui['details'].get('abuse_email', 'Unavailable')}"
            )
            reasons = "; ".join(ui.get("signals", []))
        else:
            risk_score = 0
            category = "Invalid Link"
            reasons = "The entered link is not a valid website address."
    else:
        risk_score = int(data.get("risk_score") or 0) if str(data.get("risk_score") or "").isdigit() else 0
        category = data.get("category") or "General Incident"

    return {
        "message": raw_msg,
        "url": raw_url,
        "category": category,
        "risk_score": str(risk_score),
        "is_safe": risk_score < 35,
        "server_info": server_info,
        "reasons": reasons,
        "incident_date": data.get("incident_date") or "Today",
        "amount_lost": str(data.get("amount_lost") or "0"),
        "language": data.get("language") if data.get("language") in SUPPORTED_LANGUAGES else "English",
        "edited_scam_text": (data.get("edited_scam_text") or "").strip(),
    }


def _fallback_generate(facts: Dict[str, Any]) -> Dict[str, Any]:
    category = facts["category"]
    risk_score = facts["risk_score"]
    url = facts["url"] or "Not provided"
    raw_msg = facts["message"]
    server_info = facts["server_info"] or "Not available"
    incident_date = facts["incident_date"]
    amount_lost = facts["amount_lost"]
    is_safe = facts["is_safe"]
    lang = facts["language"]

    if facts["edited_scam_text"]:
        easy_text = facts["edited_scam_text"]
    elif is_safe and raw_url_present(facts):
        easy_text = (
            f"The link {url} appears to be a genuine and low-risk website (Risk Score: {risk_score}/100). "
            f"{facts['reasons'] or 'No scam indicators were found.'} "
            "No cybercrime complaint is needed unless you experienced an actual financial loss or unauthorized activity."
        )
    elif raw_msg:
        easy_text = (
            f"I received a suspicious message ({category}): "
            f'"{raw_msg[:260]}{"..." if len(raw_msg) > 260 else ""}". '
            f"{facts['reasons']}"
        )
    elif raw_url_present(facts):
        easy_text = (
            f"I received a suspicious link ({url}) flagged as {category} (Risk Score: {risk_score}/100). "
            f"{facts['reasons']}"
        )
    else:
        easy_text = "Please describe the exact message, phone number, or issue you faced."

    if is_safe and amount_lost in ("", "0"):
        cyber_summary = (
            "VERIFICATION RESULT — NO SCAM DETECTED\n"
            f"Date Checked: {incident_date}\n"
            f"Category: {category}\n"
            f"Risk Score: {risk_score}/100\n"
            f"Website / Link: {url}\n"
            f"Server Details: {server_info}\n\n"
            "Summary:\n"
            f"{easy_text}\n\n"
            "Note:\n"
            "Do not file a fraud complaint against a verified safe website. "
            "If someone sent you this link pretending to be support or asked for your OTP/PIN, "
            "edit the description box with what happened and report that person/number instead."
        )
    else:
        cyber_summary = (
            "Date of Incident: " + incident_date + "\n"
            f"Category: {category}\n"
            f"Risk Score: {risk_score}/100\n"
            f"Suspicious Link: {url}\n"
            f"Server Details: {server_info}\n"
            f"Amount Lost (INR): Rs. {amount_lost}\n\n"
            "Description of Incident:\n"
            f"{easy_text}\n\n"
            "Requested Action:\n"
            "I request the cybercrime team to review the reported message/link and take appropriate action. "
            "Supporting screenshots and transaction details are available for verification."
        )

    tpl = REGIONAL_CARD_TEMPLATES.get(lang, REGIONAL_CARD_TEMPLATES["English"])
    family_card = tpl.format(category=category, risk_score=risk_score, url=url, easy_text=easy_text)

    return {
        "easy_scam_text": easy_text,
        "cybercrime_summary": cyber_summary,
        "family_warning_card": family_card,
        "verified_category": category,
        "verified_risk_score": risk_score,
        "verified_url": facts["url"],
        "verified_server_info": facts["server_info"],
        "source": "template_fallback",
    }


def raw_url_present(facts: Dict[str, Any]) -> bool:
    return bool(facts.get("url"))


async def generate_report_bundle(data: Dict[str, Any]) -> Dict[str, Any]:
    facts = _verify_live_facts(data)
    api_key = _load_api_key()
    if not api_key:
        return _fallback_generate(facts)

    safety_instruction = (
        "CRITICAL FACT: Our live check confirmed this link/message is LOW RISK / SAFE (NOT a scam). "
        "Do NOT accuse this website of fraud or ask authorities to block it! State honestly that it appears official/safe, "
        "unless the user explicitly described a personal loss or scammer trick in the message/edited text."
        if facts["is_safe"] and facts["amount_lost"] in ("", "0")
        else "Write a direct, factual, copy-paste-ready complaint describing ONLY the actual problem and verified details below. Do NOT invent fake hosting providers, fake claims, or facts not listed."
    )

    prompt = f"""You are preparing a direct, copy-paste-ready cybercrime incident report and a family alert card.

VERIFIED FACTS (use ONLY these exact facts — never invent or contradict them):
- Category: {facts['category']}
- Risk Score: {facts['risk_score']}/100
- Date: {facts['incident_date']}
- Amount Lost (INR): Rs. {facts['amount_lost']}
- Link / URL: {facts['url'] or 'None'}
- Server Details: {facts['server_info'] or 'None'}
- Check Findings: {facts['reasons'] or 'None'}
- User Message / Problem: {facts['message'] or 'Not provided'}
- User-Edited Description (if present, respect it directly): {facts['edited_scam_text'] or 'None'}

{safety_instruction}

STRICT STYLE RULES:
- Never include words like "Plain-English", "Clean English", "Gemini", "AI-generated", "Auto-generated", or meta commentary.
- Write naturally, clearly, and concisely so the user can directly copy and paste it.

Return STRICT JSON ONLY with exactly these 3 string keys:
1. "easy_scam_text": Clear, simple 2-3 sentence description of the actual situation (keep user's edited text if provided).
2. "cybercrime_summary": Direct, formal complaint summary in English (no meta labels) covering date, category, link, server details (if any), amount lost, what happened, and requested action.
3. "family_warning_card": Short, WhatsApp-ready alert card strictly in {facts['language']} (use authentic script for {facts['language']}; for Hinglish use Hindi written in English letters). If the link is safe, state clearly that it is safe and remind family to stay cautious with OTPs/PINs."""

    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 1500,
            "responseMimeType": "application/json",
        },
    }

    async with httpx.AsyncClient(timeout=15.0) as client:
        for model in ("gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-3-flash-preview"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            try:
                resp = await client.post(url, json=payload)
                if resp.status_code == 200:
                    parts = resp.json()["candidates"][0]["content"].get("parts") or []
                    raw = "".join(p.get("text", "") for p in parts).strip()
                    if raw.startswith("```"):
                        raw = raw.strip("`").removeprefix("json").strip()
                    parsed = json.loads(raw)
                    if all(k in parsed and str(parsed[k]).strip() for k in ("easy_scam_text", "cybercrime_summary", "family_warning_card")):
                        return {
                            "easy_scam_text": str(parsed["easy_scam_text"]).strip(),
                            "cybercrime_summary": str(parsed["cybercrime_summary"]).strip(),
                            "family_warning_card": str(parsed["family_warning_card"]).strip(),
                            "verified_category": facts["category"],
                            "verified_risk_score": facts["risk_score"],
                            "verified_url": facts["url"],
                            "verified_server_info": facts["server_info"],
                            "source": "gemini",
                        }
            except Exception:
                continue

    return _fallback_generate(facts)

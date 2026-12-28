from typing import Any, Dict, List
from urllib.parse import parse_qs, urlparse

SUSPICIOUS_UPI_NOTE_WORDS = (
    "refund", "cashback", "reward", "prize", "lottery", "win", "kyc",
    "verify", "receive", "claim", "urgent", "blocked", "fine", "bail",
    "electricity", "bill", "customs", "registration fee", "delivery charge",
)

OFFICIAL_DIRECTORY: List[Dict[str, Any]] = [
    {"name": "State Bank of India (SBI)", "type": "Bank", "website": "https://sbi.co.in", "helpline": "1800 1234 / 1800 2100", "keywords": ["sbi", "yono", "state bank"]},
    {"name": "HDFC Bank", "type": "Bank", "website": "https://www.hdfcbank.com", "helpline": "1800 1600 / 1800 2600", "keywords": ["hdfc"]},
    {"name": "ICICI Bank", "type": "Bank", "website": "https://www.icicibank.com", "helpline": "1800 1080", "keywords": ["icici"]},
    {"name": "Axis Bank", "type": "Bank", "website": "https://www.axisbank.com", "helpline": "1860 419 5555", "keywords": ["axis"]},
    {"name": "Kotak Mahindra Bank", "type": "Bank", "website": "https://www.kotak.com", "helpline": "1860 266 2666", "keywords": ["kotak"]},
    {"name": "Punjab National Bank (PNB)", "type": "Bank", "website": "https://www.pnbindia.in", "helpline": "1800 180 2222", "keywords": ["pnb"]},
    {"name": "PhonePe", "type": "UPI / Payment", "website": "https://www.phonepe.com", "helpline": "Use Help inside official PhonePe app", "keywords": ["phonepe"]},
    {"name": "Google Pay", "type": "UPI / Payment", "website": "https://pay.google.com", "helpline": "1800 419 0157", "keywords": ["gpay", "google pay"]},
    {"name": "Paytm", "type": "UPI / Payment", "website": "https://paytm.com", "helpline": "0120 4456 456", "keywords": ["paytm"]},
    {"name": "MSEDCL (Mahavitaran)", "type": "Electricity", "website": "https://www.mahadiscom.in", "helpline": "1912 / 1800 233 3435", "keywords": ["msedcl", "mahavitaran", "mahadiscom"]},
    {"name": "BESCOM (Bengaluru)", "type": "Electricity", "website": "https://bescom.karnataka.gov.in", "helpline": "1912", "keywords": ["bescom"]},
    {"name": "BSES Delhi", "type": "Electricity", "website": "https://www.bsesdelhi.com", "helpline": "19123 / 19122", "keywords": ["bses"]},
    {"name": "India Post", "type": "Courier / Govt", "website": "https://www.indiapost.gov.in", "helpline": "1800 266 6868", "keywords": ["india post", "indiapost"]},
    {"name": "IRCTC", "type": "Railways", "website": "https://www.irctc.co.in", "helpline": "14646", "keywords": ["irctc"]},
    {"name": "EPFO", "type": "Government", "website": "https://www.epfindia.gov.in", "helpline": "1800 118 005", "keywords": ["epfo", "pf"]},
    {"name": "National Cybercrime Portal", "type": "Emergency", "website": "https://cybercrime.gov.in", "helpline": "1930", "keywords": ["cybercrime", "1930", "digital arrest", "police", "cbi"]},
    {"name": "Chakshu (Sanchar Saathi)", "type": "Report Fraud SMS/Calls", "website": "https://sancharsaathi.gov.in/sfc/", "helpline": "Online portal reporting", "keywords": ["trai", "chakshu", "sms", "call"]},
]


def inspect_upi_or_qr(payload: str, context_note: str = "") -> Dict[str, Any]:
    """Decode UPI ID or upi://pay QR content locally without initiating any payment."""
    raw = (payload or "").strip()
    note_ctx = (context_note or "").strip().lower()
    is_qr_uri = raw.lower().startswith("upi://")

    upi_id = ""
    payee_name = ""
    amount = ""
    tx_note = ""
    is_payment_request = False

    if is_qr_uri:
        parsed = urlparse(raw)
        qs = parse_qs(parsed.query)
        upi_id = (qs.get("pa") or [""])[0].strip()
        payee_name = (qs.get("pn") or [""])[0].strip()
        amount = (qs.get("am") or [""])[0].strip()
        tx_note = (qs.get("tn") or [""])[0].strip()
        is_payment_request = parsed.netloc.lower() in ("pay", "collect") or bool(amount)
    elif "@" in raw and " " not in raw:
        upi_id = raw
        tx_note = context_note.strip()

    combined_note = f"{tx_note} {payee_name} {note_ctx}".lower()
    valid_format = bool(upi_id and "@" in upi_id and len(upi_id.split("@")) == 2 and all(upi_id.split("@")))

    score = 10
    warnings: List[str] = []

    if is_qr_uri and is_payment_request:
        score += 28
        warnings.append("This QR code is a PAYMENT REQUEST (money leaves your account). You never scan a QR or enter your UPI PIN to receive money.")
    if amount:
        score += 18
        warnings.append(f"Pre-filled amount detected: Rs. {amount}. Confirm you genuinely intend to send Rs. {amount}.")

    note_hits = [w for w in SUSPICIOUS_UPI_NOTE_WORDS if w in combined_note]
    if note_hits:
        score += min(40, 20 + len(note_hits) * 10)
        warnings.append(f'Uses suspicious wording ("{note_hits[0]}") often seen in refund, reward, KYC, or collect scams.')

    handle = upi_id.split("@")[1].lower() if valid_format else ""
    if any(k in (upi_id.lower()) for k in ("refund", "cashback", "kyc", "help", "care", "support", "reward", "police", "cbi", "officer")):
        score += 32
        warnings.append("The UPI ID itself uses impersonation words (like refund, cashback, kyc, support, or police).")

    if not valid_format and raw:
        warnings.append("Could not find a standard UPI ID (example: name@bank) in this text or QR.")
        score = 35

    score = max(0, min(100, score))
    if score >= 70:
        risk_level = "High Risk"
    elif score >= 35:
        risk_level = "Suspicious"
    else:
        risk_level = "Low Risk"

    return {
        "input_type": "UPI Payment QR" if is_qr_uri else "UPI ID",
        "upi_id": upi_id or "Not detected",
        "handle": handle,
        "payee_name": payee_name or "Not provided",
        "amount": amount or "None specified",
        "note": tx_note or context_note or "None",
        "is_payment_request": is_payment_request,
        "verified_status": "Unverified (no live bank verification connected)",
        "risk_score": score,
        "risk_level": risk_level,
        "pin_warning": "Remember: Entering your UPI PIN always authorizes SENDING money from your account, never receiving money.",
        "warnings": warnings or ["No suspicious wording found in this UPI ID or QR. Always confirm the receiver's name inside your official UPI app before paying."],
    }


def search_official_directory(query: str = "") -> List[Dict[str, Any]]:
    q = (query or "").strip().lower()
    if not q:
        return OFFICIAL_DIRECTORY
    return [
        item
        for item in OFFICIAL_DIRECTORY
        if q in item["name"].lower()
        or q in item["type"].lower()
        or any(k in q or q in k for k in item["keywords"])
    ]

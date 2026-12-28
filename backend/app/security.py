import hashlib
import re
import time
from collections import defaultdict, deque
from typing import Deque, Dict

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
AADHAAR_RE = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")
PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
OTP_RE = re.compile(r"(?i)(otp|pin|code|password|passcode)\s*(?:is|:|-)?\s*\d{4,8}")
CARD_OR_ACC_RE = re.compile(r"\b\d{12,18}\b")
PHONE_RE = re.compile(r"(?:\+91[\s-]?)?([6-9]\d{2})\d{4}(\d{3})")


def sanitize_text(text: str, max_len: int = 2500) -> str:
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text or "")
    return cleaned.strip()[:max_len]


def redact_pii(text: str) -> str:
    """Mask sensitive personal identifiers before community storage or sharing."""
    s = sanitize_text(text)
    s = OTP_RE.sub(lambda m: f"{m.group(1)} [REDACTED]", s)
    s = PAN_RE.sub("[PAN-REDACTED]", s)
    s = AADHAAR_RE.sub("[AADHAAR-REDACTED]", s)
    s = CARD_OR_ACC_RE.sub("[NUMBER-REDACTED]", s)
    s = EMAIL_RE.sub("[EMAIL-REDACTED]", s)
    s = PHONE_RE.sub(r"\1XXXX\2", s)
    return s


def hash_indicator(value: str) -> str:
    norm = (value or "").strip().lower()
    if not norm:
        return ""
    return hashlib.sha256(f"scamradar-dna:{norm}".encode("utf-8")).hexdigest()[:16]


class RateLimiter:
    """Lightweight sliding-window in-memory rate limiter."""

    def __init__(self, max_requests: int = 45, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def allow(self, client_key: str) -> bool:
        now = time.monotonic()
        bucket = self._hits[client_key]
        while bucket and now - bucket[0] > self.window:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            return False
        bucket.append(now)
        return True

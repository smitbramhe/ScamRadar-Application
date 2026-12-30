import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from .security import hash_indicator, redact_pii

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "data" / "scamradar.db"
SEED_PATH = BASE_DIR / "data" / "seed_reports.json"

DEFAULT_ALERT_CATEGORIES = [
    "fake_kyc",
    "electricity_bill",
    "upi_scam",
    "digital_arrest",
    "job_scam",
    "courier_scam",
]


@contextmanager
def get_conn():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, definition: str) -> None:
    cols = {r[1] for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                message TEXT NOT NULL,
                redacted_message TEXT DEFAULT '',
                url TEXT DEFAULT '',
                domain TEXT DEFAULT '',
                phone_numbers TEXT DEFAULT '[]',
                upi_ids TEXT DEFAULT '[]',
                indicator_hashes TEXT DEFAULT '[]',
                dna_hash TEXT DEFAULT '',
                channel TEXT DEFAULT 'SMS',
                region TEXT DEFAULT 'India',
                category TEXT DEFAULT 'unknown',
                risk_level TEXT NOT NULL,
                risk_score INTEGER NOT NULL,
                reasons TEXT DEFAULT '[]',
                source TEXT DEFAULT 'user',
                is_synthetic INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        # Safe additive migrations for existing DBs
        _ensure_column(conn, "reports", "redacted_message", "TEXT DEFAULT ''")
        _ensure_column(conn, "reports", "upi_ids", "TEXT DEFAULT '[]'")
        _ensure_column(conn, "reports", "indicator_hashes", "TEXT DEFAULT '[]'")
        _ensure_column(conn, "reports", "dna_hash", "TEXT DEFAULT ''")
        _ensure_column(conn, "reports", "is_synthetic", "INTEGER DEFAULT 0")

        # Mark previously seeded public examples clearly as synthetic demo data
        conn.execute(
            "UPDATE reports SET is_synthetic = 1, source = 'synthetic_demo' WHERE source = 'public_seed'"
        )
        # Backfill redacted_message for older rows
        for row in conn.execute("SELECT id, message FROM reports WHERE redacted_message = '' OR redacted_message IS NULL").fetchall():
            conn.execute(
                "UPDATE reports SET redacted_message = ? WHERE id = ?",
                (redact_pii(row["message"]), row["id"]),
            )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                report_id INTEGER,
                user_verdict TEXT NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (report_id) REFERENCES reports(id)
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS vault (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                category TEXT DEFAULT 'unknown',
                risk_level TEXT DEFAULT 'suspicious',
                risk_score INTEGER DEFAULT 0,
                redacted_text TEXT NOT NULL,
                url TEXT DEFAULT '',
                tx_ref TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS alert_prefs (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                enabled INTEGER DEFAULT 1,
                categories TEXT DEFAULT '[]',
                region TEXT DEFAULT 'All India',
                updated_at TEXT NOT NULL
            )
            """
        )
        if not conn.execute("SELECT id FROM alert_prefs WHERE id = 1").fetchone():
            conn.execute(
                "INSERT INTO alert_prefs (id, enabled, categories, region, updated_at) VALUES (1, 1, ?, 'All India', ?)",
                (json.dumps(DEFAULT_ALERT_CATEGORIES), datetime.now(timezone.utc).isoformat()),
            )

        count = conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0]
        if count == 0 and SEED_PATH.exists():
            seed_data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
            now = datetime.now(timezone.utc)
            from .classifier import extract_domain, extract_phones, extract_upi_ids
            for idx, item in enumerate(seed_data):
                ts = (now - timedelta(hours=(len(seed_data) - idx) * 5)).isoformat()
                msg = item["message"]
                url = item.get("url", "")
                domain = extract_domain(url or msg)
                phones = extract_phones(msg)
                upis = extract_upi_ids(msg)
                hashes = [hash_indicator(x) for x in [domain, *phones, *upis] if x]
                dna = hash_indicator(f"{item.get('category', 'unknown')}|{domain}|{' '.join(msg.lower().split()[:8])}")
                conn.execute(
                    """
                    INSERT INTO reports (
                        message, redacted_message, url, domain, phone_numbers, upi_ids,
                        indicator_hashes, dna_hash, channel, region, category, risk_level,
                        risk_score, reasons, source, is_synthetic, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                    """,
                    (
                        msg, redact_pii(msg), url, domain, json.dumps(phones), json.dumps(upis),
                        json.dumps(hashes), dna, item.get("channel", "SMS"),
                        item.get("region", "India"), item.get("category", "unknown"),
                        item.get("risk_level", "high"), int(item.get("risk_score", 85)),
                        json.dumps(["Synthetic demo report for Scam Wave preview"]),
                        "synthetic_demo", ts,
                    ),
                )
        conn.commit()


def save_report(
    message: str,
    url: str,
    domain: str,
    phone_numbers: List[str],
    channel: str,
    region: str,
    category: str,
    risk_level: str,
    risk_score: int,
    reasons: List[str],
    source: str = "user",
    upi_ids: Optional[List[str]] = None,
    is_synthetic: bool = False,
) -> Dict[str, Any]:
    upis = upi_ids or []
    redacted = redact_pii(message)
    hashes = sorted({hash_indicator(x) for x in [domain, *phone_numbers, *upis] if x})
    dna = hash_indicator(f"{category}|{domain}|{' '.join(redacted.lower().split()[:8])}")
    created_at = datetime.now(timezone.utc).isoformat()

    with get_conn() as conn:
        # Deduplicate identical recent DNA reports within the last 12 hours
        cutoff = (datetime.now(timezone.utc) - timedelta(hours=12)).isoformat()
        existing = conn.execute(
            "SELECT id FROM reports WHERE dna_hash = ? AND created_at >= ? LIMIT 1",
            (dna, cutoff),
        ).fetchone()
        if existing:
            return get_report_by_id(existing["id"])  # type: ignore[return-value]

        cursor = conn.execute(
            """
            INSERT INTO reports (
                message, redacted_message, url, domain, phone_numbers, upi_ids,
                indicator_hashes, dna_hash, channel, region, category, risk_level,
                risk_score, reasons, source, is_synthetic, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                redacted, redacted, url, domain, json.dumps(phone_numbers), json.dumps(upis),
                json.dumps(hashes), dna, channel, region, category, risk_level,
                risk_score, json.dumps(reasons), source, int(is_synthetic), created_at,
            ),
        )
        conn.commit()
        report_id = cursor.lastrowid
    return get_report_by_id(report_id)  # type: ignore[return-value]


def _row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    keys = set(row.keys())
    redacted = row["redacted_message"] if "redacted_message" in keys and row["redacted_message"] else redact_pii(row["message"])
    return {
        "id": row["id"],
        "message": redacted,
        "url": row["url"],
        "domain": row["domain"],
        "phone_numbers": [redact_pii(p) for p in json.loads(row["phone_numbers"] or "[]")],
        "upi_ids": json.loads(row["upi_ids"] or "[]") if "upi_ids" in keys else [],
        "indicator_hashes": json.loads(row["indicator_hashes"] or "[]") if "indicator_hashes" in keys else [],
        "dna_hash": row["dna_hash"] if "dna_hash" in keys else "",
        "channel": row["channel"],
        "region": row["region"],
        "category": row["category"],
        "risk_level": row["risk_level"],
        "risk_score": row["risk_score"],
        "reasons": json.loads(row["reasons"] or "[]"),
        "source": row["source"],
        "is_synthetic": bool(row["is_synthetic"]) if "is_synthetic" in keys else False,
        "created_at": row["created_at"],
    }


def list_reports(limit: int = 300) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM reports ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [_row_to_dict(r) for r in rows]


def get_report_by_id(report_id: int) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    return _row_to_dict(row) if row else None


def save_feedback(report_id: int, user_verdict: str, note: str = "") -> Dict[str, Any]:
    created_at = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        cursor = conn.execute(
            "INSERT INTO feedback (report_id, user_verdict, note, created_at) VALUES (?, ?, ?, ?)",
            (report_id, user_verdict, redact_pii(note), created_at),
        )
        conn.commit()
        fid = cursor.lastrowid
    return {"id": fid, "report_id": report_id, "user_verdict": user_verdict, "note": note, "created_at": created_at}


# Evidence Vault CRUD
def add_vault_item(item: Dict[str, Any]) -> Dict[str, Any]:
    created_at = datetime.now(timezone.utc).isoformat()
    redacted = redact_pii(item.get("text", ""))
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO vault (title, category, risk_level, risk_score, redacted_text, url, tx_ref, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                redact_pii(item.get("title") or "Saved Scan"),
                item.get("category") or "general",
                item.get("risk_level") or "suspicious",
                int(item.get("risk_score") or 0),
                redacted,
                item.get("url") or "",
                redact_pii(item.get("tx_ref") or ""),
                redact_pii(item.get("notes") or ""),
                created_at,
            ),
        )
        conn.commit()
        vid = cur.lastrowid
        row = conn.execute("SELECT * FROM vault WHERE id = ?", (vid,)).fetchone()
    return dict(row)


def list_vault_items() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM vault ORDER BY id DESC LIMIT 100").fetchall()
    return [dict(r) for r in rows]


def delete_vault_item(item_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM vault WHERE id = ?", (item_id,))
        conn.commit()
        return cur.rowcount > 0


# Personalized Alert Preferences
def get_alert_prefs() -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM alert_prefs WHERE id = 1").fetchone()
    if not row:
        return {"enabled": True, "categories": DEFAULT_ALERT_CATEGORIES, "region": "All India"}
    return {
        "enabled": bool(row["enabled"]),
        "categories": json.loads(row["categories"] or "[]"),
        "region": row["region"] or "All India",
        "updated_at": row["updated_at"],
    }


def update_alert_prefs(enabled: bool, categories: List[str], region: str) -> Dict[str, Any]:
    ts = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        conn.execute(
            "UPDATE alert_prefs SET enabled = ?, categories = ?, region = ?, updated_at = ? WHERE id = 1",
            (int(enabled), json.dumps(categories), region or "All India", ts),
        )
        conn.commit()
    return get_alert_prefs()

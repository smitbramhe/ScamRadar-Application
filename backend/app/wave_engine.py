from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .classifier import CATEGORY_LABELS

INDIA_REGION_COORDS = {
    "pune": (18.52, 73.85, "Maharashtra"),
    "mumbai": (19.07, 72.87, "Maharashtra"),
    "nagpur": (21.14, 79.08, "Maharashtra"),
    "delhi": (28.61, 77.20, "Delhi"),
    "new delhi": (28.61, 77.20, "Delhi"),
    "bengaluru": (12.97, 77.59, "Karnataka"),
    "bangalore": (12.97, 77.59, "Karnataka"),
    "hyderabad": (17.38, 78.48, "Telangana"),
    "ahmedabad": (23.02, 72.57, "Gujarat"),
    "surat": (21.17, 72.83, "Gujarat"),
    "jaipur": (26.91, 75.78, "Rajasthan"),
    "chennai": (13.08, 80.27, "Tamil Nadu"),
    "indore": (22.71, 75.85, "Madhya Pradesh"),
    "kolkata": (22.57, 88.36, "West Bengal"),
    "lucknow": (26.84, 80.94, "Uttar Pradesh"),
    "india": (21.14, 79.08, "All India"),
}


def _parse_ts(ts: str) -> datetime:
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return datetime.now(timezone.utc)


def _match_region_coords(region: str):
    low = (region or "").lower()
    for key, val in INDIA_REGION_COORDS.items():
        if key in low:
            return val
    return INDIA_REGION_COORDS["india"]


def detect_scam_waves(
    reports: List[Dict[str, Any]],
    threshold: float = 0.28,
    category_filter: Optional[str] = None,
    days_filter: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Group related scam complaints using Scam DNA: text similarity + category + private indicator hashes."""
    now = datetime.now(timezone.utc)
    risky = [
        r for r in reports
        if r.get("risk_level") in ("high", "suspicious")
        and (r.get("category") not in ("general", "", None) or r.get("domain") or r.get("phone_numbers"))
    ]
    if category_filter and category_filter != "all":
        risky = [r for r in risky if r.get("category") == category_filter]
    if days_filter and days_filter > 0:
        cutoff = now - timedelta(days=days_filter)
        risky = [r for r in risky if _parse_ts(r.get("created_at", "")) >= cutoff]

    if not risky:
        return []

    texts = [f"{r.get('category', '')} {r.get('message', '')} {r.get('domain', '')}" for r in risky]
    vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), min_df=1)
    sim = cosine_similarity(vec.fit_transform(texts))

    visited = set()
    waves: List[Dict[str, Any]] = []

    for i in range(len(risky)):
        if i in visited:
            continue
        cluster_idx = [i]
        visited.add(i)
        queue = [i]
        while queue:
            curr = queue.pop(0)
            curr_cat = risky[curr].get("category", "")
            curr_hashes = set(risky[curr].get("indicator_hashes", []))
            for j in range(len(risky)):
                if j in visited:
                    continue
                other_cat = risky[j].get("category", "")
                other_hashes = set(risky[j].get("indicator_hashes", []))
                shared_indicator = bool(curr_hashes & other_hashes)
                same_specific_cat = curr_cat == other_cat and curr_cat not in ("general", "unknown", "")

                # Prevent merging unrelated categories solely on weak wording
                if shared_indicator or (same_specific_cat and sim[curr][j] >= 0.08) or (sim[curr][j] >= threshold and (not curr_cat or not other_cat or curr_cat == other_cat)):
                    visited.add(j)
                    cluster_idx.append(j)
                    queue.append(j)

        members = [risky[idx] for idx in cluster_idx]
        cats = Counter(m.get("category", "unknown") for m in members)
        main_cat = cats.most_common(1)[0][0]
        domains = sorted({m.get("domain") for m in members if m.get("domain")})
        phones = sorted({p for m in members for p in m.get("phone_numbers", []) if p})
        upis = sorted({u for m in members for u in m.get("upi_ids", []) if u})
        regions = sorted({m.get("region", "India") for m in members})
        channels = sorted({m.get("channel", "SMS") for m in members})
        timestamps = [_parse_ts(m.get("created_at", "")) for m in members]
        first_seen, last_seen = min(timestamps), max(timestamps)
        recent_24h = sum(1 for t in timestamps if now - t <= timedelta(hours=24))
        synthetic_count = sum(1 for m in members if m.get("is_synthetic"))
        real_count = len(members) - synthetic_count
        avg_score = round(sum(m.get("risk_score", 0) for m in members) / len(members))

        trend = "Spiking" if recent_24h >= 3 else ("Rising" if recent_24h >= 1 and len(members) >= 2 else "Stable")
        confidence = "High" if (len(members) >= 3 or (domains and len(members) >= 2)) else ("Medium" if len(members) == 2 else "Low")
        evidence = []
        if len(domains) > 1:
            evidence.append(f"{len(domains)} related lookalike domains")
        elif domains:
            evidence.append(f"Shared domain ({domains[0]})")
        if phones:
            evidence.append(f"{len(phones)} masked phone indicator(s)")
        if upis:
            evidence.append(f"{len(upis)} UPI indicator(s)")
        if not evidence:
            evidence.append("Similar scam phrasing & category")

        waves.append(
            {
                "wave_id": f"WAVE-{len(waves) + 1:02d}",
                "title": CATEGORY_LABELS.get(main_cat, "Suspected Scam Wave") if main_cat != "general" else "Suspicious Link / Pattern",
                "category": main_cat,
                "report_count": len(members),
                "avg_risk_score": avg_score,
                "status": "Suspected Wave" if len(members) >= 2 else "Monitoring",
                "confidence": confidence,
                "trend": trend,
                "recent_24h": recent_24h,
                "synthetic_count": synthetic_count,
                "real_count": real_count,
                "evidence_tags": evidence,
                "domains": domains,
                "phone_numbers": phones,
                "upi_ids": upis,
                "regions": regions,
                "channels": channels,
                "first_seen": first_seen.isoformat(),
                "latest_seen": last_seen.isoformat(),
                "reports": members,
            }
        )

    waves.sort(key=lambda w: (w["report_count"], w["recent_24h"], w["avg_risk_score"]), reverse=True)
    return waves


def build_wave_analytics(waves: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Build timeline counts and approximate India region aggregates (zero individual PII)."""
    day_counts: Dict[str, int] = defaultdict(int)
    region_counts: Dict[str, Dict[str, Any]] = {}
    cat_counts: Counter = Counter()

    for w in waves:
        cat_counts[w["title"]] += w["report_count"]
        for r in w["reports"]:
            day = _parse_ts(r.get("created_at", "")).strftime("%b %d")
            day_counts[day] += 1
            lat, lon, state = _match_region_coords(r.get("region", "India"))
            key = state
            if key not in region_counts:
                region_counts[key] = {"state": state, "lat": lat, "lon": lon, "count": 0}
            region_counts[key]["count"] += 1

    timeline = [{"date": k, "count": v} for k, v in sorted(day_counts.items())]
    regions = sorted(region_counts.values(), key=lambda x: x["count"], reverse=True)
    categories = [{"name": k, "count": v} for k, v in cat_counts.most_common()]
    return {"timeline": timeline, "regions": regions, "categories": categories}


def find_matching_wave_count(
    message: str, category: str, domain: str, reports: List[Dict[str, Any]]
) -> Dict[str, Any]:
    for w in detect_scam_waves(reports):
        if (category and category != "general" and w["category"] == category) or (domain and domain in w["domains"]):
            return {
                "wave_id": w["wave_id"],
                "title": w["title"],
                "report_count": w["report_count"],
                "regions": w["regions"],
                "trend": w["trend"],
            }
    return {"wave_id": None, "title": "", "report_count": 0, "regions": [], "trend": "Stable"}

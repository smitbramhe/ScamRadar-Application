import hashlib
import ipaddress
import os
import re
import socket
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import httpx

SUSPICIOUS_TLDS = {
    ".xyz", ".top", ".click", ".online", ".site", ".icu", ".info",
    ".vip", ".live", ".loan", ".buzz", ".shop", ".club", ".win", ".zip",
}
TRUSTED_DOMAINS = {
    "sbi.co.in", "onlinesbi.sbi", "hdfcbank.com", "icicibank.com",
    "axisbank.com", "kotak.com", "pnbindia.in", "paytm.com", "phonepe.com",
    "pay.google.com", "google.com", "amazon.in", "flipkart.com",
    "irctc.co.in", "epfindia.gov.in", "digilocker.gov.in", "mahadiscom.in",
    "cybercrime.gov.in", "sancharsaathi.gov.in", "npci.org.in", "uidai.gov.in",
    "incometax.gov.in", "indiapost.gov.in", "bescom.karnataka.gov.in",
    "bsesdelhi.com", "bescom.co.in",
}
BRAND_KEYWORDS = (
    "sbi", "yono", "hdfc", "icici", "axis", "kotak", "pnb", "bob",
    "paytm", "phonepe", "gpay", "upi", "amazon", "flipkart", "irctc",
    "bescom", "msedcl", "bses", "tatapower", "adani", "indiapost",
    "bluedart", "dtdc", "netflix", "jio", "airtel", "cyber", "kyc",
    "fastag", "cibil", "itax",
)
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "cutt.ly", "rb.gy", "is.gd"}
URGENCY_WORDS = ("verify", "update", "kyc", "urgent", "blocked", "claim", "win", "refund", "fine", "pay")
KNOWN_BLACKLIST = (
    "sbi-kyc", "sbi-yono-kyc", "hdfc-pan-verify", "icici-kyc",
    "bescom-quickpay", "msedcl-bill", "power-bill-verify",
    "bses-quickupdate", "upi-cashback-win", "cyber-cell-fine",
    "wfh-income-fast", "indiapost-reschedule", "paytm-kyc",
)

OFFLINE_PROFILES = (
    {"country": "Russia", "region": "Moscow", "city": "Moscow", "lat": 55.7558, "lon": 37.6173, "isp": "Hosting Provider (simulated offline)", "asn": "AS49453", "tz": "Europe/Moscow"},
    {"country": "Netherlands", "region": "North Holland", "city": "Amsterdam", "lat": 52.3676, "lon": 4.9041, "isp": "Hosting Provider (simulated offline)", "asn": "AS204957", "tz": "Europe/Amsterdam"},
    {"country": "Singapore", "region": "Central Singapore", "city": "Singapore", "lat": 1.3521, "lon": 103.8198, "isp": "Hosting Provider (simulated offline)", "asn": "AS138915", "tz": "Asia/Singapore"},
    {"country": "United States", "region": "California", "city": "San Jose", "lat": 37.3382, "lon": -121.8863, "isp": "Hosting Provider (simulated offline)", "asn": "AS396982", "tz": "America/Los_Angeles"},
)


def normalize_url(raw: str) -> str:
    s = (raw or "").strip()
    return f"http://{s}" if s and not re.match(r"^https?://", s, re.I) else s


def extract_domain_parts(url: str) -> Dict[str, Any]:
    norm = normalize_url(url)
    p = urlparse(norm)
    host = (p.hostname or "").lower().removeprefix("www.")
    return {
        "normalized": norm,
        "host": host,
        "tld": f".{host.rsplit('.', 1)[-1]}" if "." in host else "",
        "path": p.path or "",
        "scheme": p.scheme.lower(),
        "is_https": p.scheme.lower() == "https",
        "is_ip": bool(re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host)),
        "is_punycode": "xn--" in host,
    }


def _is_private_or_reserved(host: str, ip: Optional[str]) -> bool:
    """SSRF guard: block loopback, private LAN, link-local, metadata, and reserved IPs."""
    if host in {"localhost", "0.0.0.0", "::1"} or host.endswith(".local"):
        return True
    if not ip:
        return False
    try:
        addr = ipaddress.ip_address(ip)
        return addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved or addr.is_multicast
    except ValueError:
        return True


KNOWN_CLOUD_ASNS = {
    "AS16509": "Amazon Web Services / Cloud CDN",
    "AS14618": "Amazon Web Services",
    "AS13335": "Cloudflare CDN",
    "AS15169": "Google Cloud",
    "AS8075": "Microsoft Azure",
    "AS20940": "Akamai CDN",
    "AS54113": "Fastly CDN",
}


def _lookup_host(host: str) -> Dict[str, Any]:
    ip, geo, mode = None, {}, "unknown"
    try:
        ip = socket.gethostbyname(host)
        mode = "live_dns"
    except OSError:
        return {"ip": None, "geo": {}, "mode": "unavailable"}

    if _is_private_or_reserved(host, ip):
        return {"ip": ip, "geo": {}, "mode": "blocked_internal"}

    try:
        r = httpx.get(
            f"http://ip-api.com/json/{ip}",
            params={"fields": "status,country,regionName,city,lat,lon,timezone,isp,org,as,proxy,hosting"},
            timeout=2.5,
        )
        if r.status_code == 200 and r.json().get("status") == "success":
            geo, mode = r.json(), "live_ip_intel"
    except Exception:
        pass

    if not geo:
        try:
            r2 = httpx.get(f"https://ipwho.is/{ip}", timeout=2.5)
            if r2.status_code == 200 and r2.json().get("success"):
                d = r2.json()
                conn = d.get("connection") or {}
                geo = {
                    "country": d.get("country", "Unknown"),
                    "regionName": d.get("region", "Unknown"),
                    "city": d.get("city", "Unknown"),
                    "lat": d.get("latitude", 20.5937),
                    "lon": d.get("longitude", 78.9629),
                    "timezone": (d.get("timezone") or {}).get("id", "UTC"),
                    "isp": conn.get("isp") or conn.get("org") or "Unknown ISP",
                    "as": f"AS{conn.get('asn')}" if conn.get("asn") else "Unknown",
                    "proxy": False,
                    "hosting": conn.get("type") == "hosting",
                }
                mode = "live_ip_intel"
        except Exception:
            pass
    return {"ip": ip, "geo": geo, "mode": mode}


MULTI_PART_TLDS = {"co.in", "org.in", "net.in", "ac.in", "gov.in", "nic.in", "co.uk", "org.uk"}


def _registrable_domain(host: str) -> str:
    labels = host.strip(".").split(".")
    if len(labels) <= 2:
        return host
    if ".".join(labels[-2:]) in MULTI_PART_TLDS and len(labels) >= 3:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:])


def _format_age(iso_date: str) -> str:
    try:
        created = datetime.fromisoformat(iso_date.replace("Z", "+00:00"))
        days = max(0, (datetime.now(timezone.utc) - created).days)
        since = created.strftime("%b %Y")
        if days >= 365:
            yrs = days // 365
            return f"{yrs} year{'s' if yrs != 1 else ''} (since {since})"
        if days >= 30:
            mos = days // 30
            return f"{mos} month{'s' if mos != 1 else ''} (since {since})"
        return f"{days} day{'s' if days != 1 else ''} (since {created.strftime('%d %b %Y')})"
    except Exception:
        return "Unknown"


def _extract_vcard_field(vcard_entries: list, field_name: str) -> str:
    for entry in vcard_entries or []:
        if isinstance(entry, list) and len(entry) >= 4 and entry[0] == field_name:
            return str(entry[3]).strip()
    return ""


def _lookup_rdap(host: str) -> Dict[str, str]:
    """Fetch real domain registration date, registrar, and abuse email via official RDAP."""
    root = _registrable_domain(host)
    if not root or "." not in root:
        return {"status": "unknown", "age": "Unknown", "created": "", "registrar": "Unknown", "abuse_email": "Unavailable"}

    endpoints = [f"https://rdap.org/domain/{root}"]
    if root.endswith(".me"):
        endpoints.insert(0, f"https://rdap.identitydigital.services/rdap/domain/{root}")
    elif root.endswith(".in"):
        endpoints.insert(0, f"https://rdap.nixiregistry.in/rdap/domain/{root}")

    for url in endpoints:
        try:
            r = httpx.get(url, timeout=4.0, follow_redirects=True)
            if r.status_code != 200:
                continue
            d = r.json()
            created = ""
            for ev in d.get("events") or []:
                if ev.get("eventAction") == "registration" and ev.get("eventDate"):
                    created = ev["eventDate"]
                    break

            registrar = "Unknown"
            abuse_email = "Unavailable"
            for ent in d.get("entities") or []:
                roles = ent.get("roles") or []
                if "registrar" in roles:
                    vcard = (ent.get("vcardArray") or [None, []])[1]
                    name = _extract_vcard_field(vcard, "fn")
                    if name:
                        registrar = name
                    for sub in ent.get("entities") or []:
                        if "abuse" in (sub.get("roles") or []):
                            sub_vcard = (sub.get("vcardArray") or [None, []])[1]
                            email = _extract_vcard_field(sub_vcard, "email")
                            if email:
                                abuse_email = email
            if created or registrar != "Unknown":
                return {
                    "status": "checked",
                    "age": _format_age(created) if created else "Unknown",
                    "created": created[:10] if created else "",
                    "registrar": registrar,
                    "abuse_email": abuse_email,
                }
        except Exception:
            continue

    return {"status": "unavailable", "age": "Unknown (RDAP unavailable)", "created": "", "registrar": "Unknown", "abuse_email": "Unavailable"}


def _check_safe_browsing(url: str) -> Dict[str, str]:
    """Optional Google Safe Browsing v4 check when GOOGLE_SAFE_BROWSING_KEY is configured."""
    key = os.environ.get("GOOGLE_SAFE_BROWSING_KEY", "").strip()
    if not key:
        return {"service": "Google Safe Browsing", "status": "unavailable", "detail": "API key not configured"}
    try:
        body = {
            "client": {"clientId": "scamradar", "clientVersion": "1.0.0"},
            "threatInfo": {
                "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                "platformTypes": ["ANY_PLATFORM"],
                "threatEntryTypes": ["URL"],
                "threatEntries": [{"url": url}],
            },
        }
        r = httpx.post(
            f"https://safebrowsing.googleapis.com/v4/threatMatches:find?key={key}",
            json=body,
            timeout=3.0,
        )
        if r.status_code == 200:
            matches = r.json().get("matches") or []
            if matches:
                return {"service": "Google Safe Browsing", "status": "flagged", "detail": matches[0].get("threatType", "Unsafe")}
            return {"service": "Google Safe Browsing", "status": "clean", "detail": "No threat match found"}
        return {"service": "Google Safe Browsing", "status": "unavailable", "detail": f"HTTP {r.status_code}"}
    except Exception:
        return {"service": "Google Safe Browsing", "status": "unavailable", "detail": "Network timeout"}


def _check_redirects_safely(url: str, host: str, ip: Optional[str]) -> Dict[str, Any]:
    """Inspect redirect chain without ever following redirects into private/internal networks."""
    if _is_private_or_reserved(host, ip) or not ip:
        return {"status": "unavailable", "hops": [], "final_url": url}
    hops: List[str] = []
    curr = url
    try:
        with httpx.Client(timeout=2.5, follow_redirects=False) as client:
            for _ in range(3):
                r = client.head(curr)
                loc = r.headers.get("location")
                if not loc or r.status_code not in (301, 302, 303, 307, 308):
                    break
                next_parts = extract_domain_parts(loc)
                if not next_parts["host"] or next_parts["scheme"] not in ("http", "https"):
                    break
                try:
                    next_ip = socket.gethostbyname(next_parts["host"])
                except OSError:
                    break
                if _is_private_or_reserved(next_parts["host"], next_ip):
                    hops.append("Blocked redirect to internal network")
                    break
                hops.append(next_parts["host"])
                curr = next_parts["normalized"]
        return {"status": "checked", "hops": hops, "final_url": curr}
    except Exception:
        return {"status": "unavailable", "hops": [], "final_url": url}


def analyze_url(raw_url: str) -> Dict[str, Any]:
    parts = extract_domain_parts(raw_url)
    host = parts["host"]
    if not host or parts["scheme"] not in ("http", "https"):
        return {"error": "Invalid URL. Enter an http or https website link."}

    lookup = _lookup_host(host)
    live_geo = lookup["geo"]
    is_local = lookup["mode"] == "blocked_internal" or _is_private_or_reserved(host, lookup["ip"])
    is_trusted = any(host == td or host.endswith("." + td) for td in TRUSTED_DOMAINS)
    is_blacklisted = not is_local and any(p in host for p in KNOWN_BLACKLIST)
    is_bad_tld = not is_local and parts["tld"] in SUSPICIOUS_TLDS
    is_lookalike = not is_trusted and not is_local and any(b in host for b in BRAND_KEYWORDS)
    uses_http = not parts["is_https"]
    is_shortener = host in SHORTENERS

    gsb = _check_safe_browsing(parts["normalized"]) if not is_local else {"service": "Google Safe Browsing", "status": "unavailable", "detail": "Skipped for local address"}
    redirects = _check_redirects_safely(parts["normalized"], host, lookup["ip"]) if not is_local else {"status": "unavailable", "hops": [], "final_url": parts["normalized"]}
    rdap = _lookup_rdap(host) if (not is_local and not parts["is_ip"]) else {"status": "unavailable", "age": "Not applicable", "created": "", "registrar": "Local / IP", "abuse_email": "Unavailable"}

    score, signals = 8, []
    if is_local:
        score = 0
        signals.append("Local or private network address — external server checks blocked for security.")
    elif is_trusted:
        score = 6
        signals.append("Matches a known official Indian bank, government, or trusted domain.")
    else:
        checks = [
            (gsb["status"] == "flagged", 65, f"Flagged by Google Safe Browsing ({gsb['detail']})."),
            (is_blacklisted, 48, "Matches a known scam link pattern from demo/reported complaints."),
            (is_bad_tld, 20, f"Uses a domain ending ({parts['tld']}) frequently abused in phishing links."),
            (is_lookalike, 26, "Contains a well-known brand or banking keyword on an unofficial domain."),
            (parts["is_punycode"], 28, "Uses punycode characters that can imitate a real website name."),
            (host.count("-") >= 2, 10, "Contains multiple hyphens, a common trick in lookalike links."),
            (any(w in (host + parts["path"]).lower() for w in URGENCY_WORDS), 12, "Contains urgency/action keywords (verify, kyc, update, win, pay)."),
            (uses_http, 8, "Uses unencrypted HTTP instead of HTTPS."),
            (parts["is_ip"], 30, "Uses a raw IP address instead of a standard domain name."),
            (is_shortener, 18, "Uses a link shortener that hides the final destination."),
            (len(redirects["hops"]) >= 2, 12, f"Redirects across multiple domains ({' -> '.join(redirects['hops'])})."),
        ]
        for hit, pts, msg in checks:
            if hit:
                score += pts
                signals.append(msg)

    score = max(0, min(100, score))
    if is_local:
        risk_level, rec = "Low Risk", "This is a local/private address on your own device or Wi-Fi network."
    elif score >= 70:
        risk_level, rec = "High Risk", "Do NOT open this link or enter OTP, PIN, or banking details. Report it at cybercrime.gov.in or call 1930."
    elif score >= 35:
        risk_level, rec = "Suspicious", "Verify independently inside the official bank or company app before clicking."
    else:
        risk_level, rec = "Low Risk", "No strong scam indicators found. Still avoid sharing OTPs, passwords, or UPI PINs."

    digest = hashlib.sha256(host.encode("utf-8")).digest()
    ip = lookup["ip"] or ("127.0.0.1" if is_local else "Unavailable")
    mode = "local_network" if is_local else lookup["mode"]

    is_cloud_cdn = False
    if is_local:
        info = {"country": "Local Device", "region": "Private Network", "city": "This Computer", "lat": 20.5937, "lon": 78.9629, "isp": "Localhost / Private LAN", "asn": "LOCAL", "tz": "Local System Time", "proxy": False, "hosting": False}
    elif live_geo:
        asn_code = (live_geo.get("as") or "Unknown").split(" ")[0]
        is_cloud_cdn = asn_code in KNOWN_CLOUD_ASNS
        isp_name = KNOWN_CLOUD_ASNS.get(asn_code) or live_geo.get("isp") or live_geo.get("org") or "Unknown ISP"
        info = {
            "country": live_geo.get("country", "Unknown"), "region": live_geo.get("regionName", "Unknown"),
            "city": live_geo.get("city", "Unknown"), "lat": live_geo.get("lat", 20.5937), "lon": live_geo.get("lon", 78.9629),
            "isp": isp_name, "asn": asn_code, "tz": live_geo.get("timezone", "UTC"),
            # Do not label major cloud/CDN networks (AWS, Cloudflare, Google, Azure) as anonymous proxies
            "proxy": False if is_cloud_cdn else bool(live_geo.get("proxy")),
            "hosting": bool(live_geo.get("hosting")),
        }
    elif is_trusted:
        info = {"country": "India / Global CDN", "region": "Verified", "city": "Official Host", "lat": 19.0760, "lon": 72.8777, "isp": "Official Organization", "asn": "VERIFIED", "tz": "Asia/Kolkata", "proxy": False, "hosting": False}
    else:
        info = {"country": "Unknown", "region": "Unavailable", "city": "Unavailable", "lat": 20.5937, "lon": 78.9629, "isp": "Lookup unavailable", "asn": "Unknown", "tz": "Unknown", "proxy": False, "hosting": False}

    domain_age = rdap["age"] if rdap["status"] == "checked" else ("5+ years (established)" if is_trusted else rdap["age"])

    check_statuses = [
        {"name": "URL Structure & Impersonation", "status": "checked"},
        {"name": "DNS & Server IP", "status": "checked" if lookup["ip"] else "unavailable"},
        {"name": "Hosting Geo Lookup", "status": "checked" if live_geo else ("checked" if is_local else "unavailable")},
        {"name": "Redirect Inspection", "status": redirects["status"]},
        {"name": "Google Safe Browsing", "status": gsb["status"], "detail": gsb["detail"]},
        {"name": "RDAP Domain Age", "status": rdap["status"], "detail": rdap["registrar"]},
    ]

    note = (
        "Local/private network address detected. Internal requests are blocked for security."
        if is_local
        else f"Shared cloud/CDN server ({info['isp']}). City-level location varies across IP databases and does not show the website owner's real city."
        if is_cloud_cdn
        else "Live DNS and server lookup completed. Hosting location reflects the server, not any person's address."
        if live_geo
        else "URL structure checks completed. Some external threat or hosting lookups are currently unavailable."
    )

    return {
        "url": parts["normalized"], "domain": host, "ip_address": ip,
        "risk_score": score, "risk_level": risk_level, "data_source": mode,
        "note": note,
        "check_statuses": check_statuses,
        "redirects": redirects,
        "threat_intel": gsb,
        "risk_summary": {
            "vpn_proxy": info["proxy"], "tor_node": False,
            "hosting_datacenter": info["hosting"], "known_attacker": is_blacklisted or gsb["status"] == "flagged",
            "spam_source": is_blacklisted or (is_lookalike and is_bad_tld),
            "abuse_confidence": "High" if score >= 70 else ("Medium" if score >= 35 else "Low"),
        },
        "geo_location": {"country": info["country"], "region": info["region"], "city": info["city"], "latitude": info["lat"], "longitude": info["lon"]},
        "risk_indicators": [
            {"label": "Anonymous / Proxy IP", "level": "Cloud / CDN" if is_cloud_cdn else ("High" if info["proxy"] else ("Unknown" if not live_geo and not is_local and not is_trusted else "Low"))},
            {"label": "Threat Match", "level": "Listed" if (is_blacklisted or gsb["status"] == "flagged") else ("Unavailable" if gsb["status"] == "unavailable" else "Clean")},
            {"label": "Brand Lookalike", "level": "High" if is_lookalike else "Low"},
            {"label": "Domain Ending", "level": "High" if is_bad_tld else "Low"},
            {"label": "HTTPS Security", "level": "Medium" if uses_http else "Low"},
            {"label": "Redirect Hops", "level": "High" if len(redirects["hops"]) >= 2 else ("Unavailable" if redirects["status"] == "unavailable" else "Low")},
        ],
        "details": {
            "ip_address": ip, "asn": info["asn"], "isp": info["isp"],
            "connection_type": "Data Center" if info["hosting"] else "Standard / Unknown",
            "usage_type": "Hosting" if info["hosting"] else "Commercial / Unknown",
            "domain": host, "time_zone": info["tz"],
            "local_time": datetime.now(timezone.utc).strftime("%b %d, %Y %H:%M UTC"),
            "domain_age": domain_age, "last_seen": "Just now",
            "registered_on": rdap["created"] or "Unknown",
            "registrar": rdap["registrar"],
            "abuse_email": rdap["abuse_email"],
        },
        "signals": signals or ["No major scam indicators detected in the link structure."],
        "recommendation": rec,
    }

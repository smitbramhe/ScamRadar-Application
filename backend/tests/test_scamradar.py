import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.classifier import analyze_message
from app.database import add_vault_item, delete_vault_item, init_db, list_vault_items
from app.security import redact_pii, sanitize_text
from app.upi_directory import inspect_upi_or_qr, search_official_directory
from app.url_intel import analyze_url
from app.wave_engine import detect_scam_waves


class TestScamRadar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        init_db()

    def test_electricity_scam_detected(self):
        r = analyze_message(
            "BESCOM Alert: Your electricity power will be disconnected tonight at 9:30 PM. Call officer 9823456712 immediately."
        )
        self.assertEqual(r["risk_level"], "high")
        self.assertGreaterEqual(r["risk_score"], 70)
        self.assertEqual(r["category"], "electricity_bill")
        self.assertTrue(len(r["highlights"]) > 0)
        self.assertTrue(len(r["next_steps"]) > 0)

    def test_genuine_bank_otp_not_flagged(self):
        r = analyze_message(
            "654321 is your OTP for SBI NetBanking login. Do not share this OTP with anyone. Valid for 10 minutes."
        )
        self.assertEqual(r["risk_level"], "safe")
        self.assertLess(r["risk_score"], 35)
        self.assertNotIn("Scam", r["category_label"])

    def test_ordinary_urgent_work_text_not_flagged(self):
        r = analyze_message("Urgent: Team meeting moved to 3 PM today in room 204.")
        self.assertEqual(r["risk_level"], "safe")

    def test_upi_qr_refund_scam_flagged(self):
        r = inspect_upi_or_qr("upi://pay?pa=cashback-refund@ybl&pn=Reward&am=4999&tn=Receive%20Cashback")
        self.assertTrue(r["is_payment_request"])
        self.assertEqual(r["risk_level"], "High Risk")
        self.assertIn("SENDING", r["pin_warning"])

    def test_ssrf_blocks_internal_urls(self):
        for target in ("http://localhost:3000", "http://127.0.0.1:8000", "http://169.254.169.254/latest/meta-data/"):
            r = analyze_url(target)
            self.assertEqual(r["data_source"], "local_network")
            self.assertEqual(r["risk_score"], 0)

    def test_trusted_domain_safe(self):
        r = analyze_url("https://aistudio.google.com/api-keys")
        self.assertEqual(r["risk_level"], "Low Risk")
        self.assertLess(r["risk_score"], 30)

    def test_pii_redaction(self):
        raw = "OTP 123456 Aadhaar 1234 5678 9012 PAN ABCDE1234F phone 9876543210 email test@example.com"
        red = redact_pii(raw)
        self.assertNotIn("123456", red)
        self.assertNotIn("1234 5678 9012", red)
        self.assertNotIn("ABCDE1234F", red)
        self.assertNotIn("9876543210", red)
        self.assertNotIn("test@example.com", red)

    def test_sanitize_truncates(self):
        self.assertEqual(len(sanitize_text("a" * 5000, 100)), 100)

    def test_scam_wave_clustering_separates_categories(self):
        sample = [
            {"id": 1, "message": "Electricity power disconnected tonight call 9823456712", "domain": "power1.xyz", "phone_numbers": ["9823456712"], "upi_ids": [], "indicator_hashes": ["p1"], "category": "electricity_bill", "risk_level": "high", "risk_score": 90, "region": "Pune", "channel": "SMS", "is_synthetic": True, "created_at": "2026-12-27T10:00:00+00:00"},
            {"id": 2, "message": "Electricity meter cut tonight call officer 9823456712", "domain": "power2.top", "phone_numbers": ["9823456712"], "upi_ids": [], "indicator_hashes": ["p1"], "category": "electricity_bill", "risk_level": "high", "risk_score": 88, "region": "Mumbai", "channel": "SMS", "is_synthetic": True, "created_at": "2026-12-27T12:00:00+00:00"},
            {"id": 3, "message": "Mumbai Crime Branch digital arrest transfer bail", "domain": "", "phone_numbers": [], "upi_ids": [], "indicator_hashes": [], "category": "digital_arrest", "risk_level": "high", "risk_score": 95, "region": "Jaipur", "channel": "Call", "is_synthetic": True, "created_at": "2026-12-27T13:00:00+00:00"},
        ]
        waves = detect_scam_waves(sample)
        self.assertEqual(len(waves), 2)
        self.assertEqual(waves[0]["report_count"], 2)
        self.assertEqual(waves[0]["status"], "Suspected Wave")

    def test_official_directory_lookup(self):
        hits = search_official_directory("sbi")
        self.assertTrue(any("State Bank" in h["name"] for h in hits))

    def test_vault_crud(self):
        created = add_vault_item({"title": "Test Case", "text": "My OTP is 998877", "risk_level": "high", "risk_score": 80})
        self.assertNotIn("998877", created["redacted_text"])
        items = list_vault_items()
        self.assertTrue(any(i["id"] == created["id"] for i in items))
        self.assertTrue(delete_vault_item(created["id"]))


if __name__ == "__main__":
    unittest.main()

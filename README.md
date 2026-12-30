# ScamRadar — Catching Scam Waves Before They Spread

**Live Link:** https://scamradar-application-bfpz.onrender.com

## Problem
Every day in India, people receive fake KYC alerts, electricity-bill threats, UPI/QR tricks, and digital-arrest calls. Existing checkers inspect only one message or link at a time and miss how the same scam spreads to hundreds of families.

## Who Faces It
Everyday smartphone users, parents, senior citizens, students, and small shopkeepers using SMS, WhatsApp, and UPI.

## Solution
**ScamRadar** checks messages, screenshots (OCR), suspicious links, and UPI QR codes — and connects similar reports together to spot spreading **Scam Waves** early.

### Key Features
* **Scam Scanner (`/`):** Risk score (0–100), highlighted red flags, confidence level, English/Hindi/Hinglish explanations & read-aloud.
* **URL & QR Checker (`/dashboard`):** Safe link inspection, live domain age/registrar/abuse contact (RDAP), UPI QR decoding (no payment initiated), and Official Helpline Directory.
* **Live Scam Waves (`/waves`):** Groups related complaints privately, timeline chart, and approximate India region map.
* **Family Shield (`/family`):** Redacted WhatsApp warning cards in 10 Indian languages and opt-in scam alerts.
* **Emergency Help (`/report`):** Direct **1930**, `cybercrime.gov.in`, and **Chakshu** guidance with a copy-ready complaint summary.
* **Report History (`/vault`):** Saved scans with automatic personal-data masking, JSON/PDF export, and delete controls.
* **Ask AI Chatbot:** Voice & text assistant in English, Hindi, and Hinglish.

## Accuracy & Privacy
* Trained on **5,668 labeled messages** (5,574 real UCI SMS + 94 Indian scam/bank examples): **98.5% accuracy**, **94.6% F1 score**, **0.51% false-positive rate**.
* Masks OTPs, PAN, Aadhaar, emails, and phone digits before saving; protects URL checks against internal networks.
* `11 / 11` automated unit tests passing.

## Tech Stack
* **Frontend:** Next.js 15, React 19, TypeScript, Tailwind CSS, `tesseract.js`, `jsqr`
* **Backend:** Python 3.13, FastAPI, SQLite, `scikit-learn`
* **Services:** ICANN RDAP, `ip-api.com` / `ipwho.is`, Google Gemini API

## Run Locally
```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev
```
Set `GEMINI_API_KEY` in `backend/.env` (optional: `GOOGLE_SAFE_BROWSING_KEY`).

## Emergency Disclaimer
ScamRadar assists users and does not guarantee any message is safe. Never share OTPs or UPI PINs. If defrauded, call **1930** or visit **https://cybercrime.gov.in/**.

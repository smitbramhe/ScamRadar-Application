# ScamRadar — Catching Scam Waves Before They Spread

A scam detection, link/QR safety checker, and community early-warning web application built for Indian users.

## Architecture
- **Frontend (`frontend/`)**: Next.js 15 (App Router) + Tailwind CSS + Lucide icons + browser-side OCR (`tesseract.js`) + QR decoding (`jsqr`).
- **Backend (`backend/`)**: FastAPI + SQLite + `scikit-learn` TF-IDF/Logistic Regression classifier + SSRF-safe URL checker + Scam DNA clustering engine.

## Pages
| Route | Feature |
| :--- | :--- |
| `/` | **Scam Scanner** — SMS/WhatsApp/email check, drag-and-drop screenshot OCR with review, highlighted red flags, risk score & separate confidence, Hindi/English/Hinglish explanations & read-aloud, voluntary redacted community sharing, Emergency CTA. |
| `/dashboard` | **URL & QR Checker** — Safe link inspection (structure, redirects, DNS/IP hosting, optional Google Safe Browsing), QR image decoding & UPI ID checker (never initiates payment), and Official Channel Verification Directory. |
| `/waves` | **Scam Waves** — Scam DNA clustering across related reports, timeline chart, approximate India regional map, category/time filters, and clear **Real vs. Synthetic Demo** labeling. |
| `/family` | **Family Shield** — Consent-based WhatsApp warning cards in 10 Indian languages and personalized opt-in scam alerts. |
| `/report` | **Emergency Help** — Prominent **1930** call action, `cybercrime.gov.in`, **Chakshu** (`sancharsaathi.gov.in/sfc/`), live-verified complaint summary (editable description), print/PDF export, and multilingual Family Warning Card. |
| `/vault` | **Report History (Evidence Vault)** — PII-redacted saved scans, JSON/PDF export, and deletion controls. |

## Environment Variables (`backend/.env`)
```env
GEMINI_API_KEY=your_key_here
GOOGLE_SAFE_BROWSING_KEY=optional_key_here
```
- `GEMINI_API_KEY` powers the floating voice chatbot (`English`, `Hindi`, `Hinglish`) and multilingual warning card/summary generation.
- `GOOGLE_SAFE_BROWSING_KEY` is optional; when unset, the URL checker transparently marks Google Safe Browsing as `unavailable`.

## Setup & Run

### 1. Backend
```powershell
cd backend
python train_model.py
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. Run Automated Tests
```powershell
python -m unittest discover -s backend/tests -v
```

## Dataset & Data Transparency
- Classifier trained on **5,574 real public messages** from the **UCI SMS Spam Collection** plus **94 curated Indian scam/bank examples** (`5,668` total). Evaluated strictly on a 20% unseen test split (`1,134` messages) with zero train/test overlap.
- Starter records in **Scam Waves** are explicitly labeled as **Synthetic Demo** (`is_synthetic=1`) to demonstrate campaign clustering on first launch.

## Hackathon Demo Flow
1. Open `/` and drop a fake electricity bill screenshot (or click **Electricity Bill**).
2. Review the extracted text and click **Scan Message Now**.
3. Inspect highlighted urgency/phone red flags, risk score vs. confidence, and recommended next steps.
4. Switch explanation to **Hindi** and tap **Read Aloud**.
5. Open **Scam Waves** (`/waves`) to show the grouped suspected wave, timeline chart, and approximate India map.
6. Open **Family Shield** (`/family`) to generate a Hindi WhatsApp warning card.
7. Click **I Already Paid — Emergency Help** (`/report`) to view 1930 / `cybercrime.gov.in` / Chakshu guidance and export the complaint summary.
8. Scan **Genuine Bank OTP** on `/` to demonstrate careful false-positive handling.

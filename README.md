# BriefReady — From Unclear Requests to Clear Project Decisions

**Hackathon:** CodeCrafters | **Team:** Nexlink

BriefReady is an AI-powered Project Requirement Intelligence Platform that converts informal client requests (WhatsApp messages, emails, meeting notes) into structured, evidence-backed, and editable project briefs before development begins.

## Modules Implemented

1. **Database & Persistence (`backend/db.py`, `backend/models.py`)**
   - SQLite storage for projects, versioned client requests (for cross-update contradiction detection), AI analysis snapshots, and editable briefs with full deletion control.
2. **Security, PII & Prompt-Injection Guardrails (`backend/security.py`)**
   - Input validation & sanitization, pre-submission email/phone PII detection & optional redaction, and `<untrusted_client_request>` isolation boundaries against prompt injection.
3. **Six-Feature AI Intelligence Engine (`backend/ai_engine.py`, `backend/prompts.py`, `backend/llm_client.py`)**
   - Supports **Google Gemini API** (`GEMINI_API_KEY`) and **OpenAI API** (`OPENAI_API_KEY`), plus a deterministic **Heuristic Demo** fallback when no API key is configured.
   - Implements all 6 core features:
     1. Requirement Reality Checker
     2. Hidden Requirement Discovery Engine
     3. Client Intention Gap Detector
     4. Contradiction Detector (internal + cross-update)
     5. Requirement Impact Simulator
     6. Client Decision Prioritizer
4. **Flask REST API (`backend/app.py`, `backend/samples.py`)**
   - Health & mode check, PII scan, sample benchmarks, project CRUD, versioned analysis, interactive impact simulation, and brief updates.
5. **React + Tailwind CSS Dashboard (`frontend/`)**
   - Project sidebar & request history, PII-aware request input, 3-bucket requirement classifier (`Confirmed` / `Unclear` / `Missing`) with original-text evidence quotes, 6-feature Intelligence Hub, editable brief & deliverables checklist, Clipboard copy, and PDF download (`jspdf`).

## Setup & Running Locally

### 1. Configure Backend & API Key
Copy `backend/.env.example` to `backend/.env` and add either `GEMINI_API_KEY` or `OPENAI_API_KEY`:
```env
LLM_PROVIDER=auto
GEMINI_API_KEY=your_gemini_api_key_here
```

Start the Flask backend:
```powershell
.\backend\.venv\Scripts\python.exe backend\app.py
```
Backend runs at `http://127.0.0.1:5000`.

### 2. Start Frontend
```powershell
cd frontend
npm run dev
```
Frontend runs at `http://localhost:5173` (with `/api` proxied to `127.0.0.1:5000`).

### 3. Run Automated Tests
```powershell
.\backend\.venv\Scripts\python.exe -m pytest backend/tests -v
cd frontend; npm run build
```

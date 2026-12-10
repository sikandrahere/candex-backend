# Candex — Backend API & AI Automation Engine

> Multi-tenant AI job discovery, dynamic portal aggregation, HR contact extraction, and anti-hallucination ATS resume tailoring backend built with **Node.js (ESM)**, **Express**, **Apollo GraphQL**, **Socket.IO**, **MongoDB**, and **Redis / BullMQ**.
>
> **Live Frontend:** [https://ckndr-candex.vercel.app](https://ckndr-candex.vercel.app)

---

## Key Features

- **Multi-User Tenant Isolation & Security**
  - JWT access/refresh authentication (`bcryptjs` password hashing), Google OAuth support, password reset flow, and role-based access control (`user` / `admin`).
  - **AES-256-GCM Encrypted BYOK Vault** (`services/crypto/keyVault.js`) for storing per-user AI keys (Gemini, Groq, OpenAI) and custom job platform credentials.
  - Per-user daily AI quota evaluation with automatic 24-hour reset (`evaluateQuotaState`) while allowing unlimited calls for BYOK users.
- **Dynamic Pluggable Job Platform Adapters** (`services/platforms/`)
  - Add, configure, enable/disable, and dry-run test (`POST /api/v1/platforms/:id/test`) portals without redeploying:
    - **Free Public ATS Boards**: Greenhouse, Lever, Ashby
    - **Free Public Job Feeds**: Remotive, Arbeitnow, RemoteOK, HackerNews Jobs, RSS/Atom feeds
    - **API / Aggregator Adapters**: Adzuna, JSearch, SerpAPI, Apify (LinkedIn / Naukri / Indeed)
    - **Custom JSON Endpoints**: User-defined HTTP URLs with dynamic JSON response field mapping
- **Deduplicated Shared Job Pool & 2-Stage AI Pipeline**
  - `SHA-256` normalized job fingerprinting (`company + title + location`) prevents duplicate storage across portals, with a 45-day MongoDB TTL index.
  - **Stage 1 (Free Deterministic Filter)**: Role, experience range, work mode (`remote`/`hybrid`/`onsite`), salary, excluded keywords, and regex extraction of HR emails, phone numbers, and LinkedIn URLs.
  - **Stage 2 (Multi-Provider AI Router)**: Priority routing across User BYOK → Gemini → Groq → OpenAI for structured JD extraction, 0–100 match scoring, interview prep, and **anti-hallucination** resume tailoring.
- **Lightweight ATS Resume Parsing & Export**
  - Parses uploaded `.pdf` (`pdf-parse`) and `.docx` (`mammoth`) Master Resumes into structured JSON profiles.
  - Generates clean ATS-friendly **PDF** (`pdfkit` with `ats_classic`, `modern_minimal`, `executive` templates — zero headless Chrome RAM overhead) and **DOCX** (`docx`) exports.
  - Pluggable storage driver supporting **Local disk**, **Cloudinary** (`CLOUDINARY_URL`), and **AWS S3 / Cloudflare R2**.
- **Async Queues, Real-Time Sync & Alerts**
  - **BullMQ + Redis** (`job-scrape-queue`, `resume-tailor-queue`) tuned for free-tier Redis (`drainDelay: 30`) with graceful **in-process fallback** when Redis is offline.
  - **Node-Cron** 6-hour scheduled scans + **Socket.IO** live progress events (`scrape:progress`, `job:matched`, `resume:ready`).
  - **Telegram Bot** (long-polling for localhost + auto-registered webhook in production) and **Brevo HTTP API / SMTP** branded HTML email templates.

---

## Architecture

```mermaid
flowchart LR
    Client["Candex Frontend / Chrome Extension"] -->|"REST / GraphQL / Socket.IO"| API["Express + Apollo Server"]
    API -->|"Enqueue"| Redis[("Redis + BullMQ")]
    API <-->|"Mongoose"| Mongo[("MongoDB")]
    API <-->|"Resumes & PDFs"| Storage[("Cloudinary / S3 / Local")]
    Redis --> Workers["Scrape, Enrich & Resume Workers"]
    Workers -->|"Dynamic Adapters"| Portals["ATS Boards / RSS / APIs"]
    Workers -->|"BYOK / System"| AI["Gemini / Groq / OpenAI"]
    Workers -->|"Alerts"| Notify["Telegram Bot + Brevo Email + Socket.IO"]
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Runtime & Server** | Node.js (>=20, ESM), Express.js, Helmet, CORS, Express Rate Limit, Multer |
| **APIs & Real-Time** | REST (`/api/v1/*`), Apollo Server v4 (`/graphql`), Socket.IO |
| **Database & Queues** | MongoDB + Mongoose, Redis (`ioredis`) + BullMQ, `node-cron` |
| **AI Providers** | `@google/generative-ai` (Gemini), `openai` (OpenAI + Groq compatible) |
| **Docs & Scraping** | `pdf-parse`, `mammoth`, `pdfkit`, `docx`, `cheerio`, `rss-parser`, `axios` |
| **Storage & Alerts** | Cloudinary, AWS S3 SDK, Brevo HTTP API, Nodemailer, Telegram Bot API |
| **Logging & Tests** | Winston, built-in Node test runner (`node --test`) |

---

## Folder Structure

```text
job-hunter-backend/
├── config/          # env.js, database.js, redis.js, storage.js
├── controllers/v1/  # Modular controllers with centralized error forwarding
├── graphql/         # Apollo schema (typeDefs + resolvers)
├── logger/          # Winston console & file loggers
├── middlewares/     # JWT auth, rate limiters, Multer upload, globalErrorHandler
├── models/          # User, JobPlatform, SearchProfile, JobPosting, UserJobMatch, MasterResume, TailoredResume
├── routes/v1/       # Express route bindings (/auth, /platforms, /profiles, /jobs, /resumes, /tracker, /telegram, /analytics, /admin)
├── services/
│   ├── ai/          # aiRouter, jdExtractor, jobMatcher, resumeTailor, interviewPrep
│   ├── crypto/      # AES-256-GCM keyVault
│   ├── notifications/ # alertService, emailTemplates, telegramBotService
│   ├── platforms/   # baseAdapter, adapterRegistry, and 12+ portal adapters
│   └── resume/      # resumeParser, pdfGenerator, docxGenerator, atsScorer
├── tests/           # Unit tests (core.test.js)
├── utils/           # AppError, catchAsync
├── workers/         # BullMQ workers, pipelineService, queueManager
├── app.js
├── server.js
├── render.yaml
├── Dockerfile
└── docker-compose.yml
```

---

## API Overview

- **Health**: `GET /health`
- **GraphQL**: `POST /graphql` (`dashboardStats`, `jobMatches`, `updateTrackerStatus`)
- **REST (`/api/v1`)**:
  - `/auth` — `register`, `login`, `google`, `forgot-password`, `reset-password`, `refresh`, `me`, `settings`, `telegram-link-code`
  - `/platforms` — CRUD custom portals + `POST /:id/test` dry-run preview
  - `/profiles` — CRUD search rules + `POST /:id/run-now`
  - `/jobs` — paginated matched jobs feed + `POST /import-manual` (paste JD or URL)
  - `/resumes` — upload/manage Master Resumes, `POST /tailor`, update studio blocks, `POST /tailored/:id/interview-prep`, download `/pdf` & `/docx`
  - `/tracker` — update Kanban status/notes, generate AI outreach copy, `POST /:matchId/send-email`
  - `/telegram` — `POST /webhook`, `POST /test`
  - `/analytics` — `GET /overview`
  - `/admin` — user plans/suspensions, global platforms CRUD, queue retry

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```
   Key variables:
   - `MONGO_URI` — MongoDB Atlas or local MongoDB connection string
   - `REDIS_URL` — Upstash `rediss://...` or local Redis URL *(optional locally; falls back gracefully)*
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_MASTER_KEY`
   - `STORAGE_DRIVER` — `local` | `cloudinary` (`CLOUDINARY_URL`) | `s3`
   - `BREVO_API_KEY` & `SMTP_FROM` *(optional, for password reset & job alert emails)*
   - `TELEGRAM_BOT_TOKEN` *(optional, for instant Telegram alerts)*
   - `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENAI_API_KEY` *(optional if users supply BYOK keys in UI)*

3. **Run in development**
   ```bash
   npm run dev
   ```
   Server starts on `http://localhost:5000` (with in-process BullMQ workers when `RUN_WORKERS_IN_PROCESS=true`).

4. **Run standalone worker** *(optional when `RUN_WORKERS_IN_PROCESS=false`)*
   ```bash
   npm run worker
   ```

5. **Run unit tests**
   ```bash
   npm test
   ```

---

## Deployment

- **Render (`render.yaml`)**: Blueprint configured for single-service free deployment (`RUN_WORKERS_IN_PROCESS=true`, `TELEGRAM_POLLING=false`, `/health` check).
- **Docker Compose (`docker-compose.yml`)**: Runs separate `api`, `worker`, `mongo`, and `redis` containers for VPS / self-hosted deployments.

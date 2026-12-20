# Animini Backend — Automated Media Processing, AI Moderation & Crowdfunding Engine

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue?logo=typescript)
![Node.js](https://img.shields.io/badge/Node.js-20-green?logo=nodedotjs)
![FFmpeg](https://img.shields.io/badge/FFmpeg-Media_Pipeline-007808?logo=ffmpeg)
![BullMQ](https://img.shields.io/badge/BullMQ-Async_Queues-red?logo=redis)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791?logo=postgresql)
![Prisma](https://img.shields.io/badge/Prisma-6.12-2D3748?logo=prisma)
![OpenAI](https://img.shields.io/badge/OpenAI-Whisper_%2B_GPT--4o-412991?logo=openai)

## **Animini Backend** is a distributed media engineering and crowdfunding backend built for an animation & video platform. It combines an **automated FFmpeg media processing pipeline**, **multimodal AI content auditing (Whisper + GPT-4o Vision)**, a **context-aware streaming AI Video Editor**, real-time **Server-Sent Events (SSE)** via Redis Pub/Sub, and an ACID-compliant community-driven economic engine.

## 🎯 Core Media Engineering & AI Architecture

### 1. Automated FFmpeg Media Pipeline (`src/workers/moderation.ts`)

When a creator uploads a video to cloud storage, an asynchronous **BullMQ** worker picks up the job in an isolated sandbox (`/tmp/{videoId}`) and executes a multi-stage media pipeline:

- **Stream Ingestion:** Downloads the raw video asset via temporary signed URLs from Supabase Storage.
- **Audio Demuxing & Transcoding:** Uses `fluent-ffmpeg` to extract and transcode the audio track into a normalized `.mp3` stream for speech-to-text processing.
- **Keyframe Extraction:** Programmatically samples **10 representative keyframes** (`frame-%i.jpg`) across the video timeline for visual inspection.
- **Resource Hygiene & Fault Tolerance:** Implements exponential backoff retries (`attempts: 2`), automatic database status rollbacks (`MODERATION` → `DRAFT`) on failure, and guaranteed `/tmp` directory cleanup in `finally` blocks.

### 2. Multimodal AI Safety & Content Auditing

The extracted media artifacts are evaluated by a two-stage AI pipeline:

- **Audio Transcription (`whisper-1`):** Generates a full time-aligned text transcript from the demuxed `.mp3` stream.
- **Multimodal Vision & Policy Audit (`gpt-4o`):** Encodes the extracted keyframes to Base64 and passes them alongside the audio transcript into a structured system auditor (`src/prompts/video-auditor.txt`).
- **Structured JSON Output:** Enforces a strict JSON schema returning `isSafe` (boolean), `reason` (factual policy violation summary), `confidence` (0–1), and `tags` (array), stored directly in PostgreSQL (`Video.aiReport`) for moderation workflows.

### 3. Context-Aware Streaming AI Video Assistant (`src/services/chat-service.ts`)

- **Transcript-Grounded Context:** Injects the video's generated transcript directly into the LLM system prompt (`src/prompts/video-editor.txt`).
- **Real-Time Token Streaming:** Streams actionable creative feedback, script improvements, timestamps, and policy risk assessments back to the creator via chunked HTTP streaming (`stream: true`).
- **State-Aware Guardrails:** Gracefully handles pending states when a video is still undergoing FFmpeg/Whisper processing.

### 4. Distributed Event Bus & Real-Time SSE (`src/services/event-service.ts`)

- Uses **Redis Pub/Sub** (`internal_events` channel) to bridge decoupled background workers and stateless API instances.
- Pushes live media pipeline telemetry (`VIDEO_MODERATION_START`, `VIDEO_MODERATION_PROCESSING` with `media`/`ai` steps, `VIDEO_MODERATION_SUCCESS`) directly to the creator's browser via **Server-Sent Events (SSE)** with Nginx buffer-bypass headers (`X-Accel-Buffering: no`).

---

## ⚙️ System Architecture

    ┌─────────────┐    1. Signed Upload     ┌──────────────────┐
    │   Creator   │ ──────────────────────► │ Supabase Storage │
    └──────┬──────┘                         └────────┬─────────┘
           │ 2. Create Episode Metadata              │
           ▼                                         │ 4. Stream Video
    ┌─────────────┐    3. Enqueue Job       ┌────────▼─────────┐
    │  Express    │ ──────────────────────► │  BullMQ / Redis  │
    │  API Server │                         └────────┬─────────┘
    └──────▲──────┘                                  │
           │ 7. Redis Pub/Sub (SSE)         ┌────────▼─────────┐
           └────────────────────────────────┤ Moderation Worker│
                                            │  • FFmpeg Audio  │
                                            │  • FFmpeg Frames │
                                            │  • Whisper STT   │
                                            │  • GPT-4o Vision │
                                            └────────┬─────────┘
                                                     │ 6. Persist Report
                                                     ▼
                                            ┌──────────────────┐
                                            │  PostgreSQL 15   │
                                            └──────────────────┘

---

## 🛡️ Additional Platform Subsystems

- **Atomic Financial & Crowdfunding Engine (`src/services/transaction-service.ts`):** Uses per-user in-memory promise chaining combined with PostgreSQL `Serializable` transaction isolation to prevent race conditions during concurrent voting, pool finalization, and YooKassa payment webhooks.
- **Gamified Reputation & Peer-Review Protocol (`src/services/interaction-service.ts`):** Implements community-driven positive/negative reviews, dynamic attack/defense reputation modifiers, soft-cap scaling, automated daily reputation decay (`node-cron`), and tiered/genesis badge progression.
- **Multi-Layer Security & Protocol Limits:** JWT access/refresh token rotation, email verification enforcement, Docker-aware rate limiting (`express-rate-limit`), Zod schema validation, and dynamic global protocol limits (`maxSeries`, `maxEpisodes`, `maxVideoSize`).

---

## 🛠️ Tech Stack

- **Runtime & Language:** Node.js 20, TypeScript 5.9, Express 5
- **Media Processing:** FFmpeg, `fluent-ffmpeg`
- **AI & ML Integration:** OpenAI API (`whisper-1`, `gpt-4o` Vision & Streaming)
- **Queues & Real-Time:** BullMQ, Redis 7 (`ioredis` Pub/Sub), Server-Sent Events (SSE)
- **Database & Storage:** PostgreSQL 15, Prisma ORM 6.12, Supabase Storage (Signed URLs)
- **Payments & Email:** YooKassa API, Resend, Nodemailer
- **Testing & Quality:** Jest, `ts-jest`, Husky, `lint-staged`, Prettier, Pino Logger

---

## 📂 Project Structure

    ├── prisma/
    │   └── schema.prisma             # Relational schema (Users, Series, Videos, Reviews, Transactions)
    ├── src/
    │   ├── controllers/              # HTTP request handlers
    │   ├── middleware/               # Auth, RBAC, Rate Limiters, Protocol Limits
    │   ├── prompts/                  # System prompts for AI Auditor & AI Video Editor
    │   ├── routes/                   # REST & SSE API endpoints
    │   ├── services/                 # Core business logic (Video, Chat, Wallet, Storage, Events)
    │   ├── tests/                    # Unit & high-load concurrency stress tests
    │   ├── types/                    # TypeScript interfaces & economy configs
    │   ├── utils/                    # Zod schemas, JWT/bcrypt helpers
    │   ├── workers/
    │   │   ├── moderation.ts         # BullMQ worker: FFmpeg pipeline + Whisper + GPT-4o
    │   │   ├── queue.ts              # BullMQ queue configuration & retry policies
    │   │   ├── reputation-worker.ts  # Daily cron job for inactivity reputation decay
    │   │   └── transaction-worker.ts # Cron job for payment sync & stale order cleanup
    │   └── server.ts                 # API server entry point
    ├── Dockerfile                    # Multi-role image (API & Worker with FFmpeg)
    └── docker-compose.yml            # Full stack orchestration (API, Worker, Postgres, Redis)

---

## 🚀 Getting Started

### Prerequisites

- **Docker** & **Docker Compose** (recommended, includes FFmpeg pre-installed in the container)
- Or locally: **Node.js 20+**, **PostgreSQL 15+**, **Redis 7+**, and **FFmpeg** installed in your system `PATH`

### 1. Environment Configuration

Copy the example environment file and populate your credentials:

    cp .env.example .env

Key environment variables:

    NODE_ENV=development
    PORT=5000
    DATABASE_URL=postgresql://user:password@postgres:5432/animinidb
    DIRECT_URL=postgresql://user:password@postgres:5432/animinidb
    REDIS_URL=redis://redis:6379
    JWT_ACCESS_SECRET=your_access_secret
    JWT_REFRESH_SECRET=your_refresh_secret
    SUPABASE_URL=https://supabase.co
    SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
    OPENAI_API_KEY=sk-...
    OPENAI_BASE_URL=https://openai.com

### 2. Run with Docker Compose

Start PostgreSQL, Redis, the API server, and the FFmpeg Moderation Worker simultaneously:

    docker-compose up --build

- **API Server:** `http://localhost:5000`
- **Moderation Worker:** Runs automatically in the `animini_worker` container (`npm run worker`)

### 3. Local Development (Without Docker)

Ensure `ffmpeg -version` works in your terminal, then install dependencies and run migrations:

    npm install
    npx prisma generate
    npx prisma migrate deploy

    # Terminal 1: Start API Server
    npm run dev

    # Terminal 2: Start FFmpeg/AI Moderation Worker
    npm run worker

---

## 🧪 Testing & Concurrency Verification

Run the Jest test suite (unit tests for auth, economy calculations, and transaction atomicity):

    npm test

The repository also includes a high-load concurrency stress test (`src/tests/...`) that fires simultaneous requests to verify `Serializable` transaction locks and prevent race conditions during episode creation and voting pools.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

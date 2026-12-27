# parakh. — Trip the Voice

**Interactive Indic voice testing arena and blind evaluation tool for Sarvam AI — built by Team Yzon.**

`parakh.` lets real speakers try to trip Indian-language text-to-speech voices with numbers, currency (`₹1,25,000`), `dd/mm/yy` dates, OTPs, abbreviations, names, and natural code-mixing—and turns community listening into confirmed, reproducible failure data for Sarvam's voice team.

---

## Core Flow

```text
Landing (/) ──▶ One-Time Onboarding (/onboarding) ──▶ Play Arena (/play) ──▶ Vote (/vote) ──▶ Leaderboard (/leaderboard)
                                                                                   │
                                                        Landing Footer ──▶ Report (/report) & Moderation (/review)
```

1. **Landing (`/`):** Intro animation (`LandingIntro`) followed by a textured warm-mesh hero (`HomeLandingFlow`) and architectural footer (`Footer`, landing page only). Always visitable; **Start playing** routes new visitors to `/onboarding` and returning onboarded players straight to `/play`.
2. **One-Time Onboarding (`/onboarding`):** Server-gated setup saving `onboarding_done` and a `parakh_onboarded` cookie. Returning players visiting `/onboarding` directly are redirected straight to `/play` with zero flash.
   - **Start playing:** Validates a player nickname and comfortable languages, then opens `/play`.
   - **Or just listen and vote:** Works without entering a nickname and opens `/vote`; a nickname is requested once only when that player first submits a sentence on `/play`.
3. **Play Arena (`/play`):**
   - **Auto language detection + manual overrides:** Supports **Auto-detect** (default) as well as manual pills for **Hindi**, **Marathi**, **Hinglish**, and **Marathi-English**. Typed text gets instant client-side preview (`detectLanguageLocally`) and server classification via `sarvam-105b`; spoken audio uses `saaras:v4` (`language_code: "unknown"`, `codemix` mode) to recognize the spoken language automatically.
   - **Real-time voice dictation (`Speak (15s)`):** Streams live interim browser speech (`SpeechRecognition` when supported) alongside rolling `1.6s` Sarvam `saaras:v4` audio chunks and a final transcription pass on stop.
   - **Safety, anti-spam & shot economy:** Players start with `5` shots. Sentences (`>= 3` words, `<= 150` chars, no emails/URLs/phones) pass `sarvam-105b` safety checks before synthesizing speech (`synthesizeSpeech`), uploading `.wav` clips to Supabase Storage, running `saaras:v4` verification, and appearing in **My input sentences** and `/vote`. Duplicate normalized sentences replay existing audio without spending a shot.
   - **Earn more shots:** Cast `5` votes on `/vote` for `+1` shot, or get `+3` bonus shots when `3+` other listeners judge your clip and `> 50%` mark it wrong.
4. **Crowd & Blind Voting (`/vote`):**
   - Center-aligned 2-column grid (`10` items/page) prioritizing safe public **visitor sentences** (`Said correctly` vs `Something is wrong` with optional `Number`, `Name`, `Pronunciation`, `Unfair sentence` tags, plus `Report`), falling back to **CSV blind 2-clip comparisons** (`Clip A` vs `Clip B` vs `No difference`, plus wrong-clip and wrong-tone checks) when no unvoted visitor sentences remain in the selected filter.
   - Audio clip(s) must finish playing before vote controls unlock. `2+` distinct reports or `Unfair sentence` flags automatically hide a sentence for moderation.
5. **Leaderboard (`/leaderboard`):** Live standings ranked by confirmed voice trips (`>= 3` other votes with `> 50%` wrong), pending clips, and total submissions, with responsive stacked cards on mobile and a full table on desktop.
6. **For Sarvam & Judges Report (`/report`) & Moderation (`/review`):**
   - `/report` (linked from the landing page footer) presents separated **game/visitor trip results** alongside **CSV blind model comparisons** (`v4 Pro` vs `v4 Flash`), per-language breakdowns, and direct `.wav` downloads (`/api/clip`).
   - `/review` provides an HMAC-cookie-authenticated moderation queue (`REVIEW_PASSWORD`) to approve or reject flagged/hidden sentences.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router, Cache Components, Turbopack), React 19, Tailwind CSS v4 (`Geist`, `Inter`, `Satoshi`) |
| Backend | Next.js Route Handlers (`app/api/**`) |
| Database | Supabase PostgreSQL (tables, views, and atomic RPCs) |
| Audio Storage | Supabase Storage (`voice-clips` bucket) |
| AI / Speech | `sarvamai` SDK — Sarvam TTS (`v4 Pro` / `v4 Flash`), `saaras:v4` STT, `sarvam-105b` moderation & language classification |

---

## Languages Supported

- **Hindi** (`hi-IN`, Devanagari)
- **Marathi** (`mr-IN`, Devanagari)
- **Hinglish** (`hi-IN`, Romanized Hindi-English code-mix)
- **Marathi-English** (`mr-IN`, Romanized Marathi-English code-mix)

---

## Application Routes & API Endpoints

### Pages
| Route | Purpose |
| --- | --- |
| `/` | Animated intro (`LandingIntro`), noisy-gradient hero + navbar, and landing-only footer |
| `/onboarding` | One-time setup (`Start playing` or `Or just listen and vote`) |
| `/play` | Sentence composer, live mic dictation, auto language detection, playback, and recent cards |
| `/vote` | Paginated voting feed (visitor clips first, CSV pairs fallback) |
| `/leaderboard` | Player standings by confirmed trips |
| `/report` | Separated game + CSV failure summary with `.wav` downloads |
| `/review` | Password-protected moderation queue |

### API Routes
| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Production readiness probe checking Supabase and Sarvam configuration |
| `GET /api/play/state` | Player shots, vote progress, onboarding/nickname status, daily challenge, recent clips |
| `POST /api/play/profile` | Validates nickname (`validateNickname` + `sarvam-105b`), languages, and sets `onboarded` state |
| `POST /api/submit` | Duplicate check, safety + language detection, atomic shot/cap reservation, TTS + Saaras check |
| `POST /api/transcribe` | Auth- & rate-limited `saaras:v4` transcription supporting rolling `live=1` chunks and auto language inference |
| `GET /api/vote/list` | Paginated visitor + CSV ballot feed with language counts and filters |
| `GET /api/vote/next` | Next unvoted blind ballot (RPC + fallback query) |
| `POST /api/vote` | Records visitor or pair vote, updates trip rewards, and awards `+1` shot per `5` votes |
| `POST /api/sentence/report` | Records report and auto-hides sentences after `2+` distinct flags |
| `GET /api/leaderboard` | Computes player rankings and current player standing |
| `GET /api/report` | Returns separated game and CSV report summary (`get_separated_report_summary` RPC) |
| `GET / POST /api/review` | Moderation login/logout and approve/reject decisions |
| `GET /api/clip` | Same-origin `.wav` download stream (`Content-Disposition: attachment`) |

---

## Security & Production Hardening

- **Server-only secrets:** All Supabase service-role, Sarvam API, and review credentials stay strictly on the server (`0` `NEXT_PUBLIC_` secrets).
- **HTTP security headers:** `next.config.ts` disables `poweredByHeader` and sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`.
- **Input & abuse protection:** Shared `validateNickname()` (Latin + Devanagari support, blocks repetition spam like `"aaaa"` and reserved names), `validateSentenceInput()`, UUID/session validators, and per-player / per-IP rate limiting on `/api/submit` and `/api/transcribe`.
- **Error boundaries:** Branded warm-paper `app/error.tsx` and `app/not-found.tsx` recovery screens.

---

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials (never expose keys with `NEXT_PUBLIC_`):

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

SARVAM_API_KEY=your-sarvam-api-key
SARVAM_TTS_MODEL_PRO=your-sarvam-tts-pro-model
SARVAM_TTS_SPEAKER_PRO=simran_enhi_companion
SARVAM_TTS_MODEL_FLASH=your-sarvam-tts-flash-model
SARVAM_TTS_SPEAKER_FLASH=shubh_enhi_ads

DAILY_GENERATION_CAP=500
REVIEW_PASSWORD=your-review-password
```

### 3. Initialize Supabase
Run your database schema SQL (`sentences`, `clips`, `votes`, `players`, `reports`, `daily_usage`, `submission_rate_limits`, `voice-clips` Storage bucket, and RPC functions) in the Supabase SQL Editor.

### 4. Seed Optional Baseline Data & Run
```bash
# Optional: estimate Sarvam credits on a CSV before seeding
npm run test:credits -- --file="data/your-sentences.csv" --both-models --dry-run

# Optional: seed CSV baseline pairs in parallel
npm run seed -- --all --concurrency=8

# Run locally
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Verification

```bash
npx tsc --noEmit
npm run lint
npm run build
npx tsx scripts/test-safety.ts --live
```

---

## Limitations

- Evaluates **Hindi, Marathi, Hinglish, and Marathi-English** only; draws no conclusions about unchecked languages.
- Automated `saaras:v4` checks and `sarvam-105b` safety triage assist prioritization only; human listener consensus (`3+` votes, majority wrong) confirms voice failures.

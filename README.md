# parakh. — Trip the Voice

**Interactive Indic voice testing arena and blind evaluation tool — built by Team Yzon.**

`parakh.` turns real bilingual speakers into voice QA testers. Players submit tricky everyday sentences in **Hindi**, **Marathi**, **Hinglish**, and **Marathi-English** (containing `₹` prices, `dd/mm/yy` dates, OTP digits, abbreviations, and code-mixing), hear an AI voice read them back unchanged, vote on whether it slipped, and surface confirmed, reproducible audio bugs in a report for Sarvam AI's voice team.

---

## What It Does

Voice AI often sounds natural on textbook sentences yet stumbles on everyday Indian inputs like *"Account se ₹1,25,000 debit ho gaye"* or *"Tumcha OTP 0092 aahe."* `parakh.` solves this through a tight community game loop:

```text
Landing (/) ──▶ One-Time Onboarding (/onboarding) ──▶ Play Arena (/play) ──▶ Vote (/vote) ──▶ Leaderboard (/leaderboard)
                                                                                   │
                                                        Landing Footer ──▶ Report (/report) & Moderation (/review)
```

1. **One-time setup (`/onboarding`):** Players pick comfortable languages and a nickname (voters who choose *"Or just listen and vote"* skip the nickname until their first submission). Returning players skip onboarding automatically.
2. **Create & hear a voice trap (`/play`):**
   - **Type or speak in real time:** Dictate up to 15 seconds via microphone (live interim captions + rolling Sarvam transcription) or type a sentence (`>= 3` words, `<= 150` chars), with **Auto-detect** or manual language selection.
   - **Built-in trap starters & strength meter:** Try one-tap recipes (`Currency ₹`, `Date and time`, `Code-mix OTP`, `Abbreviation`) and see live trap ingredients highlighted before generating.
   - **Listen & cast the first verdict:** Every generated clip plays back inside the **Voice response** card; after listening to the end, players vote (*Said correctly* or *Something is wrong*) to publish it to `/vote`.
3. **Crowd & blind voting (`/vote`):**
   - Prioritizes public player clips first, then falls back to blind 2-clip CSV evaluation pairs when no unvoted player sentences remain.
   - Voters must finish listening before voting unlocks. Every **4 votes** unlocks **+1 shot** (`VOTES_PER_BONUS_SHOT = 4`) so players can keep testing; `2+` distinct reports/flags auto-hide a sentence for review.
4. **Leaderboard (`/leaderboard`):** Ranks **Top trippers** (confirmed voice slips where `3+` other listeners voted and `> 50%` marked wrong, earning `+3` bonus shots and `1` point) and **Top judges**, with earnable rank titles (`Listener` → `Chief Parakh`).
5. **Evaluation Report & Moderation (`/report`, `/review`):**
   - `/report` (linked in the landing footer) separates live game results from baseline blind model comparisons (`v4 Pro` vs `v4 Flash`) with per-language breakdowns and downloadable `.wav` files.
   - `/review` provides a password-gated moderation queue (`REVIEW_PASSWORD`) to approve or reject held/flagged sentences.

---

## Sarvam Products Used

All Sarvam integrations run strictly server-side using the official `sarvamai` TypeScript SDK (`SARVAM_API_KEY` from environment variables; zero keys in source code):

| Sarvam Product / Model | Where It Is Used | Role in `parakh.` |
| --- | --- | --- |
| **Sarvam Text-to-Speech** (`SARVAM_TTS_MODEL_PRO` / `SARVAM_TTS_MODEL_FLASH`, `hi-IN` & `mr-IN`) | `lib/sarvam.ts`, `app/api/submit/route.ts`, `scripts/seed.ts` | Generates spoken `.wav` clips verbatim without translating text; stored in Supabase Storage (`voice-clips`). |
| **Saaras Speech-to-Text (`saaras:v4`)** | `lib/sarvam.ts`, `app/api/transcribe/route.ts`, `app/api/submit/route.ts` | **1)** Real-time & final microphone dictation on `/play` with `language_code: "unknown"` (`codemix` mode) for automatic spoken-language detection.<br>**2)** Post-TTS verification (`transcribe` & `codemix` modes) comparing transcript vs. normalized reference text to flag suspected slips. |
| **Sarvam LLM (`sarvam-105b`)** | `lib/safety.ts`, `app/api/submit/route.ts`, `app/api/play/profile/route.ts` | Single JSON call classifying both content safety (`safe` / `unsafe` / `unsure` against abuse, PII, and prompt injection) and language (`hindi` / `marathi` / `hinglish` / `marathi_english`) before spending a shot or synthesizing audio. |

---

## How to Run It

### Prerequisites
- **Node.js** `20+` and `npm`
- A **Supabase** project (PostgreSQL + public Storage bucket `voice-clips`)
- A **Sarvam AI** API subscription key (`SARVAM_API_KEY`)

### 1. Clone & Install
```bash
git clone https://github.com/Aryn-Lokare/Parakh.git
cd Parakh
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your credentials. **No API keys or passwords are stored in code**—all secrets are loaded from environment variables on the server and `.env*` is ignored by [.gitignore](.gitignore).

```bash
cp .env.example .env.local
```

```env
# Supabase (server-side service role only, never expose via NEXT_PUBLIC_)
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Sarvam AI
SARVAM_API_KEY=your-sarvam-api-key
SARVAM_TTS_MODEL_PRO=your-sarvam-tts-pro-model
SARVAM_TTS_SPEAKER_PRO=simran_enhi_companion
SARVAM_TTS_MODEL_FLASH=your-sarvam-tts-flash-model
SARVAM_TTS_SPEAKER_FLASH=shubh_enhi_ads

# Game & moderation settings
DAILY_GENERATION_CAP=500
REVIEW_PASSWORD=your-review-password
```

### 3. Initialize Supabase
Create the required database tables (`sentences`, `clips`, `votes`, `players`, `reports`, `daily_usage`, `submission_rate_limits`), RPC functions, and public `voice-clips` Storage bucket in the Supabase SQL Editor.

### 4. Seed Optional Baseline Data & Start Dev Server
```bash
# Optional: estimate Sarvam credits on a CSV dataset before seeding
npm run test:credits -- --file="data/your-sentences.csv" --both-models --dry-run

# Optional: seed baseline blind pairs into Supabase
npm run seed -- --all --concurrency=8

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Verify configuration anytime at `GET /api/health`.

### 5. Production Build & Checks
```bash
npx tsc --noEmit
npm run lint
npm run build
npm run start
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router, Cache Components, Turbopack), React 19, Tailwind CSS v4 (`Geist`, `Inter`, `Satoshi`) |
| Backend | Next.js Route Handlers (`app/api/**`) |
| Database & Storage | Supabase PostgreSQL + Supabase Storage (`voice-clips`) |
| AI / Speech | `sarvamai` SDK (`saaras:v4`, Sarvam TTS, `sarvam-105b`) |

---

## Application Routes & API Endpoints

### Pages
| Route | Purpose |
| --- | --- |
| `/` | Animated intro (`LandingIntro`), textured-gradient hero + navbar, and landing-only footer |
| `/onboarding` | One-time setup (`Start playing` or `Or just listen and vote`) |
| `/play` | Sentence composer, live mic dictation, auto language detection, playback, inline self-vote, and cards |
| `/vote` | Paginated voting feed (player clips first, CSV pairs fallback) |
| `/leaderboard` | **Top trippers** and **Top judges** standings with rank badges |
| `/report` | Separated game + CSV failure summary with `.wav` downloads |
| `/review` | Password-protected moderation queue (`REVIEW_PASSWORD`) |

### API Routes
| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Readiness probe checking Supabase and Sarvam configuration |
| `GET /api/play/state` | Player shots, vote progress, onboarding/nickname status, daily quest, recent clips |
| `POST /api/play/profile` | Validates nickname and comfortable languages; sets `onboarded` session state |
| `POST /api/submit` | Duplicate check, safety + language detection, atomic shot/cap reservation, TTS + Saaras check |
| `POST /api/transcribe` | Session- & rate-limited `saaras:v4` transcription supporting rolling `live=1` chunks |
| `GET /api/vote/list` | Paginated visitor + CSV ballot feed with language counts and filters |
| `GET /api/vote/next` | Next unvoted blind ballot |
| `POST /api/vote` | Records vote, publishes creator-voted clip to `/vote`, updates trip rewards, awards `+1` shot per `4` votes |
| `POST /api/sentence/report` | Records report and auto-hides sentences after `2+` distinct flags |
| `GET /api/leaderboard` | Computes tripper & judge rankings and current player rank title |
| `GET /api/report` | Returns separated game and CSV report summary |
| `GET / POST /api/review` | HMAC-cookie moderation login/logout and approve/reject decisions |
| `GET /api/clip` | Same-origin `.wav` download stream (`Content-Disposition: attachment`) |

---

## Security & Secret Hygiene

- **No API keys or passwords in code:** All credentials (`SARVAM_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `REVIEW_PASSWORD`) live exclusively in environment variables on the server (`0` `NEXT_PUBLIC_` secrets).
- **Security headers:** `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`, with `poweredByHeader: false`.
- **Abuse & input protection:** Shared `validateNickname()`, `validateSentenceInput()`, UUID/session validation, and per-player / per-IP rate limits on `/api/submit` and `/api/transcribe`.

---

## Limitations

- Evaluates **Hindi, Marathi, Hinglish, and Marathi-English** only; draws no conclusions about unchecked languages.
- Automated `saaras:v4` checks and `sarvam-105b` triage assist prioritization only; human listener consensus (`3+` votes, majority wrong) confirms voice failures.

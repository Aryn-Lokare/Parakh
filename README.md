# parakh.

**Blind voice evaluation tool for Sarvam’s TTS models — built by Team Yzon.**

`parakh.` runs tricky Indian-language and code-mixed sentences through two Sarvam voice configurations, uses **Saaras** speech-to-text to surface likely pronunciation or omission mistakes, and lets human listeners judge clips **blind** so Sarvam’s voice team can find and reproduce failures before release.

---

## Why `parakh.` Exists

Text-to-speech models often fail silently on real-world inputs—currency symbols (`₹1,25,000`), `dd/mm/yy` dates, clock times (`4:45`), abbreviations (`IFSC`, `KYC`), units (`37°C`, `40 km/h`), digit-by-digit OTPs, homographs, and emotional tone shifts.

`parakh.` gives engineering and voice teams a repeatable human-in-the-loop workflow:
1. **Generate once, evaluate blind** — Audio clips are generated server-side and stored in Supabase Storage under random UUID filenames (`{sentence_id}/{clip_id}.wav`) so model identities stay hidden from listeners.
2. **Saaras pre-flagging** — `saaras:v4` transcribes each clip (`transcribe` mode for Marathi/Hindi; `codemix` mode for Hinglish/Marathi-English) and compares against normalized reference text to prioritize likely failures.
3. **Human confirmation rule** — A Saaras flag alone **never** counts as a failure. A clip is confirmed only when **3+ listeners** have judged it and the **majority** mark it wrong.
4. **Reproducible failure report** — Confirmed failures appear on `/report` with exact input text, language, model comparison (`v4 Pro` vs `v4 Flash`), inline playback, and downloadable `.wav` files.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS v4 (`Geist` + `Inter`) |
| Backend | Next.js Route Handlers (`app/api/...`) |
| Database | Supabase PostgreSQL (tables, views, and RPC functions) |
| Audio Storage | Supabase Storage (`voice-clips` bucket) |
| Sarvam APIs | `sarvamai` TypeScript SDK (Sarvam TTS v4 Pro / v4 Flash, `saaras:v4` STT) |

---

## Languages & Test Categories

Evaluates **4 languages** (up to 704 tricky prompts, 176 per language):
- **Hindi** (`hi-IN`)
- **Marathi** (`mr-IN`)
- **Hinglish** (`hi-IN`, Romanized Hindi-English mix)
- **Marathi-English** (`mr-IN`, Romanized Marathi-English mix)

Prompt categories include: `money`, `date`, `time`, `name`, `abbreviation`, `units`, `digits`, `emotion`, `long_sentence`, `tongue_twister`, and `confusing` (homographs / context-dependent readings).

---

## Key Features Implemented

### 1. Landing Page (`/`)
- Explains the pipeline, live evaluation scope (`/api/report`), and boundaries grounded in the project memo.
- Acoustic wave transition (`HeroWave`) and reduced-motion-safe `IntersectionObserver` scroll reveals (`ScrollReveal`).

### 2. Blind Voting Grid (`/vote`)
- **2-column responsive grid** (`10` cards per page) backed by `GET /api/vote/list` and `POST /api/vote`.
- **Language & triage filters**: `All`, `Hindi`, `Marathi`, `Hinglish`, `Marathi - English (Mix)` with live database counts, plus `Saaras flagged only`, `Hide voted`, and `Emotion only` toggles.
- **Per-card evaluation**:
  1. **Sentence** — displayed verbatim with zero translation.
  2. **Generated voice** — `Clip A` and `Clip B` players (model names hidden; both clips must finish playing before voting unlocks).
  3. **AI verdict of Saaras** — shows whether Saaras flagged a mismatch and the exact transcript it heard.
  4. **Voting panel** — `A is better`, `B is better`, or `No difference`; wrong-clip checkboxes; dedicated **"wrong tone / flat delivery"** checkboxes on `emotion` sentences; and an optional `Add your reason` field.

### 3. Failure Report (`/report`)
- Live totals (`sentences_checked`, `saaras_flagged`, `total_votes`, `unique_listeners`, `confirmed_failures`).
- Blind preference comparison (`v4 Pro` vs `v4 Flash` vs `No difference`).
- **Top 5 confirmed failures** (`>= 3` judgements and majority wrong) with inline playback and direct `.wav` download via `GET /api/clip`.
- Per-language breakdown table and explicit scope limitations.

### 4. Number & Currency Normalization + Parallel Seeding
- `lib/text-normalize.ts` converts Devanagari numerals (`०–९`), Indian commas (`1,25,000`), `₹`/currency words (`₹49`, `49 रुपीज`, `1250 रुपये`), dates, times, and spoken number words into a canonical form before Saaras mismatch scoring.
- `scripts/seed.ts` synthesizes both models and runs Storage upload + Saaras STT in parallel with configurable worker concurrency (`--all --concurrency=8`), automatic retry on transient `429`/`5xx` errors, and duplicate skipping.
- `scripts/test-sarvam-credits.ts` measures exact TTS characters, WAV audio durations, and estimated PAYG spend before large batch runs.

---

## Application Routes & API Endpoints

| Route | Purpose |
| --- | --- |
| `/` | Landing page and live evaluation snapshot |
| `/vote` | Paginated 2-column blind voting grid |
| `/report` | Confirmed failure report with `.wav` downloads |
| `GET /api/vote/list` | Paginated ballot feed with language counts and filters |
| `GET /api/vote/next` | Next unvoted blind ballot (RPC + query fallback) |
| `POST /api/vote` | Validates `playedBoth === true` and records blind vote |
| `GET /api/report` | Aggregated evaluation summary via `get_report_summary` RPC |
| `GET /api/clip` | Same-origin `.wav` download stream (`Content-Disposition: attachment`) |

---

## Repository Branches

- `frontend` — Next.js App Router pages, components, Tailwind v4 design tokens (`app/tokens.css`, `app/base.css`, `app/globals.css`), and shared types.
- `backend` — Next.js Route Handlers (`app/api/**`), Sarvam & Supabase server integrations (`lib/**`), and batch seeding/credit-benchmark scripts (`scripts/**`).

---

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Create `.env.local` in the project root (never expose keys with `NEXT_PUBLIC_`):
```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

SARVAM_API_KEY=your-sarvam-api-key
SARVAM_TTS_MODEL_PRO=your-sarvam-tts-pro-model
SARVAM_TTS_SPEAKER_PRO=simran_enhi_companion
SARVAM_TTS_MODEL_FLASH=your-sarvam-tts-flash-model
SARVAM_TTS_SPEAKER_FLASH=shubh_enhi_ads
SARVAM_STT_MODEL=saaras:v4
```

### 3. Initialize Supabase
Run your database schema SQL (`sentences`, `clips`, `votes`, `clip_failure_stats` view, `voice-clips` Storage bucket, and `get_next_ballot`, `submit_vote`, `get_report_summary` RPCs) in the Supabase SQL Editor.

### 4. Seed Audio & Run Locally
```bash
# Optional: estimate Sarvam credits on a CSV before seeding
npm run test:credits -- --file="data/your-sentences.csv" --both-models --dry-run

# Seed CSV sentences into Supabase in parallel (skips duplicates automatically)
npm run seed -- --all --concurrency=8

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), [http://localhost:3000/vote](http://localhost:3000/vote), and [http://localhost:3000/report](http://localhost:3000/report).

---

## Verification

```bash
npm run lint
npm run build
```

---

## Limitations

- Evaluates **Marathi, Hindi, Hinglish, and Marathi-English** only; draws no conclusions about unchecked languages.
- Built to surface and reproduce concrete TTS failures before release, not as a multi-vendor comparison or scientific benchmark.
- Automated Saaras checks assist triage only; human blind votes are required to confirm any failure.

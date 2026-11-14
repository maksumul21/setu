# সেতু (Setu)

**ডাক্তার থেকে ফার্মেসি পর্যন্ত নিরাপদ ডিজিটাল প্রেসক্রিপশন** · *Safe digital prescriptions from doctor to pharmacy*
জাতীয় ই-হেলথ হ্যাকাথন ২০২৬ · National E-Health Hackathon 2026 MVP

ডাক্তার মুখে বলেন বা প্রেসক্রিপশনের ছবি তোলেন → AI কাঠামোবদ্ধ খসড়া বানায়, ডাক্তার যাচাই করেন → রোগী SMS-এ ৪ অঙ্কের
কোড ও QR পান → ফার্মেসি কোড + ফোনের শেষ ৪ অঙ্ক যাচাই করে ওষুধ দেয় (কোড একবারই ব্যবহারযোগ্য) → রোগী SMS-এ রসিদ পান, না পেলে
"0" লিখে উত্তর দেন → অ্যাডমিন ড্যাশবোর্ডে চুরির সন্দেহ ও কম স্টকের সতর্কতা।

A doctor speaks or photographs a prescription → AI drafts a structured prescription that the doctor reviews → the patient
gets an SMS with a 4-digit code/QR → the pharmacy verifies code + last 4 phone digits and dispenses (single-use) → the
patient gets an SMS receipt and can reply "0" if they got nothing → the admin dashboard flags suspected theft and low stock.

**Goals:** stop fake/reused prescriptions · reduce antibiotics without prescription · catch theft of free government medicines.

---

## দ্রুত শুরু · Quick start (no API keys needed)

```bash
npm install
npm run dev
```

Open http://localhost:3000 → **ডেমো দেখুন** → choose a role. Node.js 20+ required.

With **no environment variables at all** everything runs in demo mode:

| Part | Default (no keys) | Live |
|---|---|---|
| Database | Local store, auto-seeded to `.data/db.json` | Supabase |
| Login | One-click demo buttons (`DEMO_MODE=true`) | Supabase phone OTP |
| AI | Mock: realistic canned draft after 1.5 s | Whisper + Claude or OpenAI (`AI_MODE=live`) |
| SMS | Mock: stored in `sms_log`, shown on `/demo/phone` | HTTP gateway (`SMS_MODE=live`) |

**ডেমো ডেটা রিসেট · Reset demo data:** stop the server, run `npm run seed:local`, start again.

---

## ২ মিনিটের ডেমো · 2-minute demo script (mock mode, zero keys)

**প্রস্তুতি · Setup:** `npm run seed:local`, then `npm run build && npm start` (or `npm run dev`).
Open **two browser windows** side by side: **A** = http://localhost:3000/login, **B** = http://localhost:3000/demo/phone
(the phone follows whichever number received the latest SMS). Use `localhost` (or HTTPS) so the microphone works.

| # | কী করবেন · What to do | কী দেখবেন · What you see |
|---|---|---|
| 1 | **A:** "ডাক্তার হিসেবে ঢুকুন" → search `5678` → **মোছাঃ রহিমা খাতুন** → press **বলে লিখুন**, say anything, press **থামান**. *(No mic? Use **লিখে দিন** → type anything → **খসড়া তৈরি করুন**.)* | After ~1.5 s the transcript and 3 AI rows appear: Napa 500 (1×3×5 = 15), Alatrol 10, Azithromycin 500, each marked **AI · খসড়া** |
| 2 | Point at the yellow banner. Press **ঠিক আছে** on each row (or remove the antibiotic with ✕ and watch the warning disappear). | **"অ্যান্টিবায়োটিক কি সত্যিই প্রয়োজন?"** — an antibiotic for a cold. Confirm stays disabled until every AI row is reviewed. |
| 3 | **নিশ্চিত করুন ও পাঠান** | Big 4-digit code + QR + "SMS পাঠানো হয়েছে ✓". **B** shows the prescription SMS with the code and link. |
| 4 | **A:** লগআউট → "ফার্মাসিস্ট হিসেবে ঢুকুন" → enter the code + `5678` → **যাচাই করুন** → **ওষুধ দেওয়া হয়েছে** | Big **green "বৈধ"**, stock shown per medicine. After dispensing, **B** shows the receipt SMS "…বিনামূল্যে দেওয়া হয়েছে: Napa x15, …". |
| 5 | **পরের রোগী →** → enter the **same** code + `5678` again | Big **red "আগেই ব্যবহৃত"** with what was given and when. |
| 6 | **B:** press **"0" পাঠান (ওষুধ পাইনি)**. **A:** লগআউট → "অ্যাডমিন হিসেবে ঢুকুন" | The new complaint is the top **red "চুরির সন্দেহ"** row ("রোগী ওষুধ পাননি"), next to the seeded counter-spike, stock-mismatch and repeat-antibiotic flags; the complaints KPI goes up. |

Extra screens to show: `/pharmacy/stock` (low stock in red, "স্টক এসেছে"), `/p/<code>` (patient's public view: medicines and
code only), `/api/fhir/MedicationRequest/<prescription id>` (FHIR R4 Bundle, while logged in).

---

## Environment variables · পরিবেশ ভেরিয়েবল

Copy [.env.example](.env.example) to `.env.local`. **Never commit `.env.local`.** All are optional for the demo.

| Variable | Purpose | Default |
|---|---|---|
| `DEMO_MODE` | One-click role login buttons + `/demo/phone`. **Set `false` for a real deployment.** | `true` |
| `SESSION_SECRET` | Signs the session cookie (16+ random chars). Required in production when `DEMO_MODE=false`. | dev fallback |
| `NEXT_PUBLIC_APP_URL` | Public URL used in SMS links, QR codes and FHIR `fullUrl`s | `http://localhost:3000` |
| `DB_MODE` | Force `local` or `supabase` | auto (Supabase if keys set) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | — |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser key, used **only** for phone-OTP login | — |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only data access. Never expose. | — |
| `AI_MODE` | `mock` or `live` | `mock` |
| `AI_PROVIDER` | `anthropic` or `openai` for structuring/vision | whichever key is set (Anthropic first) |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | Claude for structuring + photo reading | model `claude-opus-5-5` |
| `OPENAI_API_KEY` | Whisper speech-to-text (required for live voice); also structuring if `AI_PROVIDER=openai` | — |
| `OPENAI_TRANSCRIBE_MODEL` / `OPENAI_MODEL` | OpenAI model names | `whisper-1` / `gpt-4o` |
| `SMS_MODE` | `mock` or `live` | `mock` |
| `SMS_API_URL` / `SMS_API_KEY` / `SMS_SENDER_ID` | Generic BD SMS gateway (JSON POST, see `lib/sms.ts`) | — |
| `SMS_INBOUND_SECRET` | Shared secret for `/api/sms/inbound` (header `x-setu-secret` or `?secret=`) | — |
| `FHIR_API_TOKEN` | Optional machine token for `/api/fhir/*` (`Authorization: Bearer …`) | — |

---

## Supabase setup (বাস্তব ডেটাবেস)

1. Create a Supabase project (region: Singapore is closest to Bangladesh).
2. SQL Editor → run [supabase/migrations/0001_init.sql](supabase/migrations/0001_init.sql) (or `supabase db push`).
3. Put `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
4. `npm run seed` — pushes the same seed the local store uses (`npm run seed -- --reset` wipes and reseeds).
5. Phone-OTP login: Authentication → Providers → Phone, configure an SMS provider. Only numbers in the `users` table can
   sign in, and their role comes from that table.

`npm run verify:sql` applies the migration to an in-process Postgres (PGlite), loads the seed and tests
`create_prescription`, `dispense_prescription` (including the single-use rejection) and `receive_stock` — no Supabase
account needed.

## Vercel deploy

1. Push this repository to GitHub and **Import** it in Vercel (framework preset: Next.js, no extra build settings).
2. Set environment variables in Vercel → Settings → Environment Variables. For a shared demo:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`,
   `NEXT_PUBLIC_APP_URL=https://<your-app>.vercel.app`, `DEMO_MODE=true`, plus AI/SMS keys if going live.
3. Run the migration and `npm run seed` against that Supabase project from your machine (step 2 and 4 above).
4. Deploy. Optionally set the function region to `sin1` (Singapore) in Project → Settings → Functions.

> **Use Supabase on Vercel.** Without it the app falls back to the local store in `/tmp`, which each serverless instance
> keeps separately and loses on cold start — fine for a quick look, not for a demo where several people click.
> AI routes set `maxDuration = 60`; photos are downscaled in the browser to stay under Vercel's 4.5 MB request limit.

---

## Seed data · নমুনা ডেটা

- 2 facilities: রাজশাহী মেডিকেল কলেজ হাসপাতাল, রাজশাহী সদর হাসপাতাল
- Demo users: 1 doctor, 1 pharmacist, 1 admin (+ a second doctor and pharmacist at Sadar Hospital so both facilities
  have history)
- 20 featured patients with Bangla names + 100 background patients
  (**demo patient:** Health ID `BD1000000001`, phone `01712345678` → last 4 digits `5678`)
- 224 medicine rows (~90 generic/strength/form combinations × common Bangladeshi brands)
- Stock for both facilities; ~2 weeks of prescriptions and dispenses (~31% with an antibiotic)
- Deliberately suspicious patterns: (1) a patient replied `0`; (2) Sadar Hospital pharmacist dispensed ~15× their
  daily average yesterday; (3) Amoxicillin at Sadar is 300 units lower than the ledger explains; (4) the same patient got
  ciprofloxacin twice in 3 days at two facilities

---

## How it works · মূল অংশ

### AI (`lib/ai.ts`)

| | `AI_MODE=mock` | `AI_MODE=live` |
|---|---|---|
| Voice | Canned Bangla/English transcript + 3 rows | MediaRecorder → OpenAI Whisper → structuring LLM |
| Photo | Canned 4-row handwritten prescription | Image → vision LLM |
| Typed dictation ("লিখে দিন") | Same as voice | Text → structuring LLM |

- Claude (default `claude-opus-5-5`) or OpenAI, both with **structured outputs** against one zod schema
  ([lib/ai-providers/schema.ts](lib/ai-providers/schema.ts)):
  `{ items: [{ medicine_query, strength, dose, frequency_per_day, duration_days, instructions }] }`. The prompt covers
  Bangladeshi conventions (`1+0+1`, `BD/TDS/HS`, Bangla digits, `৫ দিন`, common brands).
- Each `medicine_query` is fuzzy-matched to `medicines` ([lib/match.ts](lib/match.ts): typos, strengths, Bangla
  aliases). Unmatched names become amber rows the doctor must pick; matched rows offer one-tap alternatives.
- **AI output is only a draft.** "নিশ্চিত করুন ও পাঠান" stays disabled until the doctor approves or edits every AI row;
  AI routes never write to the database.
- Claude calls turn on the server-side refusal fallback (`fallbacks: "default"`) so a false-positive safety decline is
  retried on a fallback model rather than losing the doctor's draft. Remove it in
  [lib/ai-providers/anthropic.ts](lib/ai-providers/anthropic.ts) to opt out.
- If the microphone is unavailable or denied (it needs HTTPS or localhost), the "লিখে দিন" box runs the same pipeline.

### Safety checks (`lib/safety.ts`)

Rule-based, live in the browser, yellow banners that never block saving: same medicine/generic twice, two NSAIDs, more
than one antibiotic, "অ্যান্টিবায়োটিক কি সত্যিই প্রয়োজন?" whenever an antibiotic is present, 15 well-known interaction pairs
(warfarin + aspirin/NSAIDs/metronidazole/quinolones/macrolides/fluconazole; clarithromycin or fluconazole +
simvastatin/atorvastatin; quinolones/doxycycline + antacid/calcium/iron/zinc spacing; clopidogrel + omeprazole; ARB or
diuretic + NSAID; domperidone + QT-prolonging drugs; beta-blocker + salbutamol) and a metronidazole–alcohol note.
**⚠️ This list is a demo set and must be clinically reviewed before any real use.**

### Theft-suspicion flags (`lib/flags.ts`) · চুরির সন্দেহ

| Rule | Bangla reason shown |
|---|---|
| Patient replied `0` to the receipt | রোগী SMS-এ "0" উত্তর দিয়ে জানিয়েছেন ওষুধ পাননি |
| Pharmacist's units on a day > 2× their average over the previous 14 days (needs ≥5 days of history) | সেদিন X ইউনিট বিতরণ — আগের ১৪ দিনের গড়ের Y গুণ |
| Opening + received − dispensed ≠ current stock, per facility × medicine | হিসাব অনুযায়ী থাকার কথা X, আছে Y |
| Same patient got the same antibiotic generic twice within 7 days | একই রোগী N দিনের ব্যবধানে আবার … পেয়েছেন |

Flags are signals for follow-up, not proof. A `stock_movements` ledger (opening/receive/dispense/adjust) makes the stock
reconciliation possible.

### Pharmacy & SMS

- Verification needs **code + last 4 phone digits**; lookups are rate-limited (30 per 10 min per staff account). A code
  that matches an old dispensed/expired prescription shows "আগেই ব্যবহৃত" / "মেয়াদ শেষ", not "পাওয়া যায়নি".
- Dispensing is one transaction (Postgres function `dispense_prescription` / synchronous block locally): locks the
  prescription, checks status and expiry, decrements stock, writes dispenses + ledger, marks it used. Partial quantities
  are allowed, but the code is consumed by the first dispense.
- Replies `0` (or Bangla `০`) flag the receipt and open one complaint. Live gateways post to `/api/sms/inbound`; the reply
  attaches to the latest receipt sent to that number.

### FHIR R4

- `GET /api/fhir/MedicationRequest/{prescription id}` → Bundle of one MedicationRequest per item (shared
  `groupIdentifier`); `{item id}` → a single MedicationRequest.
- `GET /api/fhir/MedicationDispense/{prescription id}` → Bundle; `{dispense id}` → a single MedicationDispense
  (`type` FF/PF for full/partial fill, `authorizingPrescription` → MedicationRequest).
- Patient referenced as `Patient/{health_id}` with an identifier. Content type `application/fhir+json`.
- Needs a staff session or `Authorization: Bearer $FHIR_API_TOKEN`.
- **Profiles, identifier systems (Health ID, BMDC, facility) and medicine codes are placeholders and must be aligned with
  the Bangladesh DGHS "BD Core FHIR IG"** — see the header of [lib/fhir.ts](lib/fhir.ts).

### Security & privacy

- RLS is enabled on every table with **no policies**: only server code with the service-role key reads/writes data and
  checks roles itself. Supabase Auth is used only to prove phone numbers.
- Sessions are HMAC-signed httpOnly cookies; middleware guards `/doctor`, `/pharmacy`, `/admin` by role and every API
  route re-checks.
- `/p/{code}` (the SMS link) shows only code, QR, status and medicines — no name, phone or doctor — and is rate-limited.
  A QR alone cannot collect medicine (the last-4 digits are required).
- `/demo/phone` and its API exist only when `DEMO_MODE=true` (they show SMS for any number).

---

## Design decisions & limitations · সিদ্ধান্ত ও সীমাবদ্ধতা

- **Zero-setup local store.** Supabase is fully supported; the local store exists so the demo always runs.
- **Codes** are unique among *active* prescriptions only (10,000 codes); verification always needs last-4 too.
- **Quantities:** `dose × times/day × days` for tablets/capsules/sachets, 1 pack for syrups, creams, inhalers; always
  editable. Pharmacists can't give more than prescribed.
- **Only doctors write prescriptions; only pharmacists dispense or receive stock** (at their own facility). Admins can
  open every screen to look around.
- **Added tables** beyond the brief: `stock_movements` (ledger) and `complaints`.
- **Charts** use a palette validated for colour-vision deficiency (brand teal `#13a08f` + orange `#eb6834`), each with a
  table view.
- **Not yet verified against real services:** the Supabase code path (SQL is verified with PGlite, but not run against a
  live Supabase project), live AI calls, live SMS gateway, real mic/camera capture, and FHIR output against the official
  HL7 validator.
- **Scale:** the dashboard aggregates rows in JS — fine for a district pilot; national scale needs SQL views. The rate
  limiter is in-memory per server instance.
- **Clinical/data review needed:** the interaction list, and seed brand names (verify against the DGDA register).

## Project layout

```
app/                    pages and API routes (App Router)
  doctor/ pharmacy/ admin/ demo/phone/ p/[code]/
  api/ai/  api/pharmacy/  api/sms/  api/fhir/  api/auth/
components/             shared UI (header, icons, autocomplete, QR scanner)
lib/db/                 data access: Supabase + local drivers behind one interface
lib/ai.ts, ai-providers AI pipeline (mock / Claude / OpenAI)
lib/safety.ts           prescription safety rules
lib/flags.ts            theft-suspicion rules
lib/fhir.ts             FHIR R4 mapping
lib/sms.ts              SMS sending + templates
lib/seed/               deterministic seed generator + medicine catalogue
supabase/migrations     SQL schema + RPC functions
scripts/                seed + SQL verification
```

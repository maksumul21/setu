# সেতু (Setu)

**ডাক্তার থেকে ফার্মেসি পর্যন্ত নিরাপদ ডিজিটাল প্রেসক্রিপশন** — E-Health Hackathon 2026 MVP.

A doctor speaks or photographs a prescription → AI drafts a structured prescription → the patient gets an SMS
with a 4-digit code/QR → the pharmacy verifies code + last 4 phone digits and dispenses (code becomes single-use)
→ the patient gets an SMS receipt and can reply `0` if they didn't get the medicine → the admin dashboard flags
suspected theft and low stock.

> **Status:** Phases 1–3 of 5 complete. The full loop works end-to-end without AI: doctor writes →
> SMS with code → pharmacy verifies code + last-4 → dispenses (single-use, stock decremented) → receipt SMS →
> patient replies "0" on `/demo/phone` → complaint recorded. AI (Phase 4) and admin dashboard (Phase 5) come next.

---

## দ্রুত শুরু (Quick start) — কোনো API কী লাগবে না

```bash
npm install
npm run dev
```

Open http://localhost:3000 → **ডেমো দেখুন** → choose a role.

With no environment variables at all the app runs in full demo mode:

| Part | Default (no keys) | Live |
|---|---|---|
| Database | Local store, auto-seeded to `.data/db.json` | Supabase (`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`) |
| Login | One-click demo buttons (`DEMO_MODE=true`) | Supabase phone OTP |
| AI | Mock, 1.5 s canned results | Claude / OpenAI (`AI_MODE=live`) |
| SMS | Mock, shown on `/demo/phone` | HTTP gateway (`SMS_MODE=live`) |

ডেটাবেস রিসেট করতে (reset local demo data): `npm run seed:local`, তারপর dev server আবার চালু করুন।

## Supabase setup (বাস্তব ডেটাবেস)

1. Create a Supabase project.
2. SQL Editor → run `supabase/migrations/0001_init.sql` (or `supabase db push`).
3. Copy `.env.example` to `.env.local` and fill `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`.
4. `npm run seed` (use `npm run seed -- --reset` to wipe and reseed).
5. For phone-OTP login: Authentication → Providers → Phone, configure an SMS provider. Only phone numbers
   present in the `users` table can sign in; their role comes from that table.

`npm run verify:sql` applies the migration to an in-process Postgres (PGlite), loads the seed and tests the
`create_prescription`, `dispense_prescription` and `receive_stock` functions — no Supabase account needed.

## Environment variables

See [.env.example](.env.example). All are optional for the demo. **Never commit `.env.local`.**
`SESSION_SECRET` (16+ random characters) is required in production when `DEMO_MODE=false`.

## Seed data

- 2 facilities: রাজশাহী মেডিকেল কলেজ হাসপাতাল, রাজশাহী সদর হাসপাতাল
- Demo users: 1 doctor, 1 pharmacist, 1 admin (+ a second doctor and pharmacist at Sadar Hospital so both
  facilities have history)
- 20 featured patients with Bangla names + 100 background patients for realistic history
  (demo patient: Health ID `BD1000000001`, phone `01712345678` → last 4 digits `5678`)
- 224 medicine rows (≈90 generic/strength/form combinations × common Bangladeshi brands)
- Stock for both facilities, ~2 weeks of prescriptions and dispenses (~31% with an antibiotic)
- Deliberately suspicious patterns:
  1. A patient replied `0` to a receipt SMS (flagged SMS + open complaint)
  2. Sadar Hospital pharmacist dispensed ~4–5× their normal daily quantity yesterday
  3. Amoxicillin at Sadar Hospital is 300 units lower than the stock ledger explains
  4. The same patient received ciprofloxacin twice within 7 days at two facilities

## Design decisions (নোট)

- **Zero-setup local store.** The brief asks for Supabase; it is fully supported, but a local in-memory
  store (persisted to `.data/`) is used automatically when no Supabase keys are set, so the demo always runs.
  On Vercel, use Supabase — serverless instances do not share the local store.
- **Security model.** RLS is enabled on every table with no policies; only server code with the service-role
  key touches data and checks roles itself. Supabase Auth is used only to prove phone numbers. Sessions are
  HMAC-signed httpOnly cookies.
- **Atomic writes.** Creating a prescription, dispensing and receiving stock are Postgres functions (one
  transaction each). Dispensing locks the prescription row, so two counters cannot use one code.
- **Codes.** 4 digits are unique among *active* prescriptions only; verification always also needs the
  last 4 digits of the patient's phone. A code is consumed even on a partial dispense.
- **Added tables** beyond the brief: `stock_movements` (ledger, needed to detect stock mismatches) and
  `complaints` (created by a `0` reply).
- **Quantities.** `dose × times/day × days` for tablets/capsules/sachets; 1 pack for syrups, creams, inhalers.
  Always editable by the doctor.
- **Brand names** in the seed are for demo only and must be checked against the DGDA register.
- **PWA.** Manifest + a small service worker (production builds only). API responses are never cached.
- **Medicine search** is one pure scorer (`lib/match.ts`: prefix, substring, small-typo tolerance, strength
  boost, Bangla aliases such as সেটিরিজিন → Cetirizine) over the cached catalogue, so both DB drivers behave the
  same. The AI phase reuses it to match spoken/handwritten names.
- **QR** encodes the public link `/p/{code}`. The pharmacy still needs the patient's last 4 phone digits, so a
  photographed QR alone cannot be used to collect medicine.
- **Only doctors write prescriptions.** Admins can open the doctor screens to look around but cannot save.
  Doctors can only open their own prescriptions' pages.
- New patients without a Health ID get one generated (`BD` + 10 digits).
- **Verification** looks up code + last 4 phone digits. Because codes are reused once a prescription is no
  longer active, an old dispensed/expired match is still returned so the pharmacist sees "আগেই ব্যবহৃত" /
  "মেয়াদ শেষ" rather than "পাওয়া যায়নি". Lookups are rate-limited to 30 per 10 minutes per staff account
  (in-memory, per server instance — use a shared store if you run several instances).
- **Partial dispensing** is allowed (per-medicine checkbox + quantity, capped by prescription and stock), but the
  code is consumed by the first dispense. The receipt SMS lists exactly what was handed over.
- **Replies.** `0` (or Bangla `০`) to a receipt flags it and opens one complaint (repeat replies don't duplicate).
  Live gateways post to `/api/sms/inbound` with `SMS_INBOUND_SECRET`; the reply attaches to the latest receipt
  sent to that number. `/demo/phone` and its API exist only when `DEMO_MODE=true`, since they show SMS for any
  number.
- Admins can open the pharmacy screens and switch facilities on the stock page, but only pharmacists can
  dispense or receive stock (at their own facility).

## Project layout

```
app/                 pages and API routes (App Router)
components/          shared UI (header, icons)
lib/db/              data access: Supabase + local drivers behind one interface
lib/seed/            deterministic seed generator + medicine catalogue
lib/session.ts       signed-cookie sessions (Edge + Node)
middleware.ts        role-based route protection
supabase/migrations  SQL schema + RPC functions
scripts/             seed + SQL verification
```

# Bigg Boss Malayalam 8 — Unofficial Fan Voting Application

A cinematic, mobile-first single-page fan voting web application built with **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **Supabase** (PostgreSQL, Auth, Row Level Security, Storage, and Edge Functions).

> **Disclaimer:** This is an unofficial fan-created voting platform. It is not affiliated with, endorsed by, or connected to the official Bigg Boss television programme or its broadcaster. Votes on this platform are for entertainment purposes only and do not influence the official show.

---

## Features

- **Cinematic Stage Interface:** Dark `#080808` canvas, animated gold (`#D4AF37`) & broadcast crimson (`#E50914`) spotlights, glassmorphic navigation, skeleton loaders, and reduced-motion support.
- **Google OAuth Authentication:** Powered by Supabase Auth (`signInWithOAuth({ provider: "google" })`) with persistent sessions, profile display, and seamless post-login return to the selected contestant.
- **Strict One User = One Vote Enforcement:**
  - `UNIQUE` constraint on `votes.user_id`.
  - Direct `INSERT`/`UPDATE`/`DELETE` on `votes` and `profiles` revoked from `anon` and `authenticated` roles.
  - Atomic PostgreSQL RPC `public.cast_vote(p_contestant_id)` with `pg_advisory_xact_lock`, per-user sliding-window rate limiting (`private.vote_rate_limits`), voting status check, and active contestant validation.
  - Optional `cast-vote` Edge Function for Edge-layer IP/user burst throttling and Turnstile verification.
- **Live Voting Results:** Ranked standings with animated progress bars, auto-refresh every 20 seconds while the tab is visible, and an admin-controlled `results_public` visibility toggle.
- **Protected Admin Control Room:** Role-verified (`profiles.role = 'admin'` checked server-side via `private.is_admin()`) console to add/edit/activate/deactivate/delete contestants, upload contestant photographs to Supabase Storage (`contestants` bucket), open/close voting, toggle public results, inspect recent voting activity, and export results as CSV.

---

## Project Structure

```text
├── public/placeholders/          # 5 initial placeholder finalist SVG portraits
├── supabase/
│   ├── functions/cast-vote/      # Supabase Edge Function (JWT + rate limit + Turnstile)
│   └── migrations/               # PostgreSQL schema, RLS, RPCs, storage & seed data
├── src/
│   ├── components/               # Header, HeroSection, ContestantGrid, ResultsSection, Modals, Footer
│   ├── lib/supabase.ts           # Supabase client initialization
│   ├── services/votingService.ts # Data queries, RPC calls, Storage uploads, CSV export
│   ├── types/database.ts         # TypeScript interfaces
│   ├── App.tsx                   # Single-page coordinator
│   └── index.css                 # Theme tokens & stage utility classes
├── .env.example                  # Client environment template
└── vercel.json                   # Vercel SPA rewrite & security headers
```

---

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your Supabase project values (only public keys — **never** place `service_role` or `sb_secret_*` keys in `VITE_*` variables):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-key
VITE_TURNSTILE_SITE_KEY=
```

### 3. Apply Database Schema

Run `supabase/migrations/20261211000001_initial_schema.sql` in your Supabase project (already applied to the linked `Bigboss8` project, or via Supabase CLI `supabase db push` / SQL Editor on a fresh project).

### 4. Configure Supabase Authentication (Google OAuth)

1. **Enable Google OAuth (for voters & admin, free up to 50,000 MAU):**
   - Create an OAuth 2.0 Client ID in **Google Cloud Console** (`APIs & Services → Credentials`).
   - Add Supabase's callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) as an **Authorized redirect URI**.
   - Open **Supabase Dashboard → Authentication → Sign In / Providers → Google**, toggle it ON, and paste your Google **Client ID** and **Client Secret**.
   - Under **Authentication → URL Configuration**, add `http://localhost:5173/**` (for local dev) and your Vercel domain (`https://your-app.vercel.app/**`) to **Redirect URLs**.
2. **Create an Admin Account:**
   - Sign in once with your Google account on the site.
   - Promote that user to admin via SQL Editor (only `postgres` / `service_role` can modify `profiles.role`):
     ```sql
     UPDATE public.profiles
     SET role = 'admin'
     WHERE id = '<YOUR_USER_UUID>';
     ```

### 5. Deploy the Edge Function (Optional Extra Layer)

```bash
supabase functions deploy cast-vote
```

### 6. Run Locally

```bash
npm run dev
```

---

## Anti-Abuse & Security Notes

- **Phone OTP vs. Human Uniqueness:** Requiring one verified phone number per account raises the cost of bulk fake accounts, **but it does not guarantee one human per vote** (an individual with access to multiple phone numbers or SIMs could register separate accounts).
- **Defense-in-Depth Controls Included:**
  - Server-side `UNIQUE(user_id)` constraint on `public.votes`.
  - Transaction-scoped advisory locks (`pg_advisory_xact_lock`) preventing concurrent duplicate submissions.
  - Sliding-window rate limiting at both the Edge Function (`cast-vote`) and PostgreSQL (`private.vote_rate_limits`) layers.
  - Role escalation prevention (`REVOKE INSERT/UPDATE/DELETE` on `profiles` + `trg_prevent_role_self_escalation`).
  - Optional Cloudflare Turnstile CAPTCHA verification on login and vote submission.

---

## Deploying to Vercel

1. Push this repository to GitHub.
2. Import the project in **Vercel** (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
3. Add environment variables in **Vercel Project Settings → Environment Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_TURNSTILE_SITE_KEY` (optional)
4. Add your deployed Vercel domain (`https://your-app.vercel.app`) to **Supabase Dashboard → Authentication → URL Configuration → Site URL / Redirect URLs**.
5. Deploy.

# Rotaract District 3131 — Full Platform Brief

**Document type:** Inside-out product & operations brief  
**Audience:** District leadership, IT ops, developers  
**As of:** 30 November 2026 (RIY 2026–27 / REIGN)  
**Live site:** https://www.rotaractdistrict3131.org

---

## 1. What this platform is

**Rotaract District 3131** runs a single Next.js application that is both:

1. **Public district website** — brand, council, clubs, events, calendar, resources, sponsorship, contact  
2. **Authenticated district ERP** — monthly STAR reporting, Blue Book, DRR citations, clubs/members, events ops, council scores, jobs, and exports  

| Field | Value |
|--------|--------|
| Official name | Rotaract District 3131 |
| Theme | **REIGN** |
| Rotary / Rotaract year | **RIY 2026–27** |
| DRR | Dr. Karishma Awari |
| Tagline | Rotaract Empowering Individuals for Growth and Networking |
| Support | support@rotaract3131.org |
| Codebase / GitHub | `The-Hobbit-hk/Assignment-Submission-portal` (package name `joineazy-dashboard` is legacy) |

Identity source: `src/config/site.ts`

---

## 2. Architecture at a glance

```
┌─────────────────────────────────────────────────────────────┐
│  Users (clubs, council, secretaries, admins, public)        │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTPS
┌───────────────────────────▼─────────────────────────────────┐
│  Vercel (team rotaract7)                                    │
│  Project: assignment-submission-portal · region bom1 (Mumbai)│
│  Next.js 15 App Router + API routes · Web Analytics         │
└─────────────┬───────────────────────────────┬───────────────┘
              │                               │
              ▼                               ▼
┌─────────────────────────┐     ┌─────────────────────────────┐
│  Supabase Postgres      │     │  Cloudflare R2 (+ optional │
│  All app data (Prisma)  │     │  Supabase Storage legacy)  │
└─────────────────────────┘     └─────────────────────────────┘
```

| Layer | Service | Purpose |
|--------|---------|---------|
| App + API | **Vercel** — `rotaract7` / `assignment-submission-portal` | Hosting, serverless API, analytics |
| Database | **Supabase Postgres** | Users, clubs, reports, bluebook, citations, events, etc. |
| Files | **Cloudflare R2** (primary for new uploads) | Proofs, photos, report attachments |
| Auth | **NextAuth v5** (Credentials + JWT) | Login sessions stored as JWT; users in Postgres |
| Source of truth for deploys | **GitHub `main`** | Push → Vercel production build |

**Not used for the live ERP:** Render.  
**Paused / legacy Vercel:** old project `rotaractweb` on *Harshvardhan Kale's projects* — do not treat as live.

Domains:

- https://www.rotaractdistrict3131.org (primary)  
- https://rotaractdistrict3131.org  
- https://assignment-submission-portal-rho.vercel.app  

---

## 3. Tech stack

| Layer | Choice | Notes |
|--------|--------|--------|
| Framework | Next.js **15.5** (App Router) | `src/app` |
| UI | React **19**, Tailwind **v4**, Radix/shadcn-style components | |
| Language | TypeScript 5 | |
| Auth | next-auth **5** (beta) + Prisma adapter | Credentials provider; JWT sessions |
| ORM | Prisma **7** + `@prisma/adapter-pg` | Client generated under `src/generated/prisma` |
| Server data | TanStack Query | Dashboard fetching/mutations |
| Client UI state | Zustand | Light UI state only |
| Validation | Zod | API/body validation |
| Exports | ExcelJS, PDFKit, PptxGenJS | District/reporting exports |
| Images | Sharp | Compression before upload |
| Analytics | `@vercel/analytics/next`, Speed Insights | Root layout |

Build on Vercel: `npm run vercel-build` → `prisma generate && next build` (`vercel.json`).

---

## 4. Application surface

### 4.1 Public site — `(site)/`

| Path | Purpose |
|------|---------|
| `/` | Home / hero / district presence |
| `/about` | About district / REIGN |
| `/council` | District council roster |
| `/clubs` | Clubs directory by zone |
| `/clubs/scores` | Public / club-facing score views (as gated) |
| `/events`, `/calendar` | Events + calendar (optional Google ICS sync) |
| `/resources`, `/sponsorship`, `/contact` | Content pages |

Nav: `src/config/site-navigation.ts`

### 4.2 Auth — `(auth)/`

| Path | Purpose |
|------|---------|
| `/login` | Credentials login (primary entry) |
| `/register` | Self-registration (off unless env flag) |
| `/forgot-password` | UI stub — no full email reset backend |

Portal chips on home (council / secretary / club / reporting / admin): `src/config/portals.ts`

### 4.3 Dashboard ERP — `(dashboard)/dashboard/...`

Major areas (exact menu depends on role via `getNavigationForRole` in `src/lib/roles.ts`):

| Area | Typical routes | Purpose |
|------|----------------|---------|
| Reporting (STAR) | `/dashboard/reporting/*` | Monthly admin + events reports, year status, dues, dashboards |
| Blue Book | `/dashboard/bluebook/*` | Club submissions + council My Bluebook / assignment / review |
| Citations | `/dashboard/citations/*` | DRR citation definitions, My Citations, review, standings |
| Clubs / Members | `/dashboard/clubs`, `/dashboard/members` | Roster, profiles, dues proof |
| Events | `/dashboard/events` | Create/manage events, gallery, minutes |
| Council scores | `/dashboard/council-scores` | Live leaderboard |
| Jobs | `/dashboard/jobs` | Job board |
| Reports / export | `/dashboard/reports` | District CSV/Excel/PDF exports |
| Users / profile | `/dashboard/users`, profile | Account admin / self profile |
| Command Center | admin-gated | District ops overview |

### 4.4 API — `src/app/api/`

REST-style route handlers grouped by domain: `auth`, `reporting`, `bluebook`, `citations`, `clubs`, `members`, `events`, `council`, `jobs`, `reports`, `storage`, `users`, `admin`, `dashboard`, `profile`.

Edge guard: `src/middleware.ts` (NextAuth; public prefixes; login rate limits).

---

## 5. Authentication & roles

### 5.1 How login works

1. User signs in with email + password (bcrypt hashes in `User`).  
2. NextAuth issues a **JWT** with `id`, `role`, `clubId`, `mustChangePassword`.  
3. If `mustChangePassword` is true (seeded / reset accounts), **ForcePasswordReset** blocks the dashboard until password change via `/api/auth/change-password`.  
4. Self-registration is **disabled** unless `ALLOW_SELF_REGISTRATION=true`.

Key files: `src/lib/auth.ts`, `src/components/auth/force-password-reset.tsx`, `src/types/next-auth.d.ts`

### 5.2 Roles

| Role | Who |
|------|-----|
| `SUPER_ADMIN` | District super admins |
| `DISTRICT_ADMIN` | District admins |
| `DISTRICT_SECRETARY` | District Secretary track |
| `REPORTING_SECRETARY` | Reporting Secretary |
| `COUNCIL_MEMBER` | District council board |
| `CLUB_PRESIDENT` | Club portal (president login) |
| `CLUB_SECRETARY` | Club portal (secretary login) |
| `MEMBER` | Limited member (rare for portal ops) |

Capability matrix: `src/lib/roles.ts`

### 5.3 What each persona can do

| Persona | Typical roles | Can do |
|---------|---------------|--------|
| **Club** | President / Secretary | STAR monthly reporting; members / my club; **My Citations** (submit proof); club scores; jobs. Not council Blue Book standings admin. |
| **Council** | Council Member (+ DS/Reporting Sec as participants) | **My Bluebook** (monthly package + assigned tasks); council scores; profile; jobs. |
| **Reporting Secretary** | `REPORTING_SECRETARY` (+ admins) | All-club reporting matrix / year status; dues; reporting dashboards; club/member oversight; exports. Reporting window effectively always open for this role. |
| **District Secretary** | `DISTRICT_SECRETARY` (+ admins) | Assign & review Blue Book (club + council); council overview; events; exports; reporting oversight. |
| **Admin** | Super / District Admin | Full ops: users, citations manage/review, clubs, members, events, reporting, Blue Book, exports. |

Email-based overlays also exist (e.g. zonal reps → zone reporting view; treasurer → dues; PA officers → jobs).

---

## 6. Core product modules (deep dive)

### 6.1 Monthly reporting (STAR)

Clubs submit two report types per month:

- **ADMIN** monthly report  
- **EVENTS** monthly report  

**Window (IST):** For report month **M**, submissions open **1st 00:00 → 10th 23:59:59.999 IST of month M+1**.

Other behaviour:

- First reportable month for a club is tied to when that club got portal access (login / account timing).  
- Clubs with **3+ missed** months can be marked inactive for the RIY.  
- Year status matrix (Jul–Jun) for admins / Reporting Sec / District Sec.  
- District dues tracking and proof uploads.  
- Testing bypass: `BYPASS_SUBMISSION_WINDOWS=true` (never leave on in production).

Key files: `src/lib/reporting.ts`, `src/lib/reporting-window.ts`, `src/lib/reporting-year-matrix.ts`

### 6.2 Blue Book

Two tracks:

| Track | Models | Who |
|--------|--------|-----|
| **Club** | `BluebookTask`, `BluebookSubmission` | Clubs submit; District Secretary reviews/scores |
| **Council** | `BluebookCycle`, `CouncilBluebookReport`, `CouncilBluebookAssignment` | Council members submit monthly package + per-task proofs; DS reviews |

**Council cycle (IST):** Month opens **1st 00:00** and closes **last day 23:59:59.999**.

Council UX: `/dashboard/bluebook/my-tasks`  
DS: assignment portal + council overview + member review.

Key files: `src/lib/bluebook-cycle.ts`, `src/lib/council-bluebook.ts`, `src/components/bluebook/*`

### 6.3 DRR Citations (RIY 2026–27)

- Criteria seeded from `src/lib/drr-citations-riy-2026.ts` (points, cadence, due dates as IST end-of-day).  
- Clubs get **assignments** → upload proof → submit → DRR/admin review → standings.  
- Statuses: ASSIGNED → DRAFT → SUBMITTED → APPROVED / REJECTED; past-due open items → **Incomplete (`EXPIRED`)**.  
- Urgency helpers use **IST calendar days** (same calendar day = “expires today”).

Key files: `src/lib/citations-shared.ts`, `/dashboard/citations/*`

### 6.4 Clubs & members

- Official active roster for reporting: `src/lib/district-clubs-data.ts` + DB `Club.status`.  
- Members with roles PRESIDENT / SECRETARY / etc.; dues paid + proof.  
- Club About text is preserved on roster sync (do not wipe club-written descriptions).  
- ~75 active official clubs in current RIY ops (inactive roster separate).

### 6.5 Events & calendar

- District and club events, gallery, minutes, public registration.  
- Optional Google Calendar ICS import for installations / district calendar (`GOOGLE_CALENDAR_*` env).

### 6.6 Council scores & jobs

- Monthly `CouncilScore` for clubs/members → live leaderboard.  
- Job postings for district talent / PA officer workflows.

### 6.7 Exports

Excel / PDF / PPT / CSV for reporting and district reports (`exceljs`, `pdfkit`, `pptxgenjs`).

---

## 7. Notifications & UX gates

Mounted in `src/components/layout/dashboard-shell.tsx`:

| Alert | Audience | Behaviour |
|--------|----------|-----------|
| **ForcePasswordReset** | Any user with `mustChangePassword` | Non-dismissible until password changed |
| **CitationExpiryAlert** | Club users who submit citations | Popup when open DRR citations expire within **7 IST days** (not already passed). Dismiss once per IST day. |
| **BluebookCouncilAlerts** | Council Blue Book participants | (1) Review result when DS marks submission; (2) Deadline when cycle closes within 7 IST days. Review takes priority. |

My Citations also shows per-citation last-submission / expiry labels and a high-contrast banner for soon-expiring items.

---

## 8. Timezone rules (non-negotiable)

Everything operational uses **Asia/Kolkata**.

Helpers: `src/lib/timezone.ts` (`istWallTime`, `istCalendarParts`, `istDaysUntil`, `formatIstDate*`).

| Domain | Rule |
|--------|------|
| STAR reporting | 1–10 IST of the month after the report period |
| Blue Book cycle | Full calendar month IST |
| Citation due dates | Seeded as end-of-day IST; “days left” = IST calendar day math |
| Alert dismiss keys | Once per IST calendar day (`en-CA` date key) |

---

## 9. Data model (main entities)

Schema: `prisma/schema.prisma`

| Model | Purpose |
|--------|---------|
| `User` | Login identity, role, clubId, mustChangePassword |
| `Club` | Official clubs (zone, status, charter) |
| `Member` | Club / council roster people |
| `ReportingPeriod` | Opens/closes for a report month |
| `MonthlyReport` | ADMIN / EVENTS monthly submissions + dues proofs |
| `Event` (+ gallery, registrations) | Events pipeline |
| `CitationDefinition` / `CitationAssignment` | DRR criteria + club work |
| `BluebookTask` / `BluebookSubmission` | Club Blue Book |
| `BluebookCycle` / `CouncilBluebookReport` / `CouncilBluebookAssignment` | Council Blue Book |
| `CouncilScore` | Scoring / leaderboard |
| `JobPosting` | Jobs |
| `Activity` | Activity feed |

Auth scaffolding tables (`Account`, `Session`, `VerificationToken`) exist; runtime sessions are JWT-based.

---

## 10. Environment variables (categories only)

Never commit secrets. Live values live in **Vercel → rotaract7 → assignment-submission-portal → Environment Variables**.

| Category | Names |
|----------|--------|
| Postgres | `DATABASE_URL` (pooler), `DIRECT_URL` (migrations/scripts) |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_UPLOAD_BUCKET` |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_PUBLIC`, `R2_BUCKET_PRIVATE`, `R2_PUBLIC_BASE_URL`, `R2_NEW_UPLOADS` |
| Auth / URL | `AUTH_SECRET`, `AUTH_URL`, `AUTH_TRUST_HOST`, `NEXT_PUBLIC_APP_URL` |
| Calendar | `GOOGLE_CALENDAR_ICS_URL`, filters |
| Flags | `BYPASS_SUBMISSION_WINDOWS`, `ALLOW_SELF_REGISTRATION`, `REPORTING_ALWAYS_OPEN_EMAILS` |
| Seed-only (local) | `SEED_ADMIN_*`, `SEED_COUNCIL_PASSWORD` — not for production runtime |

`AUTH_URL` and `NEXT_PUBLIC_APP_URL` must match the live domain (`https://www.rotaractdistrict3131.org`).

---

## 11. Deploy & ops runbook

### 11.1 Normal code deploy

1. Commit locally.  
2. `git push origin main` to GitHub.  
3. Vercel team **rotaract7** project **assignment-submission-portal** builds production.  
4. Verify https://www.rotaractdistrict3131.org  

### 11.2 Database schema changes

Prisma schema is **not** auto-migrated on Vercel build. Run locally / CI against `DIRECT_URL`:

```bash
npm run db:deploy
```

### 11.3 Backups

Scripts under `scripts/` (`backup:db`, `backup:storage`, etc.). Keep local backup folders; do not delete district backup trees without explicit instruction.

### 11.4 Analytics

Web Analytics + Speed Insights are wired in `src/app/layout.tsx` (`@vercel/analytics/next`). Dashboard: Vercel → project → **Analytics**.

---

## 12. Repo map (where to look)

| Concern | Path |
|---------|------|
| Brand / site identity | `src/config/site.ts` |
| Roles & nav | `src/lib/roles.ts`, `src/types/auth.ts` |
| Timezone | `src/lib/timezone.ts` |
| Reporting windows | `src/lib/reporting.ts`, `src/lib/reporting-window.ts` |
| Blue Book cycles | `src/lib/bluebook-cycle.ts` |
| Citations shared logic | `src/lib/citations-shared.ts` |
| Club roster seed | `src/lib/district-clubs-data.ts` |
| Prisma schema | `prisma/schema.prisma` |
| Deploy notes | `DEPLOYMENT.md`, `docs/vercel-account-migration.md` |
| R2 / storage | `docs/cloudflare-r2-storage.md` |
| This brief | `docs/platform-brief.md` |

---

## 13. Known boundaries / out of scope today

- Full email-based “forgot password” delivery is not a complete production mailer flow.  
- Finance / documents / settings modules remain placeholders where noted in older requirements docs.  
- Agent tooling may still see the **old** paused Vercel team; **live** ops are always **rotaract7 / assignment-submission-portal**.  
- Treat `REQUIREMENTS.md` year headers as historical if they disagree with `siteConfig` (RIY **2026–27** wins).

---

## 14. One-page summary

**Rotaract District 3131** runs REIGN (RIY 2026–27) on a Next.js 15 ERP + public site, hosted on **Vercel (`rotaract7`)**, data on **Supabase Postgres**, files on **Cloudflare R2**, auth via **NextAuth credentials**. Clubs report monthly (STAR, 1–10 IST), submit DRR citations, and manage members; council submits Blue Book by month-end IST; District / Reporting Secretaries review, export, and oversee. Push to GitHub `main` deploys production to **www.rotaractdistrict3131.org**.

---

*End of platform brief.*

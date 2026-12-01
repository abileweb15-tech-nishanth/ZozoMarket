# ZozoMarket — Email Marketing Frontend

Production-ready Email Marketing SaaS web application built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS v4**, **Framer Motion**, **Recharts**, **Lucide Icons**, and **shadcn/ui**.

## Key Capabilities & Route Structure

- **Editorial Public Homepage (`/`) & Self-Service Onboarding (`/signup`, `/login`)**: Art-directed public landing page, 3-step workspace & sender setup, and optional Google reCAPTCHA v2/v3 protection.
- **Dashboard (`/dashboard`) & Campaign Calendar (`/calendar`)**: Live KPI cards, mail-source filtering (`All mail`, `Campaigns only`, `Automations only`), date-synced trend charts, and monthly/list dispatch calendar.
- **Contacts (`/contacts`), Dynamic Segments (`/contacts/lists`) & Tags (`/contacts/tags`)**: Full subscriber CRM with CSV import/export, cascade-renaming tags, and live-preview dynamic segments.
- **Forms & Landing Page Builder (`/forms` & `/f/[slug]`)**: Split-pane visual form & landing page builder (`Fields`, `Design`, `Settings`, `Publish`), standalone `/f/[slug]` hosted pages, conflict-free Shadow DOM JS & WordPress embeds, domain allowlisting, and CSV submission exports.
- **Visual Email Builder (`/email/builder`) & Templates (`/email/templates`)**: 4-tab toolkit (`Blocks`, `Layouts`, `Style`, `Media`), `Content | Style` block inspector with 4-sided padding and per-column styling, direct drag-and-drop into multi-column slots, merge tags, and brand-synced starter layouts.
- **Email Campaigns (`/email/campaigns`) & Automations (`/email/automations`)**: Broadcast scheduling, test sends, visual branching workflows (`If / else`, delays, link-click triggers), and real-time **Pending Trigger Approval** notifications.
- **Email Analytics & AWS SES CloudWatch (`/analytics`)**: Dual workspace DB analytics and live Amazon CloudWatch SES hourly/daily telemetry with 1-click **Save as PDF** and **CSV** report exports.
- **In-App Documentation Portal (`/documentation`)**: Live searchable documentation viewer rendering `../documentation/*.md` with Mermaid diagrams, table of contents, and image zoom lightbox.

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript
- **Styling & Motion**: Tailwind CSS v4 (`@tailwindcss/postcss`), Framer Motion, `next-themes` (Light & Dark modes)
- **UI & Charts**: shadcn/ui (`@base-ui/react`), Recharts, Sonner toasts, Lucide icons
- **API Client**: `lib/api.ts` communicating with the FastAPI backend (`NEXT_PUBLIC_API_URL`, default `http://localhost:8000/api/v1`)

## Getting Started

### 1. Start the Backend API First
From `../zozomarket-backend`:
```powershell
.\.venv\Scripts\activate
python -m uvicorn app.main:app --reload --port 8000
```

### 2. Install & Run Frontend Dev Server
```powershell
pnpm install
pnpm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the public homepage, [http://localhost:3000/dashboard](http://localhost:3000/dashboard) for the workspace app, or [http://localhost:3000/documentation](http://localhost:3000/documentation) for the live platform docs.

### 3. Typecheck & Production Build
```powershell
pnpm exec tsc --noEmit
pnpm run build
pnpm run start
```

## Platform & Developer Documentation

All user and developer documentation lives in [`../documentation/`](../documentation/) and is served live at `/documentation`:

- [01 — Welcome to ZozoMarket](../documentation/01-introduction.md)
- [02 — Quick Start Guide](../documentation/02-quick-start.md)
- [03 — AWS Setup & Configuration](../documentation/03-aws-setup-and-configuration.md)
- [04 — AWS IAM Policies & Troubleshooting](../documentation/04-aws-iam-policies.md)
- [05 — User Guide: Every Feature Explained](../documentation/05-user-guide-features.md)
- [06 — Forms & Landing Pages Builder Guide](../documentation/06-forms-and-landing-pages.md)
- [07 — Developer Guide & API Reference](../documentation/07-developer-guide.md)

# Developer Guide

This reference covers local development setup, database migrations, environment configuration, automated testing, production builds, and the complete ZozoMarket REST API.

---

## 1. System Architecture

| Layer | Technology Stack | Default URL / Port | Directory |
| --- | --- | --- | --- |
| **Backend API** | FastAPI + SQLAlchemy 2.0 (Async) + Pydantic v2 + Alembic + SQLite / PostgreSQL | `http://localhost:8000` | `zozomarket-backend/` |
| **Frontend Web App** | Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + Framer Motion + Recharts | `http://localhost:3000` | `zozomarket-frontend/` |
| **Public Routes** | Editorial Homepage (`/`), Self-Service Signup (`/signup`), Public Hosted Forms (`/f/[slug]`) | `http://localhost:3000` | `zozomarket-frontend/app/` |
| **Documentation Portal** | Markdown files rendered dynamically via Next.js Server Components + Mermaid + Lightbox | `http://localhost:3000/documentation` | `documentation/` |

---

## 2. Local Development Setup

### Backend (`zozomarket-backend`)

```powershell
cd zozomarket-backend
.\.venv\Scripts\activate
pip install -e ".[dev]"
alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

> [!NOTE]
> For zero-config local development with SQLite (`zozomarket.db`), `AUTO_CREATE_TABLES=true` creates tables automatically on startup. When upgrading an existing PostgreSQL or SQLite database across releases (such as `forms.design`, `forms.allowed_domains`, and `users.avatar_url`), always run `alembic upgrade head`.

### Frontend (`zozomarket-frontend`)

```powershell
cd zozomarket-frontend
pnpm install
pnpm run dev
```

- **Public Homepage:** `http://localhost:3000`
- **Workspace Dashboard:** `http://localhost:3000/dashboard`
- **In-App Documentation Portal:** `http://localhost:3000/documentation`
- **Interactive FastAPI Swagger UI:** `http://localhost:8000/docs`

---

## 3. Environment Variables (`zozomarket-backend/.env`)

All backend settings are typed and validated via Pydantic Settings in `app/core/config.py`.

### Core & Database

| Variable | Default | Description |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `development`, `test`, `staging`, or `production` |
| `SECRET_KEY` | *(dev placeholder)* | Signing & AWS credential encryption secret (must be ≥ 32 random chars in `production`) |
| `DATABASE_URL` | `sqlite+aiosqlite:///./zozomarket.db` | Async SQLite (local dev/tests) or `postgresql+asyncpg://...` (production) |
| `PUBLIC_BASE_URL` | `http://localhost:8000` | Public API base URL used in open pixels, click redirects, form embeds, and media links |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed frontend origin (automatically merged into `CORS_ORIGINS`) |
| `CORS_ORIGINS` | `["http://localhost:3000","http://127.0.0.1:3000"]` | Allowed browser origins (note: `/api/v1/public/*` form embed endpoints also support cross-origin embeds enforced per-form via `allowed_domains`) |

### Authentication, Sessions & Google reCAPTCHA

| Variable | Default | Description |
| --- | --- | --- |
| `SIGNUP_ENABLED` | `true` | Enables self-service `/signup` registration (`POST /api/v1/auth/signup`) |
| `ACCESS_TOKEN_MINUTES` | `15` | JWT access token lifetime in minutes |
| `REFRESH_TOKEN_DAYS` | `7` | Refresh token lifetime in days |
| `SESSION_IDLE_MINUTES` | `0` | Optional client inactivity auto-logout (`0` = browser-session lifetime) |
| `RECAPTCHA_ENABLED` | `false` | Enforces Google reCAPTCHA verification on `/auth/login` and `/auth/signup` |
| `RECAPTCHA_VERSION` | `v2` | `v2` (`"I'm not a robot"` checkbox) or `v3` (invisible score-based) |
| `RECAPTCHA_SITE_KEY` | `""` | Public site key exposed via `GET /api/v1/auth/config` |
| `RECAPTCHA_SECRET_KEY` | `None` | Server-side secret key (required in `production` when `RECAPTCHA_ENABLED=true`) |
| `RECAPTCHA_MIN_SCORE` | `0.5` | Minimum score threshold when `RECAPTCHA_VERSION=v3` |

### Email Delivery, Media & Background Workers

| Variable | Default | Description |
| --- | --- | --- |
| `EMAIL_PROVIDER` | `console` | `console` (local logging), `ses` (Amazon SES v2), or `resend` |
| `SCHEDULER_ENABLED` | `true` | Runs inline async scheduler polling due campaigns & automation wait steps |
| `TASK_BACKEND` | `inline` | `inline` (single-process asyncio) or `celery` (Redis + Celery worker/beat) |
| `SQS_WORKER_ENABLED` | `true` | Polls workspace `zozomarket-ses-events-queue` for real-time SES delivery/open/click/bounce events |
| `MEDIA_ROOT` | `./storage/media` | Local storage directory for uploaded media and avatars when S3 is disabled |
| `WEBHOOK_SECRET` | `None` | HMAC secret for inbound webhook verification (required in `production`) |

---

## 4. Testing, Typechecking & Production Builds

### Backend Test Suite & Linting

```powershell
cd zozomarket-backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\alembic.exe heads
```

### Frontend Typecheck & Production Build

```powershell
cd zozomarket-frontend
pnpm exec tsc --noEmit
pnpm run build
pnpm run start
```

---

## 5. FastAPI REST API Reference (`/api/v1`)

All JSON endpoints return standardized `{ "success": true, "data": ... }` envelopes. Full OpenAPI schemas are served at `/docs` and `/redoc`.

| Module | Prefix | Key Endpoints & Capabilities |
| --- | --- | --- |
| **Auth & Profile** | `/api/v1/auth` | `GET /config`, `POST /signup`, `POST /login`, `POST /refresh`, `GET /me`, `PATCH /me`, `POST /me/password`, `POST /me/avatar`, `DELETE /me/avatar` |
| **Workspace & AWS** | `/api/v1/workspace` | `GET/PATCH /workspace`, `POST /workspace/logo`, `PUT /workspace/aws` (auto-provisions SES Config Set, SNS, SQS, CloudWatch & S3) |
| **Dashboard & Calendar** | `/api/v1/dashboard` · `/calendar` | `GET /dashboard`, `GET /dashboard/kpis?windowDays=...`, `GET /calendar`, `GET /calendar/upcoming` |
| **Campaigns** | `/api/v1/campaigns` | CRUD, `/estimate`, `/test`, `/send`, `/schedule`, `/unschedule`, `/duplicate` |
| **Templates** | `/api/v1/templates` | CRUD, `/preview`, `/preview.html`, `/render`, `/duplicate`, `/categories` |
| **Contacts, Tags & Segments** | `/api/v1/contacts` · `/tags` · `/segments` | Contact CRUD, CSV `/import` & `/export`, bulk tag/delete, Tag CRUD with cascade rename, Segment CRUD + `/preview` & `/contacts` |
| **Forms (Authenticated)** | `/api/v1/forms` | Form & Landing Page CRUD, `GET /forms/{id}/submissions`, `GET /forms/{id}/export` (formula-safe CSV download) |
| **Public Forms & Embeds** | `/api/v1/public` | `GET /public/forms/{slug}`, `POST /public/forms/{slug}/view`, `POST /public/forms/{slug}/submit` (JSON & HTML form-urlencoded, `20/min` IP rate limit, `allowed_domains` check), `GET /public/forms/{slug}/embed.js` (Shadow DOM widget), `GET /public/pages/{slug}` |
| **Automations & Approvals** | `/api/v1/automations` | Workflow graph CRUD, `/validate`, `/activate`, `/pause`, `/execution-flow`, plus trigger approvals: `GET /approvals/pending`, `POST /approvals/{id}/approve`, `POST /approvals/{id}/reject`, `POST /approvals/bulk` |
| **Media** | `/api/v1/media` | Multipart image upload (S3 or local storage), list, rename, delete |
| **Analytics & CloudWatch** | `/api/v1/analytics` | `GET /overview`, `GET /performance` (`source=all\|campaigns\|automations`), `GET /campaigns?start=...&end=...`, `GET /ses?campaign=...&timeframe=24h\|7d\|30d\|90d&refresh=true` (returns CloudWatch `timeseries` + per-tag rates) |
| **Tracking & Webhooks** | `/api/v1/t` | `GET /t/o/{token}.gif` (open pixel), `GET /t/c/{token}` (HMAC-signed click redirect + `link_clicked` automation trigger), `GET/POST /t/u/{token}` (one-click unsubscribe) |

---

## 6. Adding or Updating Documentation Pages

Both the `documentation/` repository folder and the live `/documentation` web portal share the exact same Markdown files:
1. Add or edit Markdown files in `documentation/` (for example `06-forms-and-landing-pages.md`).
2. Store screenshots in `zozomarket-frontend/public/documentation/` and reference them as `../zozomarket-frontend/public/documentation/<filename>.png` — `components/docs/docs-viewer.tsx` automatically maps that path to `/documentation/<filename>.png` in the web app.
3. Register new slugs and sidebar groups in `zozomarket-frontend/lib/docs-loader.ts` (`GROUP_MAP`).

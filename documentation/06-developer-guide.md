# Developer Guide

This reference covers local development setup, environment variables, testing, production builds, and the ZozoMarket REST API.

---

## 1. Local Architecture

| Service | Stack | Default Port | Directory |
| --- | --- | --- | --- |
| **Backend API** | FastAPI + SQLAlchemy 2.0 (Async) + Alembic + PostgreSQL | `8000` | `zozomarket-backend/` |
| **Frontend Web** | Next.js 16 + React 19 + Tailwind CSS v4 + shadcn/ui | `3000` | `zozomarket-frontend/` |
| **Documentation** | Live Markdown files loaded dynamically via Next.js RSC | `3000/documentation` | `documentation/` |

---

## 2. Local Setup

### Backend (`zozomarket-backend`)

```powershell
cd zozomarket-backend
.venv\Scripts\activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### Frontend (`zozomarket-frontend`)

```powershell
cd zozomarket-frontend
pnpm install
pnpm dev
```

Open `http://localhost:3000` in your browser and `http://localhost:8000/docs` for interactive FastAPI Swagger documentation.

---

## 3. Environment Variables (`zozomarket-backend/.env`)

All backend settings are validated in `app/core/config.py`.

### Core & Database

| Variable | Default | Description |
| --- | --- | --- |
| `ENVIRONMENT` | `development` | `development`, `test`, `staging`, or `production` |
| `SECRET_KEY` | *(dev placeholder)* | Signing & encryption secret (must be ≥ 32 random chars in `production`) |
| `DATABASE_URL` | `postgresql+asyncpg://...` | PostgreSQL (production) or `sqlite+aiosqlite:///...` (tests) |
| `PUBLIC_BASE_URL` | `http://localhost:8000` | Base URL for open/click tracking, unsubscribe, and media links |
| `FRONTEND_URL` | `http://localhost:3000` | Allowed frontend origin (automatically added to `CORS_ORIGINS`) |
| `CORS_ORIGINS` | `["http://localhost:3000","http://127.0.0.1:3000"]` | Comma-separated or JSON list of allowed browser origins |

### Authentication, Sessions & Google reCAPTCHA

| Variable | Default | Description |
| --- | --- | --- |
| `SIGNUP_ENABLED` | `false` | Enables/disables `/signup` registration (`POST /api/v1/auth/signup`) |
| `ACCESS_TOKEN_MINUTES` | `15` | JWT access token lifetime in minutes |
| `REFRESH_TOKEN_DAYS` | `7` | Refresh token lifetime in days |
| `SESSION_IDLE_MINUTES` | `0` | Optional client inactivity auto-logout (`0` = browser-session only via `sessionStorage`) |
| `RECAPTCHA_ENABLED` | `false` | Enforces Google reCAPTCHA on `/auth/login` and `/auth/signup` |
| `RECAPTCHA_VERSION` | `v2` | `v2` (`"I'm not a robot"` Checkbox) or `v3` (invisible score-based) |
| `RECAPTCHA_SITE_KEY` | `""` | Google reCAPTCHA site key served via `GET /api/v1/auth/config` |
| `RECAPTCHA_SECRET_KEY` | `None` | Server-side secret key (required in `production` if `RECAPTCHA_ENABLED=true`) |
| `RECAPTCHA_MIN_SCORE` | `0.5` | Minimum score threshold when `RECAPTCHA_VERSION=v3` |

### Email Delivery, Media & Background Workers

| Variable | Default | Description |
| --- | --- | --- |
| `EMAIL_PROVIDER` | `console` | `console`, `ses`, or `resend` |
| `SCHEDULER_ENABLED` | `true` | Enables inline scheduler polling for due campaigns & automation delays |
| `TASK_BACKEND` | `inline` | `inline` or `celery` |
| `SQS_WORKER_ENABLED` | `true` | Polls workspace `zozomarket-ses-events-queue` for SES delivery/open/click/bounce events |
| `MEDIA_ROOT` | `./storage/media` | Local fallback directory for uploaded images |
| `WEBHOOK_SECRET` | `None` | HMAC secret for inbound webhook verification (required in `production`) |

---

## 4. Testing, Typechecking & Builds

### Backend Tests & Linting

```powershell
cd zozomarket-backend
.venv\Scripts\python.exe -m pytest -q
.venv\Scripts\ruff.exe check app tests
.venv\Scripts\alembic.exe heads
```

### Frontend Typecheck & Production Build

```powershell
cd zozomarket-frontend
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\next.cmd build --webpack
```

---

## 5. FastAPI API Overview (`/api/v1`)

Interactive OpenAPI schemas are exposed at `/docs` (Swagger UI) and `/redoc`.

| Module | Prefix | Highlights |
| --- | --- | --- |
| `auth` | `/api/v1/auth` | `/config` (public), `/signup`, `/login`, `/refresh`, `/me` |
| `workspace` | `/api/v1/workspace` | Workspace profile, brand settings, `/aws` auto-provisioning, `/logo` |
| `dashboard` | `/api/v1/dashboard` | `/kpis` scoped by `windowDays` and active AWS region |
| `campaigns` | `/api/v1/campaigns` | CRUD, `/estimate`, `/test-send`, `/send-now`, `/schedule`, `/duplicate` |
| `templates` | `/api/v1/templates` | CRUD, `/preview`, `/preview.html`, `/render`, `/duplicate`, `/categories` |
| `contacts` | `/api/v1/contacts` | CRUD, CSV import, bulk tag/status actions |
| `tags` | `/api/v1/tags` | Standalone tag CRUD with cascade rename & contact counts |
| `segments` | `/api/v1/segments` | Dynamic audience segments CRUD, `/preview`, `/contacts` |
| `forms` | `/api/v1/forms` | Form builder CRUD + public `/f/<slug>` submission endpoints |
| `automations` | `/api/v1/automations` | Tree graph CRUD, `/validate`, `/activate`, `/pause`, `/execution-flow` |
| `media` | `/api/v1/media` | Multipart uploads to S3 (when enabled) or local storage |
| `analytics` | `/api/v1/analytics` | Overview, performance timeseries, campaign table, CloudWatch `/ses` metrics |
| `tracking` | `/api/v1/t` | Open pixels, tracked click redirects (also triggers `link_clicked` automations), unsubscribe & webhooks |

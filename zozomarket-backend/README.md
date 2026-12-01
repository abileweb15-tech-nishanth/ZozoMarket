# ZozoMarket Backend — Email Marketing Platform API

Production-ready FastAPI backend for **ZozoMarket**, powering the Next.js 16 web application in `../zozomarket-frontend`.

- **Technology Stack**: Python 3.11+, FastAPI (AsyncIO), Pydantic v2, SQLAlchemy 2.0 (async), Alembic, SQLite (`aiosqlite`) for zero-setup local dev, PostgreSQL (`asyncpg`) for production, Amazon SES v2 + SNS/SQS + CloudWatch + S3, Celery + Redis (optional worker mode), Pytest (55+ automated async tests), Ruff.
- **Core Domains**: Self-Service Auth & Workspace Branding, AWS SES/SNS/SQS/CloudWatch/S3 Auto-Provisioning, Contacts/Tags/Dynamic Segments, Forms & Hosted Landing Pages (with Shadow DOM JS embeds), Visual Email Builder Templates, Idempotent Campaigns, Branching Automations (with Admin Trigger Approvals), and Dual Workspace + SES CloudWatch Analytics.

---

## 1. Running the Backend Locally

### Option A: Zero-Setup Local Development (SQLite)

```powershell
cd zozomarket-backend
.\.venv\Scripts\activate
cp .env.example .env   # optional if .env does not exist yet
alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

- **Swagger UI**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Health & Readiness**: [http://localhost:8000/health](http://localhost:8000/health) · [http://localhost:8000/health/ready](http://localhost:8000/health/ready)

### Option B: Production Container Stack (Docker Compose)

Runs PostgreSQL 16, Redis, Celery Worker, Celery Beat, and FastAPI:

```bash
cd zozomarket-backend
cp .env.example .env
docker compose up --build
```

---

## 2. Running Tests & Linting

```powershell
cd zozomarket-backend
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\alembic.exe heads
```

---

## 3. Architecture Highlights

1. **Idempotent Campaign Dispatch**: Transitioning a campaign into `Sending` uses an atomic conditional `UPDATE`, and `email_messages` enforces uniqueness per `(campaign_id, contact_id)` so retries never double-send.
2. **AWS Auto-Provisioning (`app/services/aws_provisioner.py`)**: Saving AWS credentials in Workspace Settings automatically provisions/resolves `zozomarket-tracking` (SES v2 Configuration Set), `zozomarket-ses-events` (SNS), `zozomarket-ses-events-queue` (SQS), `zozomarket-cloudwatch` (`campaign` tag metrics), and optional `zozomarket-media-<account>-<region>` (S3 bucket with inline MIME CID fallback).
3. **HMAC-Signed Tracking & Link-Click Triggers**: Open pixels (`/api/v1/t/o/{token}.gif`), click redirects (`/api/v1/t/c/{token}`), and one-click unsubscribes (`/api/v1/t/u/{token}`) are HMAC-verified and feed real-time stats plus `link_clicked` automations.
4. **Embeddable Forms & Domain Security**: Public form routes (`/api/v1/public/forms/{slug}/*`) serve a conflict-free Shadow DOM widget (`embed.js`), accept both JSON and native HTML form POSTs with IP rate-limiting (`20/min`), enforce per-form `allowed_domains`, apply auto-tags, and trigger `form_submitted` automations.
5. **Dual Analytics & SES CloudWatch Service (`app/services/ses_analytics_service.py`)**: Combines workspace daily rollups with live Amazon CloudWatch `GetMetricData` hourly (`24h`) and daily (`7d`/`30d`/`90d`) time-series and per-campaign tag rates.

---

## 4. API Endpoints Summary (`/api/v1`)

| Domain | Prefix | Highlights |
| :--- | :--- | :--- |
| **Auth & Profile** | `/auth` | `GET /config`, `POST /signup`, `POST /login`, `POST /refresh`, `GET/PATCH /me`, `POST/DELETE /me/avatar` |
| **Workspace** | `/workspace` | Workspace profile, brand defaults, `/logo`, `PUT /aws` auto-provisioning |
| **Dashboard & Calendar** | `/dashboard`, `/calendar` | KPIs, recent campaigns, monthly calendar & upcoming sends |
| **Contacts, Tags & Segments** | `/contacts`, `/tags`, `/segments` | Subscriber CRUD, CSV import/export, cascade tag rename, dynamic segment preview |
| **Forms & Public Embeds** | `/forms`, `/public` | Form CRUD, `/submissions`, CSV `/export`, public `/f/{slug}` JSON/HTML submit & `/embed.js` |
| **Templates & Media** | `/templates`, `/media` | Builder templates CRUD/preview/render, S3 & local media uploads |
| **Campaigns** | `/campaigns` | Drafts, `/estimate`, `/test`, `/send`, `/schedule`, `/unschedule`, `/duplicate` |
| **Automations** | `/automations` | Workflow graph CRUD, `/validate`, `/activate`, `/pause`, `/approvals/pending` & bulk approve/reject |
| **Analytics** | `/analytics` | `/overview`, `/performance`, date-scoped `/campaigns`, and CloudWatch `/ses` timeseries & rates |
| **Tracking** | `/t` | Open pixel, click redirect, unsubscribe, and inbound webhooks |

---

## 5. Full Documentation

Complete user, AWS, and developer guides are maintained in [`../documentation/`](../documentation/):

- [01 — Welcome to ZozoMarket](../documentation/01-introduction.md)
- [03 — AWS Setup & Configuration](../documentation/03-aws-setup-and-configuration.md)
- [04 — AWS IAM Policies](../documentation/04-aws-iam-policies.md)
- [06 — Forms & Landing Pages Guide](../documentation/06-forms-and-landing-pages.md)
- [07 — Developer Guide](../documentation/07-developer-guide.md)

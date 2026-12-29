# Architecture Decision Records (ADR)

## ADR-001: JSON Data Store & Frontend API-like Service Architecture

- **Date**: 2026-10-14
- **Status**: Accepted
- **Context**:
  The application initially used hardcoded in-memory arrays in TypeScript. To transition toward an API-driven architecture without requiring an external backend server process during local frontend development and testing, an API-like client service layer backed by structured JSON was required.
- **Decision**:
  1. Centralized marketing data into [zozomarket-frontend/data/marketing-data.json](file:///c:/Users/ELCOT/Desktop/ZozoMarket/zozomarket-frontend/data/marketing-data.json).
  2. Created an asynchronous API client service in [zozomarket-frontend/lib/api.ts](file:///c:/Users/ELCOT/Desktop/ZozoMarket/zozomarket-frontend/lib/api.ts) with CRUD methods (`list`, `get`, `create`, `update`, `delete`, `bulkDelete`, `bulkAddTag`) and client-side persistence.
  3. Added Next.js App Router API route handlers under `/api/*` for standard HTTP REST request/response capabilities.
  4. Preserved all UI components, animations, styles, and color themes intact.
- **Consequences**:
  - Full separation between presentation components and data fetching.
  - Easy transition to a remote FastAPI backend in the future by simply swapping endpoints in `lib/api.ts`.
  - Zero external server dependencies required for frontend development and static builds.

## ADR-002: PostgreSQL for structured data, disk for files

- **Date**: 2026-10-17
- **Status**: Accepted
- **Context**: The API had been pointed at MySQL. The existing PostgreSQL database `zozomarket` is the store for accounts, campaigns, and other rows. Uploaded images are files, not database blobs.
- **Decision**:
  1. `DATABASE_URL` uses `postgresql+asyncpg` against database `zozomarket`. Alembic creates and alters tables. Tests stay on SQLite.
  2. Media files, including a workspace logo, stay under `zozomarket-backend/storage/media`. The database stores the URL.
  3. Workspace profile, brand, and sending defaults are columns on `workspaces`, loaded and saved through `GET`/`PATCH /api/v1/workspace` and `POST /api/v1/workspace/logo`.
- **Consequences**: Existing MySQL rows are not copied. A fresh signup is required against PostgreSQL.

## ADR-003: No AI copywriter in the product

- **Date**: 2026-10-17
- **Status**: Accepted
- **Context**: The dashboard, email builder, navigation, and API exposed an AI assistant, sample recommendations, and a copywriter backed by a mock or third-party model.
- **Decision**: Remove those screens, client methods, and the `/api/v1/ai` routes. Email composition stays in the visual builder.
- **Consequences**: `POST /ai/generate`, `/ai/subject-lines`, and `/ai/preheaders` are gone. OpenAI and Anthropic settings are no longer read.

## ADR-004: Email funnels reuse the existing send path

- **Date**: 2026-10-23
- **Status**: Accepted
- **Context**: Automations were a straight list of steps. A delay stored `next_run_at`, but the scheduler never resumed it, and there was no canvas.
- **Decision**:
  1. Store the canvas as `nodes` and `edges` on the automation. Activating copies that graph onto each new enrollment.
  2. One contact enters an automation once. Audience actions are tag add and tag remove.
  3. Resume waits from PostgreSQL on the existing scheduler. Do not add Redis for delays.
  4. The builder is a vertical flow, as in FluentCRM, ActiveCampaign, and Mailchimp Customer Journeys. Steps lay themselves out from the trigger, a + between steps adds the next one, and a condition splits into Yes and No columns that do not merge. It is plain React. The earlier `@xyflow/react` free canvas was removed (2026-10-23) because new steps landed off screen and every connection had to be dragged by hand.
  5. Order, cart, purchase, and website triggers stay visible and disabled.
- **Consequences**: People already in a funnel keep the graph they started with. A paused automation does not claim due rows. The stored graph is always a tree, so positions are computed rather than edited.

## ADR-005: Send mail with Amazon SES v2

- **Date**: 2026-10-26
- **Status**: Accepted
- **Context**: Outbound mail went through Mailtrap, which is a testing inbox. The verified production identity is an SES email address in `ap-southeast-2` (configured via `AWS_REGION`), with a configuration set for delivery events.
- **Decision**:
  1. `EMAIL_PROVIDER=ses` sends with `boto3` client `sesv2`. SMTP and the Mailtrap client are removed.
  2. Keys, region, From address, and configuration set come from the environment. The From address is always `SES_FROM_EMAIL`. Reply-To stays the workspace reply-to.
  3. Workspace-wide delivered, delivery, open, and click figures come from CloudWatch metrics on the configuration set (`campaign` = `zozomarket`). Each send includes that message tag. Subscribers, scheduled campaigns, and one campaign's own chart stay in the database. If CloudWatch cannot be read, the mail figures fall back to local rows.
- **Consequences**: In the SES sandbox, a recipient must be a verified identity or the send is rejected. Restart the API after changing `.env`, because the sender is cached.

## ADR-006: Collect the sending profile at signup

- **Date**: 2026-10-28
- **Status**: Accepted
- **Context**: A new account stored only a name and an optional workspace name. The mailing address, time zone, and from address — the details a campaign needs — were left blank until Workspace Settings.
- **Decision**: `POST /auth/signup` requires the workspace name, physical mailing address, from name, and from email, and accepts website, time zone, and reply-to. Brand color, font, logo, and tracking stay at their defaults and are still edited in Workspace Settings.
- **Consequences**: A signup that omits those fields is rejected. Existing accounts are unchanged.

## ADR-007: Filter contacts by custom attributes

- **Date**: 2026-12-12
- **Status**: Accepted
- **Context**: Contacts store form and automation answers in `attributes`, and the contacts table shows them, but the list could only be filtered by search, subscription status, tag, and segment.
- **Decision**: Keep existing CRM filters and actions. Add an optional `attribute` / `attributeValue` query on `GET /contacts`, and matching Attribute / Attribute value dropdowns on the contacts page using the same NativeSelect theme. Unset filters still return the full list.
- **Consequences**: Choosing a key shows contacts that have that attribute. Choosing a value requires an exact match. Create, update, bulk, import, export, and segment rules are unchanged.

## ADR-008: Server-paginated lists with Show More

- **Date**: 2026-12-12
- **Status**: Accepted
- **Context**: List APIs already returned `ListResponse` with `page`/`total`/`pages`, but the Next.js client requested `pageSize=200` and dropped pagination metadata. Pages then filtered in the browser, so workspaces larger than 200 looked complete and Show More could not work.
- **Decision**: Keep existing list routes. Add `listPage` and `usePagedList` so filters are query params, the first page replaces rows, and Show More appends. Tables use 25 rows; template and media grids use 12. Campaign `q` matches name or subject, with optional `from`/`to`. Campaign reports keep full KPIs and page recipient messages. Tags, segment definitions, calendar month grid, and dashboard KPIs stay unpaged.
- **Consequences**: Contact select-all means loaded rows only. CSV export from Contacts exports the loaded page set. Template starters stay local; Show More is for saved templates.

## ADR-009: Provider-Agnostic Pydantic AI Platform Assistant with PostgreSQL Knowledge Base

- **Date**: 2026-12-19
- **Status**: Accepted (Supersedes ADR-003 for Platform Assistant)
- **Context**: Users need in-app guidance, documentation lookup, and live workspace troubleshooting across every page, while operators need centralized token, cost, rate-limit, and error monitoring.
- **Decision**:
  1. Integrate **Pydantic AI** inside `zozomarket-backend/app/ai/` (same FastAPI backend) using generic environment configuration (`AI_API_KEY`, `AI_PROVIDER`, `AI_MODEL`, `AI_EMBEDDING_MODEL`), defaulting to Google Gemini while allowing provider switches (`gemini`, `openai`, `anthropic`) without code changes.
  2. Store platform documentation chunks and optional embeddings in PostgreSQL (`ai_knowledge_documents`, `ai_knowledge_chunks`) using hybrid semantic + lexical retrieval, with graceful SQLite compatibility in tests.
  3. Meter every AI call through `app/ai/gateway.py` into `ai_usage_logs` (actual provider input/output/total tokens, latency, estimated USD cost, sanitized errors, tool calls) and expose Super Admin analytics, logs, settings, and KB re-indexing under `/api/v1/admin/ai/*` and `/admin/ai`.
- **Consequences**: `AI_API_KEY` stays strictly server-side in `.env` and is never exposed in API responses or logs. SSE responses bypass `GZipMiddleware` buffering so tokens stream smoothly to the frontend `Zozo AI` panel.

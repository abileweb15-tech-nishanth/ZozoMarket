# Welcome to ZozoMarket

ZozoMarket is your all-in-one **email marketing workspace**. You can collect subscribers from your website or hosted landing pages, organise them with tags and dynamic segments, design responsive emails visually, launch broadcast campaigns, run automated multi-step journeys, and measure delivery and revenue engagement down to live Amazon SES telemetry — all in one place.

This documentation is written from the perspective of the people who use ZozoMarket every day: marketers, founders, store owners, and workspace administrators.

![ZozoMarket Dashboard](../zozomarket-frontend/public/documentation/dashboard.png)

---

## What you can do with ZozoMarket

| Area | What it helps you do | Where to find it |
| --- | --- | --- |
| **Public Homepage & Self-Service Signup** | Explore the platform at `/` and launch a workspace in 3 guided steps (`/signup`) | `/` · `/signup` · `/login` |
| **Dashboard** | Track deliveries, open rate, click rate, mail source breakdowns (`All mail`, `Campaigns only`, `Automations only`), and upcoming sends | `Overview → Dashboard` |
| **Campaign Calendar** | Visualise every scheduled broadcast and send window on a monthly or list schedule | `Overview → Campaign Calendar` |
| **Contacts & Audience** | Add, search, import CSVs, export CSVs, and manage subscriber consent | `Audience & Tools → Contacts & Audience` |
| **Lists & Segments** | Group subscribers dynamically by tags (`Match any` / `Match all`), status, and acquisition source | `Audience & Tools → Lists & Segments` |
| **Tags** | Label contacts (for example *VIP Customers*, *Newsletter Weekly*, *WordPress Lead*) with automatic cascade updates | `Audience & Tools → Tags` |
| **Forms & Landing Pages** | Capture leads via hosted `/f/<slug>` pages, Shadow DOM website widgets, WordPress embeds, and timed popups — [Read the dedicated guide](06-forms-and-landing-pages) | `Audience & Tools → Forms & Landing Pages` |
| **Media Library** | Upload and host campaign images in Amazon S3 (or inline MIME fallback) | `Audience & Tools → Media Library` |
| **Visual & AI Email Builder** | Design responsive HTML emails visually with a 4-tab toolkit (`Blocks`, `Layouts`, `Style`, `Media`) or let **Zozo AI** generate and refine Visual & HTML emails from plain-English prompts | `Email Campaigns → Create Campaign` |
| **Zozo AI Assistant** | Get instant, page-aware step-by-step help anywhere in the app via the top-right **Zozo AI** icon or `Ctrl+J` / `Cmd+J` — [Read the AI guide](13-ai-assistant-and-ai-email-builder) | `Top-right Header → Zozo AI` |
| **Email Templates** | Browse brand-aware starter layouts or save and reuse your own designs | `Email Marketing → Email Templates` |
| **Email Campaigns** | Estimate recipients, send test proofs, and dispatch or schedule broadcasts | `Email Marketing → Email Campaigns` |
| **Email Automation** | Build trigger-based journeys with delays, `If / else` engagement branches, and optional **Admin Trigger Approval** notifications | `Email Marketing → Email Automation` |
| **Email Analytics & SES CloudWatch** | Compare workspace campaign metrics with live **AWS SES CloudWatch** hourly/daily telemetry and export **Executive PDF / CSV** reports | `Reports & Settings → Email Analytics` |
| **Profile & Workspace Settings** | Upload your profile avatar, customise brand colours/logo, set sender identities, and connect Amazon SES | `Top-right Avatar → Profile` · `Reports & Settings → Workspace Settings` |

---

## How a typical workflow fits together

Every part of ZozoMarket feeds naturally into the next stage of your customer lifecycle:

```mermaid
flowchart LR
    A["1. Capture & Organise<br/>Forms · CSV · Tags · Segments"] --> B["2. Design Visually<br/>Builder · Brand Defaults · Media"]
    B --> C["3. Send & Automate<br/>Campaigns · Drip Workflows"]
    C --> D["4. Measure & Export<br/>Workspace Analytics · SES CloudWatch"]
    D -->|"Refine targeting"| A
```

1. **Capture & organise your audience.** Import an existing CSV, add contacts manually, or embed a [Signup Form or Landing Page](06-forms-and-landing-pages) on WordPress or your site so new leads arrive pre-tagged automatically.
2. **Design on-brand emails.** Start from a brand-synced starter layout in the Visual Email Builder, drag blocks directly into 1-, 2-, or 3-column structures, and personalise with `{{first_name}}`.
3. **Send or automate.** Schedule a broadcast on the Campaign Calendar, or activate an automated welcome workflow (with optional manual approval via the notification bell before a subscriber enters a sensitive sequence).
4. **Measure & share results.** Compare open and click performance across campaigns, verify inbox deliverability in **AWS SES CloudWatch**, and export a polished PDF or CSV report for your team.

---

## How ZozoMarket grows with your business (Current & Future Use)

You don't have to turn on every feature on day one. Most teams adopt ZozoMarket in four practical stages as their audience grows:

- **Stage 1 — Clean Broadcasts & List Hygiene:** Import your initial subscriber CSV, configure your brand defaults and Amazon SES sender domain once, and send clean weekly newsletters or announcements.
- **Stage 2 — Always-On Website Lead Capture:** Publish [Embedded Forms, Popups, and Hosted Landing Pages](06-forms-and-landing-pages) across your blog, WordPress pages, and social bios. Every form applies distinct **Auto-Tags** (e.g. `Blog Footer`, `Launch Waitlist`) and feeds live **Dynamic Segments** automatically.
- **Stage 3 — Behaviour-Driven Automations:** Connect form signups, tag changes, and tracked email link clicks to visual **Email Automations** — welcoming new subscribers immediately, branching on whether they opened or clicked, and using **Trigger Approvals** when high-touch B2B leads require human review.
- **Stage 4 — Deliverability & Executive Reporting:** Monitor bounce/complaint health directly from **AWS SES CloudWatch**, isolate individual campaign tags over `24h`–`90d` windows, and export **Save as PDF** summaries for stakeholders.

---

## How ZozoMarket delivers your email

You stay in complete control of your sending reputation and costs. Behind the scenes, ZozoMarket dispatches mail through **Amazon Simple Email Service (SES)** in your own AWS account and streams delivery, open, click, bounce, and CloudWatch telemetry back into your workspace automatically.

```mermaid
flowchart TB
    U["You, in the browser"] --> FE["ZozoMarket Web App"]
    V["Website Visitor"] -->|"Hosted /f/slug or JS Embed"| FE
    FE --> API["ZozoMarket API Service"]
    API --> DB[("Workspace Database<br/>contacts · forms · campaigns · stats")]
    API -->|"Sends email (campaign tag)"| SES["Amazon SES v2<br/>(your AWS account)"]
    SES --> INBOX["Subscriber Inboxes"]
    SES -->|"Delivery · Open · Click · Bounce"| SNS["Amazon SNS Topic"]
    SNS --> SQS["Amazon SQS Queue"]
    SQS -->|"Real-time event sync"| API
    SES -->|"Hourly & daily telemetry"| CW["Amazon CloudWatch"]
    CW -->|"GetMetricData"| API
    API -->|"Optional public asset hosting"| S3["Amazon S3 Media Bucket"]
```

> [!TIP]
> When you save your AWS keys in **Workspace Settings → AWS Settings**, ZozoMarket provisions the SES Configuration Set, SNS topic, SQS queue, CloudWatch destination, and optional S3 media bucket for you automatically. See [AWS Setup & Configuration](03-aws-setup-and-configuration).

---

## Where to go next

- **New to ZozoMarket?** Start with the [Quick Start](02-quick-start) guide to configure your workspace and send your first campaign in about 15 minutes.
- **Connecting Amazon SES?** Follow [AWS Setup & Configuration](03-aws-setup-and-configuration) and copy a ready-made policy from [AWS IAM Policies](04-aws-iam-policies).
- **Explore dedicated User Guides:**
  - [User Guide Overview](05-user-guide-features)
  - [Forms & Landing Pages](06-forms-and-landing-pages)
  - [Dashboard & Campaign Calendar](08-dashboard-and-calendar)
  - [Contacts, Lists & Segments, and Tags](09-contacts-segments-and-tags)
  - [Email Campaigns, Builder & Templates](10-email-campaigns-builder-and-templates)
  - [Email Automation](11-email-automation)
  - [Analytics, Media & Settings](12-analytics-media-and-settings)
  - [Zozo AI Assistant & AI Email Builder](13-ai-assistant-and-ai-email-builder)
- **Running locally or integrating with the API?** Open the [Developer Guide](07-developer-guide).

> [!NOTE]
> You can open this documentation at any time from the **Docs** link on the homepage, the **?** help icon in the top header, or **Reports & Settings → Documentation** in the workspace sidebar.

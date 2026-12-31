# User Guide: Every Feature Explained

This guide walks through every screen in ZozoMarket from a daily user's point of view so you can capture subscribers, design on-brand emails, automate multi-step journeys, and measure deliverability with confidence.

---

## 1. Dashboard & Campaign Calendar

### Email Marketing Dashboard (`/dashboard`)
Your home screen presents live engagement and delivery metrics scoped to your workspace and active AWS region:

- **Status Pills:** Jump straight to Draft, Scheduled, and Sent campaign counts.
- **KPI Cards:** Emails delivered, Avg. open rate, Avg. click rate, **Bounced**, **Complaints**, Total subscribers, and Scheduled campaigns — all dynamically recalculated when you change the date range (`Last 7 days`, `Last 30 days`, `Last 90 days`, `This year`).
- **Mail Source & Synchronized Trend Charts:**
  - Switch **Mail source** between **`All mail`**, **`Campaigns only`**, and **`Automations only`** to separate one-off broadcast spikes from steady automated drip volume.
  - Group the trend chart by **`Daily`**, **`Weekly`**, or **`Monthly`** intervals.
  - Compare **both Email Campaigns and Email Automations** in the **Campaign Comparison** bar chart by **`Open & Click %`** or **`Email Counts`**.
- **Recent Campaigns & Upcoming Scheduled Emails:** Quick-access tables linking directly to active drafts, individual campaign reports, and your schedule.

> [!TIP]
> For a full walkthrough of every KPI card, chart filter, and calendar workflow, read the dedicated **[Dashboard & Campaign Calendar Guide](08-dashboard-and-calendar)**.

![Email Marketing Dashboard](../zozomarket-frontend/public/documentation/dashboard.png)

### Campaign Calendar (`/calendar`)
Visualise your entire outbound schedule — **both Scheduled and Completed** campaigns and automations — in **Month Grid** or **List** view so broadcasts never overlap on the same day. Click any entry to inspect its report, reschedule, or jump back into the Email Builder.

![Campaign Calendar](../zozomarket-frontend/public/documentation/campaign-calendar.png)

---

## 2. Contacts, Lists & Segments, and Tags

ZozoMarket organises audience management into three focused pages under **Audience & Tools**:

> [!TIP]
> For step-by-step instructions on tag suggestions, CSV imports, dynamic segments, and viewing custom contact attributes, read the dedicated **[Contacts, Lists & Segments, and Tags Guide](09-contacts-segments-and-tags)**.

### Contacts & Audience (`/contacts`)
- Add subscribers individually (with live **Tag suggestions**), upload spreadsheets via **Import CSV**, or download filtered views via **Export CSV**.
- Filter instantly by **Search**, **Subscription status** (`Subscribed`, `Pending`, `Unsubscribed`), **Tag**, or saved **Audience Segment** pills along the top bar.
- View **Custom attributes & milestones** updated by forms or automations inside the **Edit contact** dialog, and perform bulk actions across selected rows.

![Contacts & Audience](../zozomarket-frontend/public/documentation/contacts.png)

### Lists & Segments (`/contacts/lists`)
- Create dynamic segments that stay up to date automatically by combining **Tags** (`Match any` or `Match all`), **Subscription status**, and **Acquisition source** (`Form`, `CSV Import`, `Manual`, `Checkout`, `API`).
- Watch the **live match count estimate** update as you adjust rules, preview matching subscribers in a modal, or open the segment directly in **Contacts**.

![Lists & Segments](../zozomarket-frontend/public/documentation/lists-segments.png)

### Tags (`/contacts/tags`)
- Create colour-coded tags with clear descriptions so your whole team knows how each tag is used.
- Renaming a tag automatically cascades across every contact, form auto-tag, campaign audience, and automation rule that references it.

![Workspace Tags](../zozomarket-frontend/public/documentation/tags.png)

---

## 3. Forms & Landing Pages (`/forms`)

Capture new subscribers directly from your website, WordPress pages, or standalone hosted links without third-party form plugins.

> [!TIP]
> For a complete step-by-step walkthrough with WordPress instructions and growth playbooks, read the dedicated **[Forms & Landing Pages Guide](06-forms-and-landing-pages)**.

![Forms & Landing Pages Builder](../zozomarket-frontend/public/documentation/forms-builder-fields.png)

- **4 Form Formats:** Build **Signup Forms**, **Embedded Forms**, **Popup Forms** (with timed/scroll triggers and visitor frequency rules), and standalone **Landing Pages** (`/f/<slug>`).
- **Split-Pane Live Builder (`Fields | Design | Settings | Publish`):**
  - Add and reorder custom fields (`Text`, `Long text`, `Email`, `Phone`, `Number`, `Date`, `Dropdown`, `Multiple choice`, `Checkbox`) with live **Desktop / Mobile** preview.
  - Style accent colours, backgrounds, corner radius, and `Stacked` vs. `Inline` layouts.
  - Configure **Auto-Tags**, **Double Opt-In**, custom Thank-You messages or Redirect URLs, and **Allowed Domains** security.
- **Conflict-Free Embeds & CSV Export:** Copy a **Shadow DOM JavaScript Widget** (immune to host site CSS), **Auto-Resizing Iframe**, **Plain HTML `<form>`**, or **Hosted URL**, and export form submissions as CSV anytime.

---

## 4. Visual Email Builder & Templates

### Visual Email Builder (`/email/builder`)
Design responsive, inbox-tested HTML emails visually without writing table markup:

> [!TIP]
> For a complete walkthrough of inline image uploads, template saving, segment scheduling, and individual campaign reports, read the dedicated **[Email Campaigns, Builder & Templates Guide](10-email-campaigns-builder-and-templates)**.

![Visual Email Builder](../zozomarket-frontend/public/documentation/email-builder.png)

- **4-Tab Left Toolkit (`Blocks | Layouts | Style | Media`):**
  - **Blocks:** Drag Headings, Paragraphs, Images, Buttons, Dividers, Spacers, **Columns** (`50/50`, `60/40`, `40/60`, `33/33/33`, `25/75`, `75/25`), **Product Cards**, **Promo Banners**, **Social Icons**, **Logos**, and **Footers** onto the canvas — or drop blocks **directly into individual column slots**.
  - **Layouts:** Start fast with curated, deduplicated starter layouts that automatically inherit your workspace brand logo and accent colour, or click **Import Template**.
  - **Style (Global Email Styles):** Set outer canvas background, content card background, email width (`420px–760px`), font family, link colour, and card border radius — or click **Apply Brand Defaults**.
  - **Media:** Browse or upload images from your workspace Media Library and drop them straight into image, logo, or product blocks.
- **Dedicated `Content | Style` Block Inspector:**
  - Click any block on the canvas to edit copy, links, and merge tags under **Content**, then switch to **Style** for linked/unlinked **4-sided padding** (`Top`, `Right`, `Bottom`, `Left`), background colour (including `Transparent`), container borders, and **per-column (`Col 1 / Col 2 / Col 3`) styling** on multi-column rows.
- **Inline Rich Text & Personalisation:** Highlight text in Headings, Paragraphs, or Footers to apply **Bold**, *Italic*, Underline, Lists, Links (`https://`, `mailto:`, `tel:`, `{{unsubscribe_url}}`), and merge tags (`{{first_name}}`, `{{company_name}}`, `{{company_address}}`).
- **Desktop/Mobile Preview & Test Send:** Preview exact rendering across viewport sizes and send a live proof email before scheduling.
- **Built-In AI Email Builder (Visual & HTML):** Click **Help me build** below the canvas to generate a complete email from a plain-English prompt, or use **Refine current** to update copy, details, or colours without losing your layout — also available in the **Code** tab with 1-click **Format HTML**. Read the full **[Zozo AI Assistant & AI Email Builder Guide](13-ai-assistant-and-ai-email-builder)**.

### Zozo AI Assistant (`Ctrl+J` / `Cmd+J`)
Click the **Zozo AI** icon in the top-right header on any page to ask how a feature works, troubleshoot settings, or jump directly to the relevant help guide. You can switch between monthly **Platform Credits** and your **Own API Key**, and save **AI Brand & Design Memory** rules under **Workspace Settings → AI Settings**. See **[Zozo AI Assistant & AI Email Builder](13-ai-assistant-and-ai-email-builder)**.

### Email Templates (`/email/templates`)
Click **+ Create Template** to design a new reusable layout, browse starter and saved workspace templates by category, preview full HTML, duplicate designs, or open any saved template in the Visual Email Builder (edits update that same template in place without creating duplicates).

---

## 5. Email Campaigns (`/email/campaigns`)

- Create, edit, duplicate, test-send, schedule, or immediately dispatch **Newsletter**, **Promotional**, and **Announcement** broadcasts.
- Target **All Subscribed Contacts**, specific **Tags**, or **Lists / Segments** directly in both Send Now and Schedule Campaign flows.
- Click any sent campaign to open its dedicated **Individual Campaign Report** (`/email/campaigns/[id]`) with per-recipient delivery logs and unified **PDF / Excel (`.xlsx`) / CSV** exports.
- Every dispatch is **idempotent** — if a network interruption occurs mid-send, ZozoMarket safely resumes without ever emailing the same subscriber twice.

---

## 6. Email Automation (`/email/automations`)

Turn subscriber actions into timely, personalised multi-step email journeys using the visual tree builder:

> [!TIP]
> For a complete step-by-step walkthrough of every trigger, Wait mode, Update Field, Goal node, per-email-node report, and automation playbook, read the dedicated **[Email Automation Guide](11-email-automation)**.

![Automation Builder](../zozomarket-frontend/public/documentation/automation-builder.png)

- **6 Active Triggers (Trigger-Scoped Enrollment):**
  - `Contact subscribes`
  - `Form is submitted` (connects directly to your [Forms & Landing Pages](06-forms-and-landing-pages))
  - `Tag is added` / `Tag is removed`
  - `Added to list / segment`
  - `Email link clicked` (any tracked link or matching URL substring)
- **Workflow Steps:**
  - **Send email:** Select a saved template, pick a starter layout, or write custom HTML inline.
  - **Wait (Delay):** Pause **for a duration** (`Minutes`, `Hours`, or `Days`) **or until an exact date & time**.
  - **If / else (Condition):** Branch contacts dynamically based on email engagement (`Opened / Did not open`, `Clicked / Did not click`), `Has tag`, `Is in list / segment`, or contact field rules (`equals` / `contains`).
  - **Contact actions:** `Add tag`, `Remove tag`, `Update field` (updates Name, Source, Status, or custom attributes), `Goal` (records milestones, optional tag, and Continue vs. Exit), and `End`.
- **Pending Trigger Approvals & Notification Bell:**
  - Enable **Require approval before enrolling** on high-touch workflows so incoming contacts wait in `Awaiting Approval` before receiving step 1, and review them from the top **Notification Bell** (`Approve`, `Reject`, `Accept all`, or `Reject all`).
- **Activity & Per-Email-Node Reports:** Open any automation's **Activity** tab to inspect per-email-step open/click/bounce metrics, **Goals reached**, per-recipient logs, chronological step logs, and unified **PDF / Excel / CSV** exports.

---

## 7. Media Library (`/media`) & Email Analytics (`/analytics`)

> [!TIP]
> For full details on individual campaign/automation filters, unified PDF/Excel/CSV exports, AWS CloudWatch telemetry, and workspace settings, read the dedicated **[Analytics, Media Library & Settings Guide](12-analytics-media-and-settings)**.

### Media Library (`/media`)
Drag and drop PNG, JPEG, GIF, or WebP images to store them in your provisioned Amazon S3 media bucket (or local storage with automatic inline MIME fallback). Copy asset URLs or rename/delete unused files at any time.

### Email Analytics & AWS SES CloudWatch (`/analytics`)
ZozoMarket gives you two complementary analytics lenses under **Reports & Settings → Email Analytics**, plus 1-click executive exports:

#### Tab 1: Email Analytics (Workspace Campaign & Engagement View)
- Measure workspace **Delivered**, **Open Rate**, **Click Rate**, **Bounce Rate**, and **Unsubscribes** across `Last 7 days`, `Last 30 days`, `Last 90 days`, or custom date windows.
- Filter by **Mail source** (`All mail`, `Campaigns only`, `Automations only`), compare campaigns side by side by rate (`%`) or volume, and inspect the date-scoped **Campaign Performance** table.

![Email Analytics](../zozomarket-frontend/public/documentation/analytics.png)

#### Tab 2: AWS SES CloudWatch (Live AWS Infrastructure Telemetry)
- Queries your active AWS region's Amazon CloudWatch metrics directly (`24h` hourly buckets and `7d`, `30d`, `90d` daily buckets).
- Filter by **`All SES Campaigns`** to compare delivery/open/click/bounce rates across every SES `campaign` tag, or select a **single campaign tag** to inspect its isolated time-series curve and **SES Event Funnel** (`Sends → Deliveries → Opens → Clicks → Bounces → Complaints`).
- Click **Export Report** in the top-right corner to generate a print-styled **Executive PDF Summary (`Save as PDF`)** or download raw tabular metrics as **CSV**.

![AWS SES CloudWatch Telemetry](../zozomarket-frontend/public/documentation/analytics-cloudwatch.png)

---

## 8. Profile (`/profile`) & Workspace Settings (`/settings`)

- **Your Profile (`/profile`):** Click your avatar in the top-right header to upload or remove your **Profile Photo**, update your display name, and change your account password.
- **Workspace Settings (`/settings`):** Configure **Workspace Profile** (company name, time zone, physical mailing address), **Brand Settings** (logo, primary colour, typography), **Email Sending Defaults** (`From name`, `From email`, `Reply-to`), and **AWS Settings** (region, SES/SNS/SQS/CloudWatch auto-provisioning, and S3 media storage).

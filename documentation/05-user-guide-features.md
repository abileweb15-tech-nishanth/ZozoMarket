# User Guide: Every Feature Explained

This guide walks through every section of ZozoMarket from a daily user's point of view so you can manage subscribers, build emails, automate journeys, and measure results with confidence.

---

## 1. Dashboard & Campaign Calendar

### Email Marketing Dashboard (`/dashboard`)
Your home screen shows live metrics fetched directly from your workspace and active AWS region:
- **Status Pills**: Jump straight to Draft, Scheduled, and Sent campaign counts.
- **6 KPI Cards**: Emails delivered, Avg. open rate, Avg. click rate, Delivery rate, Total subscribers, and Scheduled campaigns — all scoped to your selected date range (`Last 7 days`, `Last 30 days`, `Last 90 days`, `This year`).
- **Email Trend & Campaign Comparison Charts**: Filter by interval (`Daily`, `Weekly`, `Monthly`), specific campaign, campaign type, or metric (`Delivered`, `Opens`, `Clicks`).
- **Recent Campaigns & Upcoming Scheduled Emails**: Quick overview tables with direct links to campaigns and the calendar.

![Email Marketing Dashboard](../zozomarket-frontend/public/documentation/dashboard.png)

### Campaign Calendar (`/calendar`)
Switch between month grid and list views to review scheduled broadcasts and automated sends by date and time.

---

## 2. Contacts, Lists & Segments, and Tags

ZozoMarket separates audience management into three clear pages under **Audience & Tools**:

### Contacts & Audience (`/contacts`)
- Add contacts manually, upload subscribers in bulk via **Import CSV**, or export filtered views via **Export CSV**.
- Filter quickly by **Search**, **Subscription status** (`Subscribed`, `Pending`, `Unsubscribed`), **Tag**, or saved **Audience Segments** pills at the top.
- Click **Create Segment** or **New Segment** to jump directly to **Lists & Segments**.

![Contacts & Audience](../zozomarket-frontend/public/documentation/contacts.png)

### Lists & Segments (`/contacts/lists`)
- Create dynamic audience lists combining **Tags** (`Match any` or `Match all`), **Subscription status**, and **Acquisition source** (`Form`, `CSV`, `Manual`, `Checkout`, `API`).
- See a **live match count estimate** as you build rules, inspect matching contacts in a modal, or open the filtered list inside **Contacts**.

![Lists & Segments](../zozomarket-frontend/public/documentation/lists-segments.png)

### Tags (`/contacts/tags`)
- Create colour-coded workspace tags with optional descriptions.
- Editing or renaming a tag automatically updates every contact carrying that tag, as well as campaign/automation references.
- Click any contact count pill to view everyone with that tag.

![Workspace Tags](../zozomarket-frontend/public/documentation/tags.png)

---

## 3. Forms & Landing Pages (`/forms`)

- Build public signup forms (`/f/<slug>`) with custom fields, consent checkbox, thank-you message, optional redirect URL, **Double Opt-In**, and **Auto-Tags**.
- Every submission automatically creates/updates the contact, applies configured tags, and can trigger a welcome **Email Automation**.

---

## 4. Visual Email Builder & Templates

### Email Builder (`/email/builder`)
Design responsive HTML emails visually without writing code:

![Visual Email Builder](../zozomarket-frontend/public/documentation/email-builder.png)

- **Left Panel Tabs**:
  - **Blocks**: Heading, Paragraph, Image, Button, Divider, Spacer, **Columns** (2 or 3 nested columns: `50/50`, `60/40`, `40/60`, `33/33/33`, `25/75`, `75/25`), **Social Icons**, **Product Card**, **Promo Banner**, **Logo**, and **Footer**.
  - **Global Style**: Control outer background, content card background, content width (`420px–760px`), font family, text colour, link colour, padding, and card radius — or click **Apply Brand Defaults**.
  - **Layouts**: Start from pre-built starter layouts or click **Import Template** to load an existing saved template.
- **Inline Rich Text Formatting**: Format **Bold**, *Italic*, Underline, Links (`https://`, `mailto:`, `tel:`, `{{unsubscribe_url}}`), and bulleted/numbered lists inside Headings, Paragraphs, and Footers.
- **Enhanced Button & Footer Controls**: Configure URL / Email / Phone links, hover background/text colours, border radius, full-width buttons, and custom Footer unsubscribe wording.
- **Preview & Test Send**: Preview desktop/mobile rendering with merge-tag substitution (`{{first_name}}`, `{{company_name}}`, `{{unsubscribe_url}}`) and send a live test email to your inbox.

### Email Templates (`/email/templates`)
Browse, filter by category, duplicate, preview, or open any saved template directly in the Email Builder.

---

## 5. Email Campaigns (`/email/campaigns`)

- Create, edit, clone, test-send, schedule, or immediately launch **Newsletter**, **Promotional**, **Automated**, and **Announcement** broadcasts.
- Target **All Subscribed**, specific **Tags**, or **Form** audiences, with live recipient estimation before sending.

---

## 6. Email Automation (`/email/automations`)

Build multi-step visual workflows using the tree builder:

![Automation Builder](../zozomarket-frontend/public/documentation/automation-builder.png)

- **Supported Triggers**:
  - `Contact subscribes`
  - `Tag is added` / `Tag is removed` (with searchable Tag picker)
  - `Added to list / segment` (with searchable List/Segment picker)
  - `Email link clicked` (any link or URL substring filter)
  - `Form is submitted`
  - `Added by hand` (API enrollment)
- **Workflow Steps**:
  - **Send email**: Pick a saved template or design inline.
  - **Wait (Delay)**: Pause for minutes, hours, or days.
  - **If / else (Condition)**: Branch on email engagement (`Opened / Did not open`, `Clicked / Did not click`), `Has tag` / `Does not have tag`, `Is in list / segment`, or `Contact field equals / contains`.
  - **Contact actions**: `Add tag`, `Remove tag`, `Update field` (e.g., `name`, `source`, or custom attributes), and `Goal`.
  - **End**: Exit the workflow cleanly.
- Activate, pause, validate workflows before publishing, and inspect per-contact step logs on the **Activity** page.

---

## 7. Media Library (`/media`) & Email Analytics (`/analytics`)

### Media Library (`/media`)
Drag and drop PNG/JPEG/GIF/WebP images directly into your library, copy public asset URLs, and insert them into campaigns or templates.

### Email Analytics (`/analytics`)
Inspect workspace delivery, open, click, and bounce rates over time (`7d`, `30d`, `90d`), per-campaign tables, and live Amazon CloudWatch SES breakdowns scoped to your active region.

![Email Analytics](../zozomarket-frontend/public/documentation/analytics.png)

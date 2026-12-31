# Email Campaigns, Visual Builder & Templates: Complete User Guide

ZozoMarket's **Email Marketing** toolkit brings together three connected screens — **Visual Email Builder**, **Email Templates**, and **Email Campaigns** — so you can design mobile-ready emails visually, reuse saved templates without duplicates, target exact segments, and inspect per-recipient campaign reports.

![Visual Email Builder Overview](../zozomarket-frontend/public/documentation/email-builder.png)

---

## 1. End-to-End Campaign Lifecycle

```mermaid
flowchart LR
    TPL["Email Templates<br/>(Starter or Saved)"] -->|"Open or + Create Template"| BLD["Visual Email Builder<br/>(Blocks · Columns · Inline Image Upload)"]
    BLD -->|"Save & Send Test"| CAMP["Email Campaigns<br/>(Target All · Tags · Segments)"]
    CAMP -->|"Send Now or Schedule"| DEL["Delivery via AWS SES<br/>(Idempotent Dispatch)"]
    DEL -->|"Click any Sent Campaign"| RPT["Individual Campaign Report<br/>(Opens · Clicks · Bounces · PDF / Excel / CSV)"]
```

---

## 2. Visual Email Builder (`/email/builder`) — Area-by-Area Guide

The Visual Email Builder is split into **four clear areas**: the **Top Bar & Campaign Details**, the **Left Toolkit**, the **Center Canvas**, and the **Right Block Inspector**.

---

### Area 1: Top Bar & Email Details (Subject, Sender, Preview & Actions)

![Email Builder Top Bar and Email Details](../zozomarket-frontend/public/documentation/email-builder-topbar.png)

#### Top Action Controls

| Control | What It Does |
| --- | --- |
| **Campaign / Template Title** | Click to rename your email at any time |
| **Details (`^` / `v`)** | Show or hide the **Subject**, **Preheader**, **From name**, **From email**, and **Reply-to** header fields |
| **Undo / Redo (`↶` `↷`)** | Step backward or forward through edits safely |
| **Visual / Code** | Switch between the drag-and-drop visual editor and raw HTML view |
| **Desktop / Mobile Icons** | Toggle between desktop and mobile viewport widths to check responsive layout |
| **Sample tags** | Preview live sample values (such as *Alex*) in place of `{{first_name}}` |
| **Import template** | Load any saved or starter template into the current email |
| **Preview** | Open a clean full-email preview before sending |
| **Save as template** | Save your design to **Email Templates** — editing an existing saved template updates it in place (no duplicate copies) |
| **Send Test** | Deliver a live proof email to your inbox to verify rendering, images, and links |
| **Schedule / Save draft** | Save progress as a draft or schedule your broadcast to **All Subscribers**, **Tags**, or a **List / Segment** |

#### Email Header Fields (Under `Details`)
- **Subject** + **`+ Insert tag`**: Write your subject line and insert personalisation tags like `{{first_name}}`.
- **Preheader**: Short preview snippet shown next to the subject line in Gmail and Apple Mail.
- **From name**, **From email**, & **Reply-to**: Pre-filled from your **Workspace Settings**, and customisable per campaign.

---

### Area 2: Left Toolkit (`Blocks | Layouts | Style | Media`)

![Email Builder Left Toolkit — Blocks, Layouts, Style and Media](../zozomarket-frontend/public/documentation/email-builder-blocks.png)

Use the 4 tabs at the top of the left panel to add blocks, apply starter layouts, style the whole email, or browse media:

#### Tab 1: `Blocks` — Click or Drag onto the Canvas (or Inside Columns)

| Block | Best Used For |
| --- | --- |
| **Heading** | Bold titles and section headers |
| **Paragraph** | Body copy, updates, and formatted lists |
| **Image** | Hero banners, photos, and graphics — includes **inline image upload** right inside the Image inspector |
| **Button** | Clear call-to-action links (e.g., *Claim Early-Access Pricing*) |
| **Divider & Spacer** | Horizontal separators and clean vertical spacing |
| **Columns** | Side-by-side layouts (`50/50`, `60/40`, `40/60`, `33/33/33`, `25/75`, `75/25`) that stack cleanly on mobile |
| **Social icons** | Links to your website and social profiles |
| **Product card** | Ready-made showcase with product photo, title, description, price, and button |
| **Promo banner** | Highlighted announcement or discount strip |
| **Footer & Unsub** | Physical mailing address (`{{company_address}}`) and 1-click `{{unsubscribe_url}}` link |

#### Tab 2: `Layouts`
Start quickly from curated starter layouts that automatically inherit your workspace brand logo and accent colour.

#### Tab 3: `Style` (Global Email Style)
Control the overall **Outer Canvas Background**, **Email Body Background**, **Email Width** (`420px–760px`), **Font Family**, **Link Colour**, and **Corner Radius** — or click **Apply Brand Defaults** to match your **Workspace Settings**.

#### Tab 4: `Media`
Browse previously uploaded workspace images or upload new files (`PNG`, `JPG`, `GIF`, `WebP`) directly without leaving the builder.

---

### Area 3: Center Canvas (Live Interactive Preview)

![Email Builder Center Canvas Preview](../zozomarket-frontend/public/documentation/email-builder-canvas.png)

- **Click Any Block to Select It:** The active block is highlighted with an amber outline (like the selected *Hi Alex…* paragraph above).
- **Drop Inside Columns:** Place headings, paragraphs, buttons, or images inside multi-column cards (such as *01 · Acoustic Desk Mat* and *02 · Machined Brass Lamp* above). Empty image placeholders stay neatly sized inside their column before an image is uploaded.
- **WYSIWYG Confidence:** What you see on the center canvas — colours, spacing, columns, and sample merge tags — matches the HTML delivered to subscriber inboxes.

---

### Area 4: Right Block Inspector (`Content | Style` Tabs)

![Email Builder Right Inspector — Content, Formatting and Style](../zozomarket-frontend/public/documentation/email-builder-inspector.png)

Whenever you select a block on the canvas, its dedicated settings panel opens on the right:

- **Top Block Actions (`↑` `↓` `⧉` `🗑`):** Move the block up or down, duplicate it, or delete it in one click.
- **`Content` Tab:**
  - **Text & Formatting (Headings, Paragraphs, Footers):** Apply **Bold (`B`)**, *Italic (`I`)*, Underline (`U`), Links (`🔗`), and **`+ Insert tag`** (`{{first_name}}`, `{{name}}`, `{{email}}`, `{{company_name}}`, `{{company_address}}`, `{{unsubscribe_url}}`, or any custom contact attribute like `{{plan}}`).
  - **Image Blocks:** Upload an image **directly inside the inspector** without switching to the Media Library, pick from existing Media, set **Alt Text**, optional **Click Link URL**, and alignment/width.
  - **Buttons, Columns & Product Cards:** Edit button label, URL, column split ratio, product title/price, and CTA link.
- **`Style` Tab:**
  - Adjust linked or individual **4-sided Padding** (`Top`, `Right`, `Bottom`, `Left`), **Background Colour** (including `Transparent`), **Border & Corner Radius**, and **Per-Column (`Col 1 / Col 2 / Col 3`) Styling** on multi-column rows.

---

### Building & Refining Emails with Zozo AI

You don't have to start from a blank canvas. Click the floating **Help me build** button below the email canvas (or **Build HTML with AI** in the **Code** tab) to describe the email you need in plain English:

![AI Email Builder Generated Result](../zozomarket-frontend/public/documentation/ai-email-builder-result.png)

- **Create new:** Describe your email (welcome message, product launch, newsletter, event invite, offer letter, or flash sale), pick an optional **Style** and **Tone**, and let Zozo AI assemble a complete layout automatically.
- **Refine current:** When editing an existing email, Zozo AI defaults to **Refine current** so you can update names, dates, sections, or colours while keeping the rest of your design untouched.
- **Review before keeping:** Use **Keep**, **Refine**, **Retry**, or **Discard** in the bottom review bar, and use **Format HTML** in the **Code** tab whenever you want tidy, cleanly indented HTML.

> [!TIP]
> For step-by-step examples, prompt ideas, and Brand Memory tips, read the dedicated **[Zozo AI Assistant & AI Email Builder Guide](13-ai-assistant-and-ai-email-builder)**.

---

## 3. Email Templates (`/email/templates`)

Organise and reuse your best email designs:
- **+ Create Template:** Click **Create Template** directly on the Templates page to build a new reusable layout in the Visual Email Builder.
- **Browse & Filter:** Filter templates by category (`Welcome`, `Newsletter`, `Promotional`, `Announcement`, etc.), preview full HTML rendering, duplicate a design as a starting point, or click **Edit** to update it in place without creating duplicates.

---

## 4. Email Campaigns (`/email/campaigns`)

Manage every broadcast from draft to delivery:

| Audience Option | Who Receives the Campaign |
| --- | --- |
| **All Subscribed Contacts** | Every active `Subscribed` contact in your workspace |
| **Specific Tags** | Subscribed contacts carrying your chosen tag(s) |
| **List / Segment** | Subscribed contacts matching a dynamic segment from **Lists & Segments** |

### Sending vs. Scheduling
- **Send Now:** Dispatches immediately through your configured AWS SES sender.
- **Schedule Campaign:** Pick your exact target **Date & Time** and choose your audience (**All Subscribers**, **Tags**, or **List / Segment**). Scheduled campaigns appear automatically on the **[Campaign Calendar](08-dashboard-and-calendar)**.
- **Safe Idempotent Sending:** ZozoMarket tracks every recipient individually so a contact never receives duplicate copies of the same campaign.

---

## 5. Individual Campaign Reports & Exports (`/email/campaigns/[id]`)

Click any sent campaign in **Email Campaigns** (or from **Dashboard** / **Campaign Calendar**) to open its dedicated **Campaign Report**:
- **Campaign Summary KPIs:** Emails Sent, Opened (`%` and unique opens), Clicked (`%` and unique clicks), Bounced (`%` and count), and Complaints (`unsubscribed` count).
- **Recipient Delivery Log:** Inspect every individual recipient's email address, delivery status (`Delivered`, `Opened`, `Clicked`, `Bounced`, `Complained`, `Failed`), and exact timestamps.
- **Unified Export Report Menu:**
  - **Print / Save as PDF:** Clean, properly spaced executive summary ready to share with stakeholders.
  - **Export Excel (`.xlsx`):** Multi-section workbook containing both the **Campaign Summary** and the full **Recipient Delivery Log**.
  - **Export CSV:** Raw tabular data for custom spreadsheet analysis.

---

## 6. Campaign Playbooks (User Point of View)

### Playbook 1: Weekly Newsletter Using a Reusable Master Template
1. Open **Email Templates → + Create Template** and design your branded newsletter shell (Logo, Intro Heading, 2-Column Featured Stories, Footer with `{{unsubscribe_url}}`).
2. Each week, open your saved newsletter template, swap the stories and upload new images inline, send a **Test Email** to yourself, and schedule it to your `Newsletter` segment.
3. After 48 hours, click the sent campaign to review its **Individual Campaign Report** and export the **Excel** summary for your team.

### Playbook 2: Targeted Product Promotion to a Dynamic Segment
1. Create a segment in **Lists & Segments** (for example *`Subscribed` + `VIP` tag*).
2. Open **Email Campaigns → + Create Campaign**, design your offer with a **Product Card** and **Promo Banner**, and select your `VIP` segment in the **Schedule Campaign** dialog.
3. Track live clicks and opens in the campaign's report and compare its bar against previous sends on your **Dashboard**.

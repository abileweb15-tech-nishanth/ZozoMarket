# Zozo AI Assistant & AI Email Builder: Complete User Guide

ZozoMarket includes built-in AI tools designed to save you time every day — whether you need quick step-by-step guidance inside the app or want to design and polish a complete email in seconds.

This guide explains how to use **Zozo AI Assistant**, the **AI Email Builder** (both Visual and HTML Code), **AI Settings & Brand Memory**, and **Super Admin AI Management** in plain, everyday language.

---

## 1. Zozo AI Assistant — Your In-App Helper

**Zozo AI Assistant** sits right inside your workspace so you can ask questions, troubleshoot settings, or learn how any ZozoMarket feature works without leaving the screen you are on.

![Zozo AI Assistant Panel](../zozomarket-frontend/public/documentation/ai-assistant-panel.png)

### How to Open Zozo AI Assistant
- Click the **Zozo AI icon** in the top-right header (right next to your profile initials), **or**
- Press **`Ctrl + J`** (Windows/Linux) or **`Cmd + J`** (Mac) from any page in ZozoMarket.

### What You Can Ask
Zozo AI automatically knows which page you are viewing and searches ZozoMarket's help guides to give you clear, step-by-step answers:
- **Page-specific help (`This page`):** Ask about the screen currently open — for example, *"What does Open Rate mean on my dashboard?"* or *"How do I schedule this campaign for my VIP segment?"*
- **Whole-platform help (`All platform`):** Switch the toggle at the top of the panel to **All platform** to ask general questions across campaigns, forms, contacts, automations, analytics, or AWS SES setup.

### Handy Controls Inside the Assistant Panel

| Control | What It Does |
| --- | --- |
| **`This page` / `All platform`** | Focuses Zozo AI on your current screen or searches across all ZozoMarket features |
| **Clickable Guide Links** | Jump straight to the exact user guide referenced in an answer |
| **Copy & Regenerate** | Copy an answer in one click or ask Zozo AI to try another explanation |
| **👍 / 👎 Feedback** | Let your team know whether an answer was helpful so guidance keeps improving |
| **History & New Chat** | Revisit previous conversations or start a fresh topic anytime |
| **Expand Width (`⤢`)** | Widen the panel when reading longer checklists or guides |
| **Platform Credits Strip** | Shows your remaining monthly AI credits and a 1-click **Switch / Settings** link |

> [!TIP]
> Keep your questions short and specific (up to **150 words**). Zozo AI responds with concise, step-by-step instructions so you can get back to work quickly.

---

## 2. AI Email Builder — Create & Refine Emails in Seconds

Inside the **Visual Email Builder** (`/email/builder`), you can describe the email you want in plain English and let Zozo AI build a complete, mobile-ready layout for you — or update an email you have already started.

```mermaid
flowchart LR
    P["1. Describe Your Email<br/>(Create new or Refine current)"] --> G["2. Zozo AI Builds It<br/>(Matches purpose, tone & style)"]
    G --> R["3. Review on Canvas<br/>(Keep · Refine · Retry · Discard)"]
    R -->|"Edit blocks or details"| S["4. Save, Test & Send<br/>(Visual or HTML Code)"]
```

### Creating a New Email From Scratch

![AI Email Builder Prompt Bar](../zozomarket-frontend/public/documentation/ai-email-builder-prompt.png)

1. Open **Email Campaigns → + Create Campaign** (or **Email Templates → + Create Template**).
2. Click the floating **Help me build** button at the bottom of the email canvas.
3. Describe the email you need — who it is for, what you want to share, and what action readers should take (up to **250 words**).
4. *(Optional)* Pick a **Style** (leave **Auto Style** selected to let Zozo AI pick the best look for your message, or choose **My Brand**, **Modern Colourful**, **Dark Luxe**, **Editorial**, **Bold Promo**, **SaaS Modern**, **Warm Organic**, **Vibrant Event**, or **Minimal**) and a **Tone** (**Friendly**, **Professional**, **Urgent**, or **Minimal**).
5. Click **Create ↑** (or press **Enter**) and watch Zozo AI assemble your email right on the canvas.

> [!NOTE]
> Zozo AI automatically understands the difference between a **promotional campaign**, a **welcome email**, a **newsletter**, a **meeting or event invitation**, a **payment confirmation**, and a **formal letter** (such as an internship offer or job update) — so it only includes sections that truly fit your message.

### Reviewing Your Generated Email

![AI Email Builder Generated Result and Review Bar](../zozomarket-frontend/public/documentation/ai-email-builder-result.png)

As soon as your email appears on the canvas, a compact review bar appears at the bottom with four simple choices:

| Button | What It Does |
| --- | --- |
| **✓ Keep** | Accepts the generated email so you can edit any block, upload photos, preview, or schedule |
| **Refine** | Opens the prompt bar in **Refine current** mode so you can ask for quick tweaks |
| **Retry** | Generates a fresh variation using your same prompt |
| **Discard** | Restores the exact email you had before running AI |

### Refining an Existing Email (Without Losing Your Design)
When your email already has content on the canvas, opening **Help me build** automatically selects **Refine current** and **Keep Current** style so your layout stays intact while Zozo AI makes only the changes you ask for:
- **Fill in details:** *"Replace the candidate name with Arjun Kumar, start date July 1, stipend ₹20,000/month, and location Coimbatore."*
- **Adjust tone or copy:** *"Make the introduction warmer and shorten the second paragraph."*
- **Update colours or buttons:** *"Change the main button text to Claim Your Seat and make it emerald green."*
- Want to start completely over instead? Simply click **Create new** inside the prompt bar.

### Using AI in HTML Code Mode

![AI Email Builder HTML Code Tab and Format HTML](../zozomarket-frontend/public/documentation/ai-email-builder-html.png)

Prefer working directly with HTML email code?
1. Switch the top toggle from **Visual** to **Code**.
2. Click **Build HTML with AI** at the bottom of the code editor to generate a full responsive HTML email from scratch or refine your existing HTML code.
3. Click **Format HTML** in the top-right toolbar at any time to neatly indent and clean up spacing across your HTML code.
4. Click **Preview** in the top bar to see exactly how your email will look on desktop and mobile before sending a test.

### Everyday Prompt Ideas You Can Try

| Email Type | Example Prompt |
| --- | --- |
| **Welcome Email** | *"Create a friendly welcome email for new Solstice Studio members with a warm introduction, 2 key benefits, and a button to explore our workspace essentials."* |
| **Product Launch** | *"Write a modern product launch announcement for our new wireless desk lamp with a bold hero, 3 feature highlights, and a Pre-Order Now button."* |
| **Promotional Sale** | *"Build a weekend 25% off flash sale email using code WEEKEND25 with a clear deadline and a Shop Now button."* |
| **Newsletter** | *"Create a clean monthly newsletter sharing 3 quick productivity tips, a featured customer story, and a link to our blog."* |
| **Event / Meeting Invite** | *"Write a crisp invitation for our Q3 Design Review meeting on Friday at 11 AM IST with a short agenda and an RSVP button."* |
| **Offer / Formal Letter** | *"Draft a professional internship offer letter for a Frontend Engineering Intern with placeholders for name, start date, stipend, and an acceptance button."* |

---

## 3. AI Settings, Your Own API Key & Brand Memory

Manage how your workspace uses AI under **Reports & Settings → Workspace Settings → AI Settings** (`/settings?section=ai`).

![Workspace AI Settings](../zozomarket-frontend/public/documentation/ai-settings.png)

### Platform AI Credits vs. Your Own API Key
- **Platform Credits (Default):** Every user gets an included monthly allowance of **Platform AI Credits** (which resets automatically on the **1st of each month**). You can check your exact remaining balance here or at the bottom of the Zozo AI Assistant panel.
- **Own API Key:** If you use up your monthly Platform Credits — or simply prefer to use your own AI account — switch **Current AI Usage Mode** to **Own API Key**, choose your provider (**Google Gemini**, **OpenAI**, or **Anthropic**), paste your API key, click **Test Connection**, and save.
  - Usage with your own key **does not count** against your monthly Platform Credits.
  - Your key is stored securely and you can switch back to **Platform Credits** anytime.

### AI Brand & Design Memory
Scroll down inside **AI Settings** to teach the AI Email Builder how your brand looks and sounds:
- Add simple **Brand Rules** (for example, *"Always greet readers warmly by first name"*, *"Use short scannable paragraphs"*, or *"Prefer crisp white cards with warm amber buttons"*).
- Zozo AI remembers these preferences automatically whenever you build or refine an email, and you can edit or remove any rule at any time.

---

## 4. AI Management (For Platform Super Admins)

If you manage a ZozoMarket installation as a **Super Admin**, open **AI Management** (`/admin/ai`) from the Super Admin Console to oversee platform-wide AI usage.

![Super Admin AI Management Dashboard](../zozomarket-frontend/public/documentation/admin-ai-management.png)

From one screen, Super Admins can:
- **Track Platform Usage:** View total platform requests, token usage trends (`Daily`, `Weekly`, or `Monthly`), and overall success rates — calculated strictly from **Platform Credits** usage (personal user API keys are tracked separately so your platform bill stays accurate).
- **Manage Per-User Limits (`User-wise Usage`):** See which users are on Platform Credits vs. Own API Key and adjust any individual user's monthly credit limit with **Set Limit**.
- **Review Activity (`Request & Error Logs`):** Filter recent AI requests by status or search term to troubleshoot issues quickly.
- **Configure Defaults & Refresh Help Guides (`Model Settings & Knowledge Base`):** Update the default AI provider, model, or monthly reset period, and click **Re-index Knowledge Base** whenever documentation guides are updated so Zozo AI always quotes the latest help articles.

---

## Related Guides
- **[Email Campaigns, Visual Builder & Templates](10-email-campaigns-builder-and-templates)** — Full walkthrough of blocks, columns, styles, templates, and scheduling.
- **[Analytics, Media & Settings](12-analytics-media-and-settings)** — Brand settings, sending defaults, AWS setup, and campaign reporting.
- **[User Guide Overview](05-user-guide-features)** — Quick tour of every feature in ZozoMarket.

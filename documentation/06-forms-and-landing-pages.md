# Forms & Landing Pages: Complete User Guide

**Forms & Landing Pages** (`Audience & Tools → Forms & Landing Pages`) lets you turn website visitors, blog readers, webinar guests, and social media followers into subscribed, tagged contacts inside ZozoMarket — without third-party form tools or custom backend code.

Every signup form you build works in **two ways at the same time**:
1. **As an embeddable form** you can paste into WordPress, Webflow, Shopify, or any HTML website.
2. **As a standalone hosted landing page** (`/f/<your-slug>`) you can share directly in social media bios, QR codes, or partner campaigns even if you do not have a website yet.

![Forms & Landing Pages Overview](../zozomarket-frontend/public/documentation/forms-overview.png)

---

## 1. How a Form Submission Works Behind the Scenes

When a visitor fills out your form, ZozoMarket handles validation, subscriber creation, tagging, and automation enrollment automatically:

```mermaid
flowchart LR
    V["Website Visitor<br/>(WordPress, HTML, or /f/slug)"] -->|"Submits form"| SEC["Security & Consent Check<br/>(Allowed Domains + Honeypot)"]
    SEC -->|"Creates or updates"| C["Contacts & Audience<br/>(Subscribed or Pending Opt-In)"]
    C -->|"Applies Auto-Tags"| T["Tags & Dynamic Segments<br/>(e.g. Newsletter, VIP Waitlist)"]
    T -->|"Fires Trigger"| A["Email Automation<br/>(Instant Welcome Series)"]
    SEC -->|"Records analytics"| S["Form Submissions & CSV Export<br/>(Views · Signups · Conversion %)"]
```

> [!TIP]
> Because every form can apply **Auto-Tags** automatically, you never have to export leads from your website and import them into ZozoMarket by hand.

---

## 2. Choosing the Right Form Type (Use Cases)

When you click **+ Create Form**, you can organise your forms into four types depending on how you plan to use them:

| Form Type | Best For | Real-World Example |
| --- | --- | --- |
| **Signup Forms** | Standard newsletter & digest subscriptions | *"Subscribe to our Friday Studio Digest"* box at the bottom of blog articles |
| **Embedded Forms** | Inline website sections, footers, and sidebars | Website footer opt-in or a *"Request Product Catalogue"* form on a service page |
| **Popup Forms** | High-visibility timed overlays on external websites | A modal popup appearing **5 seconds** after a visitor lands on your store (`Once per visitor`) |
| **Landing Pages** | Standalone shareable signup pages (no website needed) | Sharing `https://yourdomain.com/f/webinar-register` on LinkedIn, Instagram, or event slides |

---

## 3. Step-by-Step Builder Walkthrough

Click any form in your list (or click **+ Create Form**) to open the **two-pane Form Builder**. Changes you make on the left appear **instantly** in the **Live Renderer Preview** on the right.

### Tab 1: `Fields` — Collect the Exact Information You Need

![Form Builder — Fields & Custom Inputs](../zozomarket-frontend/public/documentation/forms-builder-fields.png)

- **Email (Always Required):** Every submission requires a valid email address so ZozoMarket can identify and deduplicate the subscriber.
- **Name:** Toggle **Show** and **Required** depending on whether you want first-name personalisation (`{{first_name}}`) in your emails.
- **Add Custom Fields:** Collect structured audience data beyond name and email:
  - **Text** — Company name, job title, city, or phone number.
  - **Multi-line Text (`textarea`)** — Questions for a speaker or project notes.
  - **Dropdown (`select`)** — Let visitors choose an interest (for example *Design*, *Engineering*, *Marketing*).
  - **Radio Choices (`radio`)** — Single-choice selection visible right on the card (for example *Team Size: 1–10 / 11–50 / 50+*).
  - **Checkbox (`checkbox`)** — Extra opt-in preferences.
  - **Date (`date`)** — Birthday, renewal date, or preferred event date.
- **Reorder & Edit:** Drag fields with the grip handle (or use the up/down arrows), and click any field to customize its **Label**, **Attribute key**, **Placeholder**, **Help text**, and **Required** rule.

> [!NOTE]
> Testing your form inside the right-hand **Live Renderer Preview** validates required fields and shows your thank-you state **without** creating test contacts in your real audience list.

---

### Tab 2: `Design` — Match Your Brand & Preview Mobile vs. Desktop

![Form Builder — Design & Responsive Preview](../zozomarket-frontend/public/documentation/forms-builder-design.png)

Open the **Design** tab to style the form visually:
- **Form Headline & Supporting Description:** Write a clear value proposition telling visitors what they will receive and how often.
- **Layout Style:** Choose **Stacked** (vertical fields, best for multi-field forms and popups) or **Inline** (side-by-side input and button, ideal for compact newsletter bars).
- **Brand Colours & Shape:** Pick your **Accent / Button Colour**, **Button Text Colour**, **Card Background**, **Text Colour**, and **Corner Radius** (`0px` sharp editorial edges up to `24px` rounded cards).
- **Button & Consent Wording:** Customise the submit button text (for example *"Send Me the Free Guide"*) and explicit marketing consent checkbox label.
- **Popup Behaviour** *(for Popup Forms)*: Configure **Popup Delay (seconds)** and **Show Frequency** (`Once per session`, `Once per visitor`, or `Every page view`).
- **Desktop / Mobile Toggle:** Use the monitor and phone icons in the top-right corner of the preview pane to verify how your form looks on mobile screens before publishing.

---

### Tab 3: `Settings` — Auto-Tags, Double Opt-In & Domain Security

In the **Settings** tab, control what happens after someone submits your form:

1. **Public URL Slug (`/f/<slug>`):** When you click **+ Create Form**, ZozoMarket generates a clean URL slug from your form name automatically, and you can customise `/f/<slug>` anytime in **Settings** (or click **Match form name**). Every slug is **globally unique across ZozoMarket**: if two workspaces create a form with the same name, the second form automatically receives a unique suffix (for example `/f/weekly-newsletter-a3f9`), and every submission is stored strictly inside the workspace that owns that form.
2. **Auto-Tags:** Add one or more workspace tags (for example `WordPress Lead`, `Autumn Waitlist`). Every person who submits this form automatically receives those tags.
3. **Double Opt-In:**
   - **OFF (Single Opt-In):** Contacts are marked **Subscribed** immediately upon submitting.
   - **ON (Double Opt-In):** New contacts start as **Pending** and receive a confirmation email via Amazon SES; they become **Subscribed** only after clicking the confirmation link.
4. **After Submit (Thank-You Message vs. Redirect URL):** Display an inline confirmation message or redirect subscribers to an external URL (such as a downloadable PDF guide or thank-you page).
5. **Allowed Domains (`Security`):** Optionally list the exact website domains allowed to embed and submit this form (for example `yourstore.com`, `blog.yourstore.com`). Leave empty to allow embedding on any domain.

---

### Tab 4: `Publish` — Embed on WordPress, Any Website, or Share a Link

![Form Builder — Publish Snippets & WordPress Guide](../zozomarket-frontend/public/documentation/forms-builder-publish.png)

First click **Publish** in the top-right bar so your form status is **Live**, then open the **Publish** tab to copy your preferred integration snippet:

| Embed Method | When to Choose It | How It Works |
| --- | --- | --- |
| **1. JavaScript Widget (Recommended)** | WordPress, Webflow, Squarespace, custom sites | Renders inside an isolated **Shadow DOM** so your website's CSS never breaks the form's fonts, spacing, or button colours |
| **2. Auto-Resizing Iframe** | Strict CMS environments that block `<script>` tags | Embeds `/f/<slug>?embed=1` and resizes height automatically as fields or messages change |
| **3. Plain HTML `<form>`** | Custom developer templates | Zero-JavaScript native HTML form posting directly to ZozoMarket |
| **4. Hosted Landing Page URL** | Social bios, emails, QR codes, ads | Standalone page at `/f/<slug>` ready to share immediately |

#### Hosted Public Landing Page View (`/f/<slug>`)

![Hosted Public Signup Landing Page](../zozomarket-frontend/public/documentation/forms-hosted-page.png)

#### WordPress Integration (4 Easy Ways)
Inside the **Publish** tab, switch to the **WordPress Guide** section for exact instructions tailored to your WordPress setup:
- **WordPress Block Editor (Gutenberg):** Add a **Custom HTML** block on any page or post, paste the **JavaScript Widget** snippet, and click **Update**.
- **Elementor:** Drag the **HTML** widget into any section, paste the snippet into **HTML Code**, and click **Publish**.
- **Classic Editor:** Switch from the *Visual* tab to the **Text** tab (important so WordPress does not strip `<script>` tags), paste the snippet, and save.
- **Site-Wide Popup Form (WPCode / Header & Footer):** Set your form type to **Popup Forms**, then paste the JavaScript snippet into **Code Snippets → Header & Footer → Footer** to display your timed popup across your entire WordPress site.

---

## 4. Viewing Submissions, Conversion Rates & Exporting CSV

Switch from **Builder** to **Submissions** in the top bar of any form to inspect performance and individual signups:

![Form Submissions & CSV Export](../zozomarket-frontend/public/documentation/forms-submissions.png)

- **Conversion Tracking:** ZozoMarket tracks **Views** (unique loads of your hosted or embedded form), **Signups**, and **Conversion %** (`Signups ÷ Views`).
- **Labeled Custom Answers:** Every custom field you added on the `Fields` tab appears clearly alongside the subscriber's name, email, consent status, and timestamp.
- **1-Click CSV Export:** Click **Export CSV** to download a spreadsheet of all submissions for that form (protected against spreadsheet formula injection).

---

## 5. Future Use: Scalable Growth Playbooks (User Point of View)

Once your first form is live, you can combine **Forms + Tags + Segments + Automations** to run complete marketing funnels on autopilot:

### Playbook 1: Automated Welcome & Lead Magnet Delivery
1. Create an **Embedded Form** for your website footer and add the Auto-Tag `Newsletter Signup`.
2. Open **Email Marketing → Email Automation** and create a workflow with the trigger **`Form is submitted`** (or **`Tag is added: Newsletter Signup`**).
3. Add a **Send email** step delivering your welcome guide, followed by a **Wait 2 days** step and an **If / else** branch checking whether the subscriber clicked your key link.
4. Every future website visitor now receives an immediate, personalised welcome sequence without manual work.

### Playbook 2: Product Launch or Event Waitlist (No Website Needed)
1. Create a **Landing Page** form (`/f/autumn-launch`), add a **Dropdown** field (*"What are you most excited about?"*), and set the Auto-Tag `Launch Waitlist`.
2. Share the `/f/autumn-launch` link across social media, partner newsletters, or event QR codes.
3. Open **Audience & Tools → Lists & Segments** to create a dynamic segment matching `Launch Waitlist`, then schedule your launch-day **Email Campaign** directly to that high-intent group.

### Playbook 3: Multi-Site Source Attribution
1. Create separate forms for each acquisition channel (for example *Blog Inline Signup*, *Exit Popup*, and *Webinar Registration*), each with its own distinct **Auto-Tag**.
2. Compare **Views**, **Signups**, and **Conversion %** side by side on the **Forms & Landing Pages** table to see which placement brings your most engaged subscribers, then inspect downstream open and click rates in **Email Analytics**.

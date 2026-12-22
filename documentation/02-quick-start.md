# Quick Start: Send Your First Campaign

This guide takes you from creating or signing into your workspace all the way to launching a campaign and reading your analytics. Allow about **15 minutes** and follow the steps in order.

**Your checklist**

1. Create your account or sign in
2. Set up your workspace and brand
3. Set your sender details
4. Connect Amazon SES (one time)
5. Add contacts, tags, or a signup form
6. Design your email visually
7. Send a test, then launch or schedule
8. Check Email Analytics & SES CloudWatch

---

## Step 1: Create your account or sign in

- **Creating a new workspace (`/signup`):** Click **Start Creating** on the ZozoMarket homepage (or open `/signup`) to walk through the 3-step guided onboarding:
  1. **Account:** Your name, work email, and password.
  2. **Workspace:** Your company/studio name and physical mailing address (required in marketing email footers).
  3. **Sending Identity:** Your default **From name** and **From email** address.
- **Signing into an existing workspace (`/login`):** Enter your **email** and **password** on the Sign In screen.

![Sign in page with reCAPTCHA protection](../zozomarket-frontend/public/documentation/login.png)

- **Security check:** If your administrator enabled Google reCAPTCHA, tick **"I'm not a robot"** before clicking **Sign in** (or look for the automatic *"Protected by Google reCAPTCHA"* badge when invisible v3 protection is active).
- **Profile customisation:** Once signed in, click your name/avatar in the top-right header and choose **Profile** (`/profile`) at any time to upload a profile photo or update your password.

---

## Step 2: Set up your workspace and brand

Go to **Reports & Settings → Workspace Settings**.

### Workspace Profile

Confirm your **workspace name**, **website**, **time zone**, and **physical mailing address**. ZozoMarket automatically injects `{{company_address}}` into your email footers so every broadcast stays compliant with international anti-spam rules.

![Workspace Profile settings](../zozomarket-frontend/public/documentation/settings-profile.png)

### Brand Settings

Open **Brand Settings**, upload your **logo**, and pick your **brand colour** and **default font**. Starter templates in the Email Builder automatically adapt to these brand settings so new designs immediately match your identity.

![Brand Settings with live preview](../zozomarket-frontend/public/documentation/settings-brand.png)

> [!TIP]
> Inside the Email Builder, you can click **Apply Brand Defaults** under the **Style** tab at any time to align any email's colours, logo, and typography with your saved brand.

---

## Step 3: Set your sender details

Open **Email Sending Defaults** and confirm:

| Field | What it means | Example |
| --- | --- | --- |
| **From name** | The sender name subscribers see in their inbox | `Solstice Studio` |
| **From email** | Your verified Amazon SES sender address | `hello@yourbrand.com` |
| **Reply-to** | Where subscriber replies are routed (optional) | `support@yourbrand.com` |

![Email Sending Defaults](../zozomarket-frontend/public/documentation/settings-sending.png)

---

## Step 4: Connect Amazon SES (one time)

ZozoMarket sends email through Amazon SES in your own AWS account. Open **AWS Settings**, enter your **AWS Access Key ID**, **AWS Secret Access Key**, and **Region**, then click **Save Connection Settings**.

ZozoMarket automatically creates and links your workspace-scoped SES Configuration Set (`zozomarket-<workspace-slug>-tracking`), SNS/SQS real-time event pipeline, CloudWatch metric destination, and optional S3 media bucket. Full step-by-step AWS instructions are in [AWS Setup & Configuration](03-aws-setup-and-configuration).

> [!IMPORTANT]
> Pick the **exact AWS region** where your sender email or domain is verified in Amazon SES. New AWS accounts start in the **SES Sandbox** (which only delivers to verified addresses) — request SES production access before emailing live subscribers.

---

## Step 5: Add contacts, tags, or a signup form

Go to **Audience & Tools → Contacts & Audience**.

- **Add one subscriber:** Click **Add Contact**, enter their name and email, pick tags (e.g. `Newsletter Weekly`), and confirm consent.
- **Bulk upload:** Click **Import CSV** and upload a spreadsheet containing `email`, `name`, and optional `tags` columns.
- **Collect leads automatically:** Open **Audience & Tools → Forms & Landing Pages** to publish a hosted `/f/<slug>` signup page or paste an embed snippet onto WordPress or your website. See the full [Forms & Landing Pages Guide](06-forms-and-landing-pages).

![Contacts & Audience](../zozomarket-frontend/public/documentation/contacts.png)

Organise your audience as it grows:
- **Tags** (**Audience & Tools → Tags**) label people by interest or acquisition channel (e.g. `VIP Customers`, `WordPress Lead`).
- **Lists & Segments** (**Audience & Tools → Lists & Segments**) dynamically group people matching tag, status, and source rules.

---

## Step 6: Design your email visually

Click **Create Campaign** on the Dashboard (or open **Email Marketing → Email Campaigns → New Campaign**) to launch the **Visual Email Builder**.

![Email Builder](../zozomarket-frontend/public/documentation/email-builder.png)

1. **Pick a starting point:** Use the **Layouts** tab on the left to load a brand-ready starter layout, or click **Import Template** to start from a saved template.
2. **Drag blocks onto the canvas (or directly into columns):** From the **Blocks** tab, add Headings, Paragraphs, Images, Buttons, **2- or 3-Column rows**, Product Cards, Promo Banners, Social Icons, Dividers, Spacers, and Footers.
3. **Fine-tune Content & Style:** Click any block on the canvas to open its right-hand inspector with dedicated **Content** and **Style** tabs (including 4-side padding, borders, backgrounds, and per-column `Col 1 / Col 2 / Col 3` styling).
4. **Insert media & merge tags:** Pull uploaded assets from the **Media** tab and personalise copy with merge tags such as `{{first_name}}` and `{{unsubscribe_url}}`.

---

## Step 7: Send a test, then launch or schedule

1. Enter a compelling **Subject line** and **Preheader** preview text.
2. Select your **Audience** (all subscribed contacts, specific tags, or form signups) and review the live recipient count estimate.
3. Click **Send test** to inspect the rendered email in your own desktop and mobile inbox.
4. Click **Send now** for immediate delivery, or choose a date and time to **Schedule** it on the **Campaign Calendar**.

---

## Step 8: Check Email Analytics & SES CloudWatch

As subscribers receive, open, and click your campaign, live metrics flow into your workspace:

- **Dashboard:** Review KPI cards, filter charts by **Mail source** (`All mail`, `Campaigns only`, `Automations only`), and compare campaign rates vs. raw email counts.
- **Email Analytics (`/analytics`):** Inspect **Email Analytics** (workspace engagement trends and campaign comparison tables) alongside **AWS SES CloudWatch** (hourly `24h` and daily `7d`–`90d` AWS telemetry), and click **Export Report** to save an executive **PDF** or download a **CSV**.

![Email Analytics](../zozomarket-frontend/public/documentation/analytics.png)

**Congratulations — you've launched your first ZozoMarket campaign!** Next, capture website leads automatically with [Forms & Landing Pages](06-forms-and-landing-pages) or build an automated welcome journey in [Email Automation](05-user-guide-features#6-email-automation-emailautomations).

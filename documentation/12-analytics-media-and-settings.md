# Email Analytics, Media Library & Workspace Settings: Complete User Guide

This guide covers the reporting, asset management, and account configuration tools under **Audience & Tools** and **Reports & Settings** so you can measure results, share clean executive reports, manage images, and keep your workspace brand and AWS sending defaults in top shape.

---

## 1. Email Analytics & AWS SES CloudWatch (`/analytics`)

Under **Reports & Settings → Email Analytics**, ZozoMarket gives you two complementary reporting tabs plus 1-click exports.

### Tab 1: Email Analytics (Workspace Campaign & Automation Reporting)

![Email Analytics](../zozomarket-frontend/public/documentation/analytics.png)

- **Date Range & Mail Source Filters:** Slice metrics by `Last 7 days`, `Last 30 days`, `Last 90 days`, or custom dates, and filter by **Mail source** (`All mail`, `Campaigns only`, `Automations only`).
- **Individual Campaign & Automation Report Filter:** Pick **All campaigns** for an aggregate view, or select any individual **Email Campaign** or **Email Automation** right from the filter dropdown to inspect its isolated open rate, click rate, bounce rate, and recipient delivery performance.
- **Comparison Bar Chart:** Visually compare **both Email Campaigns and Email Automations** side by side by percentage rates or raw send volume.
- **Unified Export Report Menu:** Click **Export Report** to download cleanly formatted reports matching the same structure across the whole app:
  - **Print / Save as PDF:** Cleanly spaced, print-ready summary report.
  - **Export Excel (`.xlsx`):** Structured workbook containing summary metrics and detailed recipient/campaign rows.
  - **Export CSV:** Lightweight raw spreadsheet export.

### Tab 2: AWS SES CloudWatch (Live AWS Telemetry)

![AWS SES CloudWatch Telemetry](../zozomarket-frontend/public/documentation/analytics-cloudwatch.png)

- Queries Amazon CloudWatch metrics directly for your workspace's active AWS region (`24h` hourly buckets and `7d`, `30d`, `90d` daily buckets).
- Filter across **`All SES Campaigns`** or isolate a single SES campaign tag to inspect its **SES Event Funnel** (`Sends → Deliveries → Opens → Clicks → Bounces → Complaints`).
- Export executive PDF or CSV summaries with one click.

---

## 2. Media Library (`/media`)

Keep all your logos, product photos, headers, and promotional graphics organised in one place (`Audience & Tools → Media Library`):
- **Drag-and-Drop or Browse Upload:** Upload `PNG`, `JPEG`, `GIF`, `WebP`, `MP4`, `WebM`, or `PDF` files (stored in your workspace's configured Amazon S3 bucket or local storage with automatic inline fallback).
- **Grid & List Views:** Switch between visual **Grid** thumbnails and compact **List** view, and search assets instantly by filename.
- **Manage Assets:** Hover any card (or use List view actions) to **Rename** or **Delete** files.
- **Direct Email Builder Access:** Every uploaded image is immediately available inside the **Visual Email Builder** under the **Media** tab and inside every **Image** block's inline uploader.

---

## 3. Your Profile (`/profile`) & Persistent Sessions

![Your Profile Settings](../zozomarket-frontend/public/documentation/settings-profile.png)

Click your avatar in the top-right corner of the app to open **Your Profile**:
- **Profile Photo & Display Name:** Upload or remove your avatar and update your display name.
- **Change Password:** Update your account password at any time after confirming your current password.
- **Persistent Login Sessions:** ZozoMarket maintains your signed-in session securely across browser tabs and page reloads so you do not have to log in again every time you open a new tab.

---

## 4. Workspace Settings (`/settings`)

Configure your workspace identity, branding, email sending defaults, AWS connection, and AI preferences in five focused sections:

### Workspace Profile & Brand Settings
![Brand Settings](../zozomarket-frontend/public/documentation/settings-brand.png)
- **Workspace Profile:** Set your company name, default time zone, website URL, and physical mailing address (automatically populated into email footers via `{{company_address}}`).
- **Brand Settings:** Upload your **Brand Logo**, pick your primary **Brand Colour**, and select your default **Font**. Clicking **Apply Brand Defaults** in the Visual Email Builder pulls these settings automatically.

### Email Sending Defaults
![Sending Defaults](../zozomarket-frontend/public/documentation/settings-sending.png)
- Configure your default **From Name**, **From Email** (verified in Amazon SES), and **Reply-To** address.
- Toggle **Track Opens** and **Track Clicks** for workspace emails.

### AWS Settings
![AWS Settings](../zozomarket-frontend/public/documentation/settings-aws.png)
- Connect your workspace's AWS Access Key, Secret Key (encrypted at rest), and preferred **AWS Region**.
- Use built-in provisioning to verify your SES Configuration Set, SQS Event Queue (for real-time Opens, Clicks, Bounces, and Complaints), and S3 Media Bucket.
- For step-by-step AWS setup instructions and exact IAM policies, see **[AWS Setup & Config](03-aws-setup-and-configuration)** and **[AWS IAM Policies](04-aws-iam-policies)**.

### AI Settings & Brand Memory
![Workspace AI Settings](../zozomarket-frontend/public/documentation/ai-settings.png)
- **Platform AI Credits:** Track your included monthly AI credit balance (resets automatically on the 1st of each month).
- **Platform Credits vs. Own API Key:** Switch anytime between included **Platform Credits** and your **Own API Key** (Google Gemini, OpenAI, or Anthropic) with a built-in **Test Connection** check.
- **AI Brand & Design Memory:** Save simple brand voice and styling rules so the **AI Email Builder** automatically matches your look and tone.
- For full details on Zozo AI Assistant, AI Email Builder, and Super Admin AI Management, see **[Zozo AI Assistant & AI Email Builder](13-ai-assistant-and-ai-email-builder)**.

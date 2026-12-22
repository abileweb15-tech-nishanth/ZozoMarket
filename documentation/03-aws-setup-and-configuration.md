# AWS Setup & Configuration

ZozoMarket sends your campaigns and automated emails through **Amazon Simple Email Service (SES)** in your own AWS account. Once you connect your AWS credentials in **Workspace Settings → AWS Settings**, ZozoMarket automatically resolves and provisions the full email tracking, CloudWatch telemetry, and optional S3 media pipeline.

![Workspace AWS Settings](../zozomarket-frontend/public/documentation/settings-aws.png)

---

## Before you begin

1. **Choose your AWS Region**
   - Pick the region where your sender email address or domain is verified in Amazon SES (for example `us-east-1` or `ap-southeast-2`).
   - Your **Region** setting in ZozoMarket must match your verified SES identity region.
2. **Verify your Sender Identity in Amazon SES**
   - In the AWS Console, open **Amazon SES → Verified identities** and verify either your sending **Domain** (recommended, with Easy DKIM records) or individual **Email address** matching your **Email Sending Defaults → From Email**.
3. **Move out of the SES Sandbox**
   - New AWS accounts start in **SES Sandbox** mode, which restricts sending to verified recipient addresses only and caps daily volume.
   - Open **Amazon SES → Account dashboard → Request production access** before sending campaigns to subscribers.

---

## Connecting AWS in ZozoMarket

1. Open **Reports & Settings → Workspace Settings** and select **AWS Settings**.
2. Enter your **AWS Access Key ID** and **AWS Secret Access Key** (see [AWS IAM Policies](04-aws-iam-policies) for ready-to-copy JSON policies).
3. Choose your **Region**.
4. Configure optional switches:
   - **Store Media & Email Images in Amazon S3**: Recommended for production so uploaded images are served via public HTTPS URLs instead of inline MIME attachments.
   - **Disable Encryption for Secret Key (Not Recommended)**: Leave unchecked in production so your AWS Secret Key is encrypted at rest with the server's `SECRET_KEY`.
5. Click **Save Connection Settings**.

> [!TIP]
> You can rotate keys at any time using **Replace** next to the masked **AWS Access Key ID** or **AWS Secret Access Key** fields without losing your workspace settings.

---

## What ZozoMarket Auto-Provisions

When you click **Save Connection Settings**, ZozoMarket connects to AWS and automatically sets up a dedicated tracking and media pipeline for your workspace.

### Workspace-Scoped Resource Naming

Every new workspace automatically gets its own AWS-safe resource prefix derived from your **Workspace Name**:

```text
<prefix> = zozomarket-<workspace-slug>
```

- Lowercase letters, numbers, and hyphens only (up to 24 characters for `<workspace-slug>`).
- **Example:** If your workspace is named **Acme Studio**, your prefix is **`zozomarket-acme-studio`**.
- **Why this matters:** Multiple workspaces can safely connect to the same AWS account and region without mixing up SQS events, CloudWatch analytics, SES configuration sets, or S3 media files.
- **Existing (legacy) workspaces:** Workspaces created before workspace-scoped naming keep their original `zozomarket-*` resource names automatically — no reconfiguration is required.

> [!TIP]
> You can check your workspace's exact resource names at any time under **Workspace Settings → AWS Settings** inside the **Auto-Configured AWS Pipeline** card (**Configuration Set**, **CloudWatch Dimension**, **SQS Event Queue**, and **S3 Media**).

```mermaid
flowchart LR
    ZM["ZozoMarket Backend"] -->|"1. sts:GetCallerIdentity"| STS["AWS Account ID"]
    ZM -->|"2. Create / Resolve"| SQS["SQS Queue<br/><prefix>-ses-events-queue"]
    ZM -->|"3. Create Topic & Subscribe"| SNS["SNS Topic<br/><prefix>-ses-events"]
    SNS -->|"sqs:SendMessage"| SQS
    ZM -->|"4. Create Config Set"| SES["SES v2 Config Set<br/><prefix>-tracking"]
    SES -->|"<prefix>-cloudwatch"| CW["CloudWatch Metrics<br/>Dimension: campaign = <prefix>"]
    SES -->|"<prefix>-sns"| SNS
    ZM -->|"5. Optional S3 Media"| S3["S3 Bucket<br/><prefix>-media-<account>-<region>"]
```

### Auto-Provisioned Resource Reference

Replace `<prefix>` with your workspace prefix (for example `zozomarket-acme-studio`). Legacy workspaces use `zozomarket`.

| Component | Resource Name | Example (`Acme Studio`) | Purpose |
| --- | --- | --- | --- |
| **SES Configuration Set** | `<prefix>-tracking` | `zozomarket-acme-studio-tracking` | Attached to every outbound campaign, automation, and test email (`SendingEnabled`, `ReputationMetricsEnabled`) |
| **CloudWatch Destination** | `<prefix>-cloudwatch` | `zozomarket-acme-studio-cloudwatch` | Publishes `SEND`, `DELIVERY`, `OPEN`, `CLICK`, `BOUNCE`, `COMPLAINT`, `REJECT` using `MESSAGE_TAG` dimension `campaign` (default `<prefix>`) |
| **SNS Event Destination** | `<prefix>-sns` | `zozomarket-acme-studio-sns` | Publishes real-time per-recipient SES events to SNS |
| **SNS Topic** | `<prefix>-ses-events` | `zozomarket-acme-studio-ses-events` | Fans out SES event notifications to SQS |
| **SQS Queue** | `<prefix>-ses-events-queue` | `zozomarket-acme-studio-ses-events-queue` | `https://sqs.<region>.amazonaws.com/<account-id>/<prefix>-ses-events-queue` with resource policy allowing `sns.amazonaws.com` (`aws:SourceArn`) |
| **S3 Media Bucket** *(optional)* | `<prefix>-media-<account-id>-<region>` | `zozomarket-acme-studio-media-123456789012-us-east-1` | Stores uploaded images under `/media/*` with public read policy (`s3:GetObject`) and `GET`/`HEAD` CORS (auto-trimmed to ≤63 chars) |

---

## How CloudWatch Telemetry Powers Your Analytics

Every outbound email sent by ZozoMarket attaches your workspace's `<prefix>-tracking` Configuration Set alongside a `campaign` SES Message Tag (for example your campaign's slug/ID, or `automation-<id>` for automated steps, with `<prefix>` as the default dimension value).

When you open **Reports & Settings → Email Analytics → AWS SES CloudWatch**:
- ZozoMarket queries Amazon CloudWatch via `cloudwatch:GetMetricData` (and `cloudwatch:ListMetrics` discovery) to render **hourly (`24h`)** and **daily (`7d`, `30d`, `90d`)** SES trend charts, event funnels, and per-campaign delivery/open/click/bounce rates.
- If any emails were dispatched through your workspace's `<prefix>-tracking` Configuration Set without an explicit `campaign` tag, ZozoMarket automatically falls back to the `ses:configuration-set = <prefix>-tracking` CloudWatch dimension so zero sends go unaccounted for.

---

## S3 Media Storage vs. Inline MIME Fallback

- **When S3 Media Storage is ON** and bucket provisioning succeeds:
  - Images uploaded in **Media Library** or **Email Builder** are uploaded to `s3://<prefix>-media-<account-id>-<region>/media/<key>` and embedded via HTTPS URL.
  - Emails stay lightweight and load faster across mobile and desktop clients.
- **When S3 Media Storage is OFF** (or your IAM user lacks bucket permissions):
  - ZozoMarket automatically stores images in local media storage and attaches them as **Inline MIME (`CID`)** images when dispatching emails.
  - The **Auto-Configured AWS Pipeline** card in **AWS Settings** shows your active mode (`<prefix>-media-...` vs. `Inline MIME (CID)`).

---

## AWS Encryption Setting

By default, ZozoMarket encrypts your `AWS Secret Access Key` before saving it in the database.

> [!WARNING]
> Only check **Disable Encryption for Secret Key (Not Recommended)** for isolated local debugging if your server `SECRET_KEY` changes frequently. Keep encryption enabled in all staging and production environments.

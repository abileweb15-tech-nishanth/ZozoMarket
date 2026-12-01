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

When you click **Save Connection Settings**, ZozoMarket connects to AWS (`aws_provisioner.py`) and sets up the following pipeline automatically:

```mermaid
flowchart LR
    ZM["ZozoMarket Backend"] -->|"1. sts:GetCallerIdentity"| STS["AWS Account ID"]
    ZM -->|"2. Create / Resolve"| SQS["SQS Queue<br/>zozomarket-ses-events-queue"]
    ZM -->|"3. Create Topic & Subscribe"| SNS["SNS Topic<br/>zozomarket-ses-events"]
    SNS -->|"sqs:SendMessage"| SQS
    ZM -->|"4. Create Config Set"| SES["SES v2 Config Set<br/>zozomarket-tracking"]
    SES -->|"zozomarket-cloudwatch"| CW["CloudWatch Metrics<br/>Dimension: campaign"]
    SES -->|"zozomarket-sns"| SNS
    ZM -->|"5. Optional S3 Media"| S3["S3 Bucket<br/>zozomarket-media-<account>-<region>"]
```

### Auto-Provisioned Resource Reference

| Component | Resource Name | Purpose |
| --- | --- | --- |
| **SES Configuration Set** | `zozomarket-tracking` | Attached to every outbound campaign, automation, and test email (`SendingEnabled`, `ReputationMetricsEnabled`) |
| **CloudWatch Destination** | `zozomarket-cloudwatch` | Publishes `SEND`, `DELIVERY`, `OPEN`, `CLICK`, `BOUNCE`, `COMPLAINT`, `REJECT` using `MESSAGE_TAG` dimension `campaign` (default `zozomarket`) |
| **SNS Event Destination** | `zozomarket-sns` | Publishes real-time per-recipient SES events to SNS |
| **SNS Topic** | `zozomarket-ses-events` | Fans out SES event notifications to SQS |
| **SQS Queue** | `zozomarket-ses-events-queue` | `https://sqs.<region>.amazonaws.com/<account-id>/zozomarket-ses-events-queue` with resource policy allowing `sns.amazonaws.com` (`aws:SourceArn`) |
| **S3 Media Bucket** *(optional)* | `zozomarket-media-<account-id>-<region>` | Stores uploaded images under `/media/*` with public read policy (`s3:GetObject`) and `GET`/`HEAD` CORS |

---

## How CloudWatch Telemetry Powers Your Analytics

Every outbound email sent by ZozoMarket attaches the `zozomarket-tracking` Configuration Set alongside a `campaign` SES Message Tag (for example your campaign's slug/ID, or `automation-<id>` for automated steps).

When you open **Reports & Settings → Email Analytics → AWS SES CloudWatch**:
- ZozoMarket queries Amazon CloudWatch via `cloudwatch:GetMetricData` (and `cloudwatch:ListMetrics` discovery) to render **hourly (`24h`)** and **daily (`7d`, `30d`, `90d`)** SES trend charts, event funnels, and per-campaign delivery/open/click/bounce rates.
- If any legacy or external emails were dispatched through `zozomarket-tracking` without an explicit `campaign` tag, ZozoMarket automatically falls back to the `ses:configuration-set = zozomarket-tracking` CloudWatch dimension so zero sends go unaccounted for.

---

## S3 Media Storage vs. Inline MIME Fallback

- **When S3 Media Storage is ON** and bucket provisioning succeeds:
  - Images uploaded in **Media Library** or **Email Builder** are uploaded to `s3://zozomarket-media-<account-id>-<region>/media/<key>` and embedded via HTTPS URL.
  - Emails stay lightweight and load faster across mobile and desktop clients.
- **When S3 Media Storage is OFF** (or your IAM user lacks bucket permissions):
  - ZozoMarket automatically stores images in local media storage and attaches them as **Inline MIME (`CID`)** images when dispatching emails.
  - The **Auto-Configured AWS Pipeline** card in **AWS Settings** shows your active mode (`zozomarket-media-...` vs. `Inline MIME (CID)`).

---

## AWS Encryption Setting

By default, ZozoMarket encrypts your `AWS Secret Access Key` before saving it in the database.

> [!WARNING]
> Only check **Disable Encryption for Secret Key (Not Recommended)** for isolated local debugging if your server `SECRET_KEY` changes frequently. Keep encryption enabled in all staging and production environments.

# AWS IAM Policies & Troubleshooting

You can connect ZozoMarket to AWS using either a **Least-Privilege Runtime Sender Policy** (recommended for day-to-day sending once resources exist) or a **Full Auto-Provisioning Admin Policy** (recommended for first-time setup so ZozoMarket creates the SES, SNS, SQS, CloudWatch, and S3 resources automatically).

---

## 1. Least-Privilege Runtime Sender Policy

Use this policy for your production IAM user (for example `zozomarket-ses-sender`) after the configuration set, SNS/SQS pipeline, and optional S3 bucket have been created.

> [!NOTE]
> Replace the placeholders before saving in AWS IAM:
> - `<REGION>`: your AWS region (e.g. `ap-southeast-2` or `us-east-1`)
> - `<ACCOUNT_ID>`: your 12-digit AWS Account ID
> - `<PREFIX>`: your workspace prefix shown in **Workspace Settings → AWS Settings → Auto-Configured AWS Pipeline** (for example `zozomarket-acme-studio` for a workspace named **Acme Studio**, or `zozomarket` for legacy workspaces). If one IAM user is shared across multiple ZozoMarket workspaces, you can use `zozomarket-*` instead of `<PREFIX>`.
>
> `cloudwatch:GetMetricData` is included alongside `GetMetricStatistics` and `ListMetrics` to power ZozoMarket's batched hourly/daily **AWS SES CloudWatch** charts.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DiscoverAccountIdentity",
      "Effect": "Allow",
      "Action": "sts:GetCallerIdentity",
      "Resource": "*"
    },
    {
      "Sid": "SendEmailViaSES",
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail",
        "ses:SendRawEmail"
      ],
      "Resource": "*"
    },
    {
      "Sid": "ReadCloudWatchEmailMetrics",
      "Effect": "Allow",
      "Action": [
        "cloudwatch:GetMetricData",
        "cloudwatch:GetMetricStatistics",
        "cloudwatch:ListMetrics"
      ],
      "Resource": "*"
    },
    {
      "Sid": "PollSQSEventQueue",
      "Effect": "Allow",
      "Action": [
        "sqs:GetQueueUrl",
        "sqs:GetQueueAttributes",
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage"
      ],
      "Resource": "arn:aws:sqs:<REGION>:<ACCOUNT_ID>:<PREFIX>-ses-events-queue"
    },
    {
      "Sid": "ManageMediaBucketObjects",
      "Effect": "Allow",
      "Action": [
        "s3:HeadBucket",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::<PREFIX>-media-<ACCOUNT_ID>-<REGION>",
        "arn:aws:s3:::<PREFIX>-media-<ACCOUNT_ID>-<REGION>/media/*"
      ]
    }
  ]
}
```

### What happens if a least-privilege key is saved in Settings?
ZozoMarket detects `AccessDenied` on `sqs:CreateQueue` or `ses:CreateConfigurationSet` and falls back to **resolving** your workspace's deterministic queue URL (`https://sqs.<region>.amazonaws.com/<account-id>/<prefix>-ses-events-queue`) and `<prefix>-tracking` configuration set via `sts:GetCallerIdentity` and `sqs:GetQueueUrl`.

---

## 2. Full Auto-Provisioning Admin Policy

Attach this policy during initial setup (or whenever changing AWS regions or onboarding a new workspace) so ZozoMarket can create and configure `<PREFIX>-tracking`, `<PREFIX>-ses-events`, `<PREFIX>-ses-events-queue`, and `<PREFIX>-media-<ACCOUNT_ID>-<REGION>` automatically when you click **Save Connection Settings**.

> [!TIP]
> If you manage multiple ZozoMarket workspaces under the same AWS account, you can replace `<PREFIX>` with `zozomarket-*` in the SQS, SNS, and S3 ARNs below so one IAM user can provision resources for every workspace.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DiscoverAccountIdentity",
      "Effect": "Allow",
      "Action": "sts:GetCallerIdentity",
      "Resource": "*"
    },
    {
      "Sid": "SESFullTrackingAndSend",
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail",
        "ses:SendRawEmail",
        "ses:GetConfigurationSet",
        "ses:CreateConfigurationSet",
        "ses:CreateConfigurationSetEventDestination",
        "ses:UpdateConfigurationSetEventDestination"
      ],
      "Resource": "*"
    },
    {
      "Sid": "CloudWatchMetricsRead",
      "Effect": "Allow",
      "Action": [
        "cloudwatch:GetMetricData",
        "cloudwatch:GetMetricStatistics",
        "cloudwatch:ListMetrics"
      ],
      "Resource": "*"
    },
    {
      "Sid": "SQSQueueProvisionAndPoll",
      "Effect": "Allow",
      "Action": [
        "sqs:CreateQueue",
        "sqs:GetQueueUrl",
        "sqs:GetQueueAttributes",
        "sqs:SetQueueAttributes",
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage"
      ],
      "Resource": "arn:aws:sqs:<REGION>:<ACCOUNT_ID>:<PREFIX>-ses-events-queue"
    },
    {
      "Sid": "SNSTopicAndSubscription",
      "Effect": "Allow",
      "Action": [
        "sns:CreateTopic",
        "sns:Subscribe"
      ],
      "Resource": "arn:aws:sns:<REGION>:<ACCOUNT_ID>:<PREFIX>-ses-events"
    },
    {
      "Sid": "S3MediaBucketProvisioning",
      "Effect": "Allow",
      "Action": [
        "s3:HeadBucket",
        "s3:CreateBucket",
        "s3:PutBucketPublicAccessBlock",
        "s3:PutBucketPolicy",
        "s3:PutBucketCORS",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": [
        "arn:aws:s3:::<PREFIX>-media-<ACCOUNT_ID>-<REGION>",
        "arn:aws:s3:::<PREFIX>-media-<ACCOUNT_ID>-<REGION>/media/*"
      ]
    }
  ]
}
```

> [!TIP]
> After auto-provisioning completes cleanly with zero warnings in **Workspace Settings → AWS Settings**, you may switch the IAM user to the **Least-Privilege Runtime Sender Policy** above.

---

## 3. Common IAM & AWS Troubleshooting

### `Missing AWS Resources / Permissions` warning banner after saving
- **Cause:** The IAM user lacked one or more `Create*` / `PutBucket*` permissions during **Save Connection Settings**.
- **Fix:** Check the exact AWS error listed in the amber warning box in **AWS Settings**, attach the missing action from the **Full Auto-Provisioning Admin Policy**, and click **Save Connection Settings** again.

### `AccessDenied` on `cloudwatch:GetMetricData` in Email Analytics
- **Cause:** Older custom IAM policies only granted `cloudwatch:GetMetricStatistics` and `cloudwatch:ListMetrics`.
- **Fix:** Add `"cloudwatch:GetMetricData"` to the `ReadCloudWatchEmailMetrics` statement in your IAM policy so ZozoMarket can fetch hourly (`24h`) and daily (`7d`/`30d`/`90d`) SES time-series charts.

### `AccessDenied` on `ses:SendEmail` or `MessageRejected: Email address is not verified`
- **Cause:** Either `From Email` is not verified in the selected AWS **Region**, or your AWS SES account is still in **Sandbox** mode trying to email an unverified recipient.
- **Fix:** Verify your sender domain/email in the exact same region selected in **Workspace Settings → AWS Settings**, and request SES production access.

### S3 bucket policy fails with `AccessDenied` on `PutBucketPolicy`
- **Cause:** AWS accounts with **Block all public access** enforced at the **Account level** prevent bucket-level `PublicAccessBlock` overrides.
- **Fix:** Either enable bucket-level public policy overrides in AWS S3 Account Settings, or toggle **Store Media & Email Images in Amazon S3** off to use ZozoMarket's automatic **Inline MIME (`CID`)** fallback.

### `AccessDenied` on SQS, SNS, or S3 for a new workspace (IAM ARN prefix mismatch)
- **Cause:** Your IAM policy only allows legacy `zozomarket-ses-events-queue` / `zozomarket-ses-events` / `zozomarket-media-*` ARNs, while your new workspace uses its workspace-scoped prefix (`zozomarket-<workspace-slug>-*`).
- **Fix:** Check the exact resource names shown in **Workspace Settings → AWS Settings → Auto-Configured AWS Pipeline**, update `<PREFIX>` in your IAM policy (or use `zozomarket-*` for multi-workspace accounts), and click **Save Connection Settings** again.

### Events not arriving in `<prefix>-ses-events-queue`
- **Cause:** Missing SQS queue resource policy allowing `sns.amazonaws.com` to call `sqs:SendMessage` for `<prefix>-ses-events`, or SES Configuration Set `<prefix>-tracking` is in a different region than the SNS topic/SQS queue.
- **Fix:** Re-save **AWS Settings** using the Admin Policy so ZozoMarket reapplies the exact `AllowSESEventsFromSNS` queue policy and SNS subscription in the active region.

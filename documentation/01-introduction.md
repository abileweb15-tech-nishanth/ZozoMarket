# Welcome to ZozoMarket

ZozoMarket is your all-in-one **email marketing workspace**. You can collect subscribers, organise them with tags and lists, design emails visually, send campaigns, run automated journeys, and see how every email performs, all in one place.

This guide explains what ZozoMarket does and how its parts fit together. Every page in this documentation is written for the people who use ZozoMarket every day: marketers, store owners, and workspace administrators.

![ZozoMarket Dashboard](../zozomarket-frontend/public/documentation/dashboard.png)

---

## What you can do with ZozoMarket

| Area | What it helps you do | Where to find it |
| --- | --- | --- |
| **Dashboard** | See deliveries, open rate, click rate, and upcoming sends at a glance | `Overview → Dashboard` |
| **Contacts & Audience** | Add, import, export, and manage subscribers | `Audience & Tools → Contacts & Audience` |
| **Lists & Segments** | Group subscribers automatically by tags, status, and source | `Audience & Tools → Lists & Segments` |
| **Tags** | Label contacts (for example *VIP*, *Newsletter*, *Webinar 2026*) | `Audience & Tools → Tags` |
| **Forms & Landing Pages** | Collect new subscribers from your website | `Audience & Tools → Forms & Landing Pages` |
| **Email Builder** | Design responsive emails with drag-and-drop blocks | `Email Campaigns → Create Campaign` |
| **Email Templates** | Save and reuse email designs | `Email Marketing → Email Templates` |
| **Email Campaigns** | Send or schedule one-off broadcasts | `Email Marketing → Email Campaigns` |
| **Email Automation** | Send emails automatically when something happens | `Email Marketing → Email Automation` |
| **Campaign Calendar** | See everything that is scheduled | `Overview → Campaign Calendar` |
| **Media Library** | Upload and reuse images | `Audience & Tools → Media Library` |
| **Email Analytics** | Measure delivery, opens, clicks, and bounces | `Reports & Settings → Email Analytics` |
| **Workspace Settings** | Set your brand, sender details, and Amazon SES connection | `Reports & Settings → Workspace Settings` |

---

## How a typical day works

Most teams follow the same four steps. Each step feeds the next one.

```mermaid
flowchart LR
    A["1. Build your audience<br/>Contacts · Tags · Lists · Forms"] --> B["2. Design your email<br/>Email Builder · Templates"]
    B --> C["3. Send<br/>Campaigns · Automations"]
    C --> D["4. Measure<br/>Dashboard · Analytics"]
    D -->|"Learn and improve"| A
```

1. **Build your audience.** Import a CSV, add people by hand, or let your website form collect them. Tag people so you can find them later.
2. **Design your email.** Open the Email Builder, start from a layout or template, and add your logo, text, images, buttons, and products.
3. **Send.** Send a one-off campaign to a list, or create an automation that sends emails on its own (for example, a welcome series).
4. **Measure.** Check the Dashboard and Email Analytics to see who opened and clicked, then improve your next email.

---

## How ZozoMarket delivers your email

You don't need to manage any servers. Behind the scenes, ZozoMarket sends mail through **Amazon Simple Email Service (SES)** in your own AWS account and reads delivery, open, and click events back automatically.

```mermaid
flowchart TB
    U["You, in the browser"] --> FE["ZozoMarket web app"]
    FE --> API["ZozoMarket service"]
    API --> DB[("Your workspace data<br/>contacts · emails · results")]
    API -->|"Sends email"| SES["Amazon SES<br/>(your AWS account)"]
    SES --> INBOX["Subscriber inboxes"]
    SES -->|"Delivery · Open · Click · Bounce events"| SNS["Amazon SNS topic"]
    SNS --> SQS["Amazon SQS queue"]
    SQS -->|"Results flow back"| API
    SES -->|"Daily metrics"| CW["Amazon CloudWatch"]
    CW --> API
    API -->|"Optional image hosting"| S3["Amazon S3 media bucket"]
```

> [!TIP]
> When you save your AWS keys in **Workspace Settings → AWS Settings**, ZozoMarket creates the SES, SNS, SQS, CloudWatch, and (optionally) S3 resources for you. See [AWS Setup & Configuration](03-aws-setup-and-configuration).

---

## Where to go next

- **New to ZozoMarket?** Start with the [Quick Start](02-quick-start) guide. You'll send your first campaign in about 15 minutes.
- **Connecting Amazon SES?** Follow [AWS Setup & Configuration](03-aws-setup-and-configuration), then copy a ready-made policy from [AWS IAM Policies](04-aws-iam-policies).
- **Looking for a specific feature?** The [User Guide](05-user-guide-features) walks through every screen.
- **Installing or extending ZozoMarket?** Read the [Developer Guide](06-developer-guide).

> [!NOTE]
> You can open this documentation at any time from the **Docs** button in the top bar, the **?** help icon, or **Reports & Settings → Documentation** in the sidebar.

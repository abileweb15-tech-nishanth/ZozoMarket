# Dashboard & Campaign Calendar: Complete User Guide

The **Email Marketing Dashboard** (`Overview → Dashboard`) and **Campaign Calendar** (`Overview → Campaign Calendar`) give you a single daily command centre for everything happening in your workspace — from live engagement and bounce health to your upcoming and completed send schedule.

![Email Marketing Dashboard](../zozomarket-frontend/public/documentation/dashboard.png)

---

## 1. How Your Workspace Metrics Stay Up to Date

Every time you send a campaign or an automated email, ZozoMarket records delivery, opens, clicks, bounces, and complaints strictly for your workspace and active AWS region:

```mermaid
flowchart LR
    SEND["Email Campaigns &<br/>Email Automations"] -->|"Dispatched via AWS SES"| TRACK["Real-Time Event Tracking<br/>(Deliveries · Opens · Clicks · Bounces · Complaints)"]
    TRACK -->|"Updates live KPIs"| DASH["Email Marketing Dashboard<br/>(KPI Cards · Trend Chart · Comparison Bar Chart)"]
    SEND -->|"Scheduled & Completed"| CAL["Campaign Calendar<br/>(Month Grid & List Views)"]
```

> [!TIP]
> Dashboard metrics reflect **platform-sent** campaigns and automations from your workspace, so your numbers always match the exact emails you created and sent in ZozoMarket.

---

## 2. Understanding the Email Marketing Dashboard (`/dashboard`)

### Top Controls: Mail Source & Date Range
- **Mail Source Filter:** Switch between **`All mail`**, **`Campaigns only`**, and **`Automations only`** to see combined performance or isolate one-off broadcasts from automated drip sequences.
- **Date Range Selector:** Recalculate every KPI card and chart across **`Last 7 days`**, **`Last 30 days`**, **`Last 90 days`**, or **`This year`**.
- **Quick Create (`+ Create Campaign`):** Jump straight into the Visual Email Builder from the top-right bar.

### KPI Cards at a Glance

| KPI Card | What It Measures | Why It Matters |
| --- | --- | --- |
| **Emails delivered** | Total emails accepted by recipient inboxes (broken down by campaigns vs. automations) | Confirms your outbound volume is reaching subscribers |
| **Avg. open rate** | Percentage of delivered emails confirmed opened by real readers | Shows how compelling your subject lines and sender name are |
| **Avg. click rate** | Percentage of delivered emails where a subscriber clicked a link | Measures whether your message and call-to-action drove interest |
| **Bounced** | Emails rejected by recipient mail servers, plus bounce rate % | Helps you spot invalid addresses early and protect sender reputation |
| **Complaints** | Spam / abuse reports received from recipients, plus complaint rate % | Keeping complaints near `0%` protects your domain's inbox placement |
| **Total subscribers** | Active subscribed contacts currently in your workspace | Tracks audience growth over time |
| **Scheduled campaigns** | Upcoming campaigns queued to send automatically | Lets you verify scheduled launches at a glance |

### Synchronized Charts
1. **Email Trend Chart:**
   - Group activity by **`Daily`**, **`Weekly`**, or **`Monthly`** intervals.
   - Filter by **`All campaigns`** or focus on a specific metric (`All Metrics`, `Delivered`, `Opened`, `Clicked`, `Bounced`).
2. **Campaign Comparison Bar Chart:**
   - Compares **both Email Campaigns and Email Automations** side by side so you can spot your highest-performing newsletters, promos, and automated flows in one view.
   - Switch between **`Open & Click %`** (normalised rates) and **`Email Counts`** (raw volume).

### Recent Campaigns & Upcoming Schedule
Scroll below the charts to inspect your most recent campaigns and upcoming scheduled sends. Click any sent campaign to jump straight to its **Individual Campaign Report**, or click a draft/scheduled campaign to open it in the builder.

---

## 3. Campaign Calendar (`/calendar`)

The **Campaign Calendar** (`Overview → Campaign Calendar`) lays out your entire outbound timeline so launches never accidentally collide on the same day.

![Campaign Calendar](../zozomarket-frontend/public/documentation/campaign-calendar.png)

### What Appears on the Calendar
- **Scheduled & Completed Sends:** See **both upcoming scheduled sends and already completed sends** for **Email Campaigns** and **Email Automations** on the exact date they ran or will run.
- **Month Grid vs. List View:**
  - **Month Grid:** Ideal for spotting spacing gaps, holiday weeks, and busy launch days across the full month.
  - **List View:** Clean chronological agenda showing status badges, send time, audience, and quick actions.
- **Click Any Entry:** Open a scheduled campaign to adjust its date/time or content, or open a completed campaign/automation to review its delivery and engagement report.

---

## 4. Practical Weekly Routine (User Playbook)

1. **Monday Morning Check (`/dashboard`):** Set the date range to **`Last 7 days`** and verify **Bounced** and **Complaints** stayed low (`< 2%` bounce rate, `< 0.1%` complaints).
2. **Compare Broadcasts vs. Automations:** Toggle **Mail source** between **`Campaigns only`** and **`Automations only`** to see which channel drove higher click-through rates this week.
3. **Plan the Week Ahead (`/calendar`):** Open **Campaign Calendar** in **Month Grid** view to confirm your scheduled newsletters and promotional sends are evenly spaced with no overlapping blasts.
4. **Deep-Dive Outliers:** Click any standout campaign in the **Campaign Comparison** chart or **Recent Campaigns** table to open its full report in **[Email Analytics](12-analytics-media-and-settings)**.

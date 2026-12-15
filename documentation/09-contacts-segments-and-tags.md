# Contacts, Lists & Segments, and Tags: Complete User Guide

Great email marketing starts with a clean, well-organised audience. Under **Audience & Tools**, ZozoMarket gives you three connected pages — **Contacts & Audience**, **Lists & Segments**, and **Tags** — so you can store subscriber details, group people dynamically, and send relevant messages to the exact right audience.

![Contacts & Audience](../zozomarket-frontend/public/documentation/contacts.png)

---

## 1. How Contacts, Tags & Dynamic Segments Work Together

```mermaid
flowchart LR
    IN["Manual Entry · CSV Import<br/>Forms & Landing Pages"] -->|"Creates / updates"| CT["Contacts & Audience<br/>(Name · Email · Status · Source · Custom Attributes)"]
    CT -->|"Labelled with"| TG["Workspace Tags<br/>(Colour-Coded Labels)"]
    TG -->|"Evaluated live by"| SEG["Dynamic Lists & Segments<br/>(Tags + Status + Source Rules)"]
    SEG -->|"Targeted by"| OUT["Email Campaigns &<br/>Email Automations"]
```

> [!TIP]
> **Tags** are labels you attach to individual contacts (for example `VIP`, `Webinar`, `Newsletter`). **Segments** are live saved filters (for example *"Subscribed contacts from CSV Import who have the VIP tag"*). Whenever a contact gains a tag or changes status, every matching segment updates automatically.

---

## 2. Contacts & Audience (`/contacts`)

### Adding & Importing Contacts
- **Add a Single Contact (`+ Add Contact`):** Enter the subscriber's name and email, choose tags using **live tag suggestions** (pick existing workspace tags or type a new tag name to create it on the spot), and confirm explicit marketing consent.
- **Import CSV (`Import CSV`):**
  - Upload a `.csv` file with columns such as `email`, `name`, `tags` (comma or semicolon separated), `status`, and `source`.
  - Existing contacts are matched and updated by email without creating duplicates.
  - Contacts who previously unsubscribed are **never** accidentally resubscribed by a CSV re-import.
  - Newly imported subscribed contacts and tags automatically qualify for matching segments and active automations.
- **Export CSV (`Export CSV`):** Download your current filtered audience view as a spreadsheet at any time.

### Filtering & Bulk Actions
- **Top Segment Pills:** Click **All Contacts** or any saved **Dynamic Segment** pill at the top of the page to filter the table instantly with live contact counts.
- **Filter Bar:** Narrow results by **Search** (name or email), **Subscription status** (`Subscribed`, `Pending`, `Unsubscribed`), or **Tag**.
- **Bulk Actions:** Select multiple rows using the checkboxes to **Add tag** or **Delete** contacts in one step.

### Viewing Custom Attributes & Goal Milestones
Click **Edit** on any contact to update their name, email, tags, or consent status. When a contact has **custom attributes** (collected from a form or set by an automation's **Update field** node) or **goal milestones** (`last_goal` set by an automation's **Goal** node), they appear right inside the **Custom attributes & milestones** section of the Edit Contact dialog.

---

## 3. Lists & Segments (`/contacts/lists`)

![Lists & Segments](../zozomarket-frontend/public/documentation/lists-segments.png)

Dynamic segments eliminate manual list copying. Click **+ Create Segment** and combine any of the following rules:

| Filter Rule | Options Available | Example Use Case |
| --- | --- | --- |
| **Tags** | Select one or more tags with **Tag suggestions** | `VIP`, `Product Launch`, `Newsletter` |
| **Tag Match Mode** | **Match ANY** (OR) vs. **Match ALL** (AND) | *"Has both `Customer` AND `Newsletter`"* |
| **Subscription Status** | `Any status`, `Subscribed`, `Pending`, `Unsubscribed` | Target only `Subscribed` contacts for broadcasts |
| **Acquisition Source** | `Any source`, `Form`, `CSV Import`, `Manual`, `API` | Follow up specifically with contacts added via `CSV Import` |

- **Live Match Count & Preview:** As you adjust rules, ZozoMarket calculates the exact matching contact count in real time. Click **Preview contacts** to inspect who matches before saving.
- **Use Everywhere:** Once saved, your segment appears as a filter pill in **Contacts**, as an audience option when **scheduling an Email Campaign**, and as a trigger/condition inside **Email Automation**.

---

## 4. Tags (`/contacts/tags`)

![Workspace Tags](../zozomarket-frontend/public/documentation/tags.png)

Use **Audience & Tools → Tags** to keep your workspace taxonomy tidy:
- **Colour-Coded Labels & Descriptions:** Give each tag a distinct colour and short note explaining when it should be applied (for example *"Applied automatically by the Homepage Footer form"*).
- **Safe Cascading Rename:** Renaming a tag automatically updates every contact, segment rule, form auto-tag, and automation step that references it.
- **Usage Counts:** See exactly how many contacts carry each tag before cleaning up unused tags.

---

## 5. Audience Playbooks (User Point of View)

### Playbook 1: Segmenting Imported Leads for a Welcome Broadcast
1. Open **Contacts & Audience → Import CSV** and upload your event attendee list with the tag `Conference 2026`.
2. Open **Lists & Segments → + Create Segment**, select **Source = `CSV Import`**, **Status = `Subscribed`**, and **Tag = `Conference 2026`**.
3. Verify the live match count, save the segment, and select it directly when scheduling your follow-up **Email Campaign**.

### Playbook 2: VIP Customer Grouping
1. Create a colour-coded tag `VIP` under **Audience & Tools → Tags**.
2. Apply `VIP` to your top customers via bulk tagging or automatically via an **Email Automation** step.
3. Build a dynamic segment matching `VIP` + `Subscribed` so every future VIP promotion reaches the exact right people automatically.

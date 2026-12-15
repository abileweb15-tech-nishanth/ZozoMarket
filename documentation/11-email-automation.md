# Email Automation: Complete User Guide

**Email Automation** (`Email Marketing → Email Automation`) lets you turn subscriber actions — signing up on a form, receiving a tag, joining a segment, or clicking a link — into timely, multi-step email journeys that run automatically in the background.

![Email Automation Visual Builder](../zozomarket-frontend/public/documentation/automation-builder.png)

---

## 1. How an Automation Journey Works

```mermaid
flowchart TD
    TR["1. Trigger Node<br/>(Only Matching Subscribed Contacts Enter)"] --> E1["2. Send Email<br/>(Template or Custom HTML)"]
    E1 --> W["3. Wait Step<br/>(Duration OR Exact Date & Time)"]
    W --> C{"4. If / Else Condition<br/>(Opened? Clicked? Tag? Segment? Field?)"}
    C -->|"Yes"| UF["5a. Update Field / Add Tag / Goal<br/>(Updates Contact & Records Milestone)"]
    C -->|"No"| E2["5b. Follow-Up Email<br/>(Reminder or Alternate Offer)"]
    UF --> END1["6. End / Activity & Per-Node Report"]
    E2 --> END1
```

> [!TIP]
> **Trigger-Scoped Enrollment:** When you activate an automation (or click **Enroll subscribers** / **Re-run flow**), ZozoMarket enrolls **only the subscribed contacts who match your chosen trigger** — for example, if you choose **Tag is added: `VIP`** and only 2 contacts have the `VIP` tag, only those 2 contacts receive the emails.

---

## 2. Step-by-Step Guide to Every Automation Node

Click any node on the canvas (or click **`+`** to add a new step) to open its settings drawer on the right. Below is every node, its visual layout, and the exact fields to fill in.

---

### 1. Trigger Node — Choose Who Starts the Automation

![Trigger Node & Settings](../zozomarket-frontend/public/documentation/automation-node-trigger.svg)

Every automation starts with one **Trigger** node at the top of the flow.

#### What to Fill In

| Field | Required? | What to Choose / Fill In |
| --- | --- | --- |
| **Start when** | Yes | Pick one of the 6 triggers below |
| **Tag** *(for Tag is added / Tag is removed)* | Optional | Choose a specific tag (e.g., `VIP`) or leave blank for *Any tag* |
| **List / Segment** *(for Added to list / segment)* | Optional | Choose a saved segment (e.g., `Pro Customers`) or leave blank for *Any list* |
| **URL contains** *(for Email link clicked)* | Optional | Enter part of a URL (e.g., `/pricing`) or leave blank for any link click |
| **Form** *(for Form is submitted)* | Optional | Pick one of your [Forms & Landing Pages](06-forms-and-landing-pages) or leave blank for *Any form* |

#### Available Trigger Options
- **Contact subscribes:** Enrolls subscribed contacts when they join your workspace.
- **Tag is added:** Enrolls only subscribed contacts who have or receive that tag.
- **Tag is removed:** Fires live whenever that tag is removed from a subscribed contact.
- **Added to list / segment:** Enrolls only subscribed contacts matching that dynamic segment's rules.
- **Email link clicked:** Enrolls subscribed contacts who click a matching tracked link in an email.
- **Form is submitted:** Enrolls subscribed contacts who submit the selected form.

> [!NOTE]
> Each matching contact enters an automation once, preventing accidental duplicate sequences.

---

### 2. Send Email Node — Deliver a Personalised Email

![Send Email Node & Settings](../zozomarket-frontend/public/documentation/automation-node-email.svg)

Sends one email to each contact who reaches this step. You can place multiple **Send email** nodes in the same automation and track each one individually in **Activity & Report**.

#### What to Fill In

| Field | Required? | What to Enter / Example |
| --- | --- | --- |
| **Step name** | Yes | Clear label shown on the canvas and reports (e.g., `VIP Welcome Email`) |
| **Subject** | Yes | Email subject line — use **+ Insert tag** for `{{first_name}}`, `{{name}}`, or custom attributes (e.g., `Welcome {{first_name}}!`) |
| **Template / Write HTML** | Yes | Switch between **Template** (pick a saved template or starter layout) or **Write HTML** (paste custom HTML) |
| **Your templates / Starter layouts** | Yes *(in Template mode)* | Click any saved template or starter layout to attach it to this step |

> [!TIP]
> Picking a **Starter layout** loads it directly into that email step without cluttering your saved **Email Templates** library. You can also click **Send test** to preview this exact step in your inbox before activating.

---

### 3. Wait (Delay) Node — Pause Before the Next Step

![Wait Node & Settings](../zozomarket-frontend/public/documentation/automation-node-wait.svg)

Holds each contact in place before moving them to the next step.

#### What to Fill In

| Field | Required? | What to Enter / Example |
| --- | --- | --- |
| **Step name** | Yes | Short description (e.g., `Wait 2 days` or `Wait until launch morning`) |
| **Wait type** | Yes | Choose **For a duration** OR **Until a date & time** |
| **Wait for** & **Unit** *(Duration mode)* | Yes | Enter a number greater than `0` and pick **Minutes**, **Hours**, or **Days** (e.g., `2` `Days`) |
| **Wait until** *(Exact Date & Time mode)* | Yes | Pick an exact calendar date and time in your local timezone (e.g., `Dec 20, 2026 · 09:00 AM`) |

> [!NOTE]
> In **Until a date & time** mode, any contact who reaches the step after the chosen date and time has already passed continues immediately without getting stuck.

---

### 4. If / Else (Condition) Node — Split Into Yes & No Branches

![If / Else Condition Node & Settings](../zozomarket-frontend/public/documentation/automation-node-condition.svg)

Checks a rule for each contact individually and sends them down either the **Yes** (green) or **No** (red) path.

#### What to Fill In

| Field | Required? | What to Enter / Example |
| --- | --- | --- |
| **Step name** | Yes | Question label for the canvas (e.g., `Clicked Welcome Link?`) |
| **Check whether the contact** | Yes | Pick one condition type from the list below |
| **Tag** *(for Has tag / Does not have tag)* | Yes | Choose or type the tag name to check (e.g., `VIP`) |
| **List / Segment** *(for Is in / Is not in list)* | Yes | Select the saved dynamic segment to check |
| **Contact field** & **Expected value** *(for Field equals / contains)* | Yes | Choose `Name`, `Email`, `Source`, `Status`, or `Custom attribute…` (e.g., `stage` = `Qualified`) |

#### All 10 Condition Checks
- **Email Engagement:** *Opened the previous email*, *Did not open the previous email*, *Clicked the previous email*, *Did not click the previous email*.
- **Tags:** *Has tag*, *Does not have tag*.
- **Segments:** *Is in list / segment*, *Is not in list / segment*.
- **Contact Fields:** *Contact field equals*, *Contact field contains* (case-insensitive).

---

### 5. Add Tag & Remove Tag Nodes — Organise Contacts Automatically

![Add Tag and Remove Tag Node & Settings](../zozomarket-frontend/public/documentation/automation-node-tag.svg)

Automatically attaches or removes a tag on the contact as soon as they reach this step.

#### What to Fill In

| Field | Required? | What to Enter / Example |
| --- | --- | --- |
| **Step name** | Yes | Action label (e.g., `Mark as Engaged` or `Remove Trial Tag`) |
| **Tag** | Yes | Pick an existing workspace tag from **live tag suggestions** or type a new tag name |

**Example:** On the **Yes** branch after *Clicked the previous email*, add **Add tag → `Engaged`**. Any dynamic segment listening for `Engaged` updates immediately.

---

### 6. Update Field Node — Update a Contact Property Automatically

![Update Field Node & Settings](../zozomarket-frontend/public/documentation/automation-node-update-field.svg)

Updates a standard or custom field on the contact's profile the moment they reach this step.

#### What to Fill In

| Field | Required? | What to Enter / Example |
| --- | --- | --- |
| **Step name** | Yes | Clear label (e.g., `Qualify Lead`) |
| **Contact field** | Yes | Pick **Name**, **Source**, **Subscription Status**, or **Custom attribute…** |
| **Custom attribute key** *(when Custom attribute… is selected)* | Yes | Short attribute name without spaces (e.g., `stage`, `plan`, `city`) |
| **New value** | Yes | The value to save on the contact (e.g., `Qualified`, `Pro`, or `Subscribed` / `Unsubscribed` for Status) |

#### Where the Updated Field Reflects Immediately
1. **Contacts & Audience:** Open **Edit Contact** on that subscriber to see updated standard fields and **Custom attributes & milestones**.
2. **Later Conditions:** A subsequent **If / else** (`Contact field equals / contains`) node checks the newly updated value right away.
3. **Later Emails:** Use `{{stage}}`, `{{plan}}`, or any custom attribute key as a merge tag in follow-up **Send email** nodes.

---

### 7. Goal Node — Record a Conversion Milestone

![Goal Node & Settings](../zozomarket-frontend/public/documentation/automation-node-goal.svg)

Marks an important achievement (for example *Qualified Lead*, *Clicked Offer*, or *Completed Onboarding*) and tracks total milestone conversions in your report.

#### What to Fill In

| Field | Required? | What to Enter / Example |
| --- | --- | --- |
| **Step name** | Yes | Milestone name recorded on the contact and in reports (e.g., `Qualified Milestone`) |
| **Tag contact on goal** | Optional | Pick a tag (e.g., `Converted`) to apply automatically when the goal is reached |
| **After goal is reached** | Yes | Choose **Continue to next step** (default) OR **Complete & exit automation** to stop further follow-up emails once the contact converts |

#### What Happens When a Contact Reaches a Goal
- Saves `last_goal` (set to your Goal's step name) under **Custom attributes & milestones** on the contact's profile.
- Applies your optional milestone tag (if configured).
- Logs the milestone in the **Step log** and increments **Goals reached** under **Activity & Report**.

---

### 8. End Node — Exit the Automation Cleanly

![End Node & Settings](../zozomarket-frontend/public/documentation/automation-node-end.svg)

Marks the contact's journey as **Completed** on that branch.

#### What to Fill In
- No fields are required — simply place an **End** step at the bottom of any branch where the contact should finish the workflow.

---

## 3. Reviewing Pending Approvals

For workflows that require review before sending step 1 (such as new subscriber welcome flows), incoming enrollments appear in the **Notification Bell** in the top header and the slide-out **Pending Approvals** tray. You can **Approve**, **Reject**, **Approve all**, or **Reject all** before any email goes out.

---

## 4. Activity, Per-Email-Node Reports & Exports (`/email/automations/[id]/activity`)

Click **Activity** inside any automation (or **Activity & Report** from the Automations list) to inspect full performance:
- **Funnel Summary KPIs:** Enrolled, Active, Completed, **Goals reached**, and Exited.
- **Email Step Performance Breakdown:** View **Sent**, **Open Rate**, **Click Rate**, and **Bounced** metrics **for each individual Send email node**.
- **Filter by Email Step:** Click any Email step row (or use the top **Email step filter** dropdown) to isolate KPIs and the **Recipient Delivery Log** for that single Email node.
- **Enrollments & Step Log:** Track every contact's current step, next scheduled run, tag updates, field updates, condition outcomes (`Yes` / `No`), and goals reached.
- **Unified Export Report Menu:** Download cleanly formatted **Print / PDF**, **Excel (`.xlsx`)** (including recipient logs & step history), or **CSV** reports.

---

## 5. Real-World Automation Playbooks

### Playbook 1: VIP Tag Welcome & Qualification Sequence
1. **Trigger:** `Tag is added` → `VIP`.
2. **Send email:** *VIP Welcome Gift* (`Subject: Welcome {{first_name}}!`).
3. **Wait:** `For a duration` → `3 Days`.
4. **If / else:** `Clicked the previous email`.
   - **Yes:** **Update field** (`stage = Qualified`) → **Goal** (*VIP Qualified*, tag `Hot Lead`, `Continue to next step`) → **End**.
   - **No:** **Send email** (*Friendly Reminder*) → **End**.

### Playbook 2: Webinar Countdown Using Exact Date & Time Wait
1. **Trigger:** `Form is submitted` → *Webinar Registration*.
2. **Send email:** *Instant Registration Confirmation*.
3. **Wait:** `Until a date & time` → pick 1 hour before your webinar starts.
4. **Send email:** *Starting in 1 Hour — Join Link Inside!* → **End**.

### Playbook 3: Segment-Triggered Onboarding
1. Create a dynamic segment in **Lists & Segments** matching `Source = CSV Import` + `Tag = New Customer`.
2. **Trigger:** `Added to list / segment` → pick that segment.
3. Add 3 **Send email** steps spaced with **Wait** nodes, then track each email step's open and click rate individually under **Activity & Report → Email Step Performance**.

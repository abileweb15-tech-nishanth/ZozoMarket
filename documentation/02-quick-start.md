# Quick Start: Send Your First Campaign

This guide takes you from your first sign-in to a sent campaign. Allow about **15 minutes**. Follow the steps in order, because each one prepares the next.

**Your checklist**

1. Sign in
2. Set up your workspace and brand
3. Set your sender details
4. Connect Amazon SES (one time)
5. Add contacts and tags
6. Design your email
7. Send a test, then launch the campaign
8. Check the results

---

## Step 1: Sign in

Open ZozoMarket in your browser and enter the **email** and **password** for your account.

![Sign in page with reCAPTCHA protection](../zozomarket-frontend/public/documentation/login.png)

- **Security check.** Your workspace may require a Google reCAPTCHA check. When you see the **"I'm not a robot"** box, tick it before you click **Sign in**. The **Sign in** button stays disabled until the check is complete. Some workspaces use invisible protection instead and show a **"Protected by Google reCAPTCHA"** note. In that case nothing extra is needed.
- **Session length.** Your session ends when you close the browser. Your administrator can also sign you out automatically after a period of inactivity.
- **Can't sign in?** Check your email address and password. If the security check expired, tick the box again. If you still can't get in, contact your workspace owner.

---

## Step 2: Set up your workspace and brand

Go to **Reports & Settings → Workspace Settings**.

### Workspace Profile

Enter your **workspace name**, **website**, **time zone**, and **physical mailing address**. The mailing address appears in the footer of every marketing email, as anti-spam laws require.

![Workspace Profile settings](../zozomarket-frontend/public/documentation/settings-profile.png)

### Brand Settings

Open **Brand Settings** and upload your **logo**, then pick your **brand colour** and **font**. The live preview shows how your brand will look.

![Brand Settings with live preview](../zozomarket-frontend/public/documentation/settings-brand.png)

> [!TIP]
> Brand settings are the starting point for every new email. In the Email Builder, click **Apply Brand Defaults** at any time to bring an email back in line with your brand.

---

## Step 3: Set your sender details

Open **Email Sending Defaults** and fill in:

| Field | What it means | Example |
| --- | --- | --- |
| **From name** | The name people see in their inbox | `Zozo Store` |
| **From email** | The address your emails come from (must be verified in Amazon SES) | `hello@yourbrand.com` |
| **Reply-to** | Where replies go (optional) | `support@yourbrand.com` |

![Email Sending Defaults](../zozomarket-frontend/public/documentation/settings-sending.png)

---

## Step 4: Connect Amazon SES (one time)

ZozoMarket sends email through Amazon SES in your own AWS account. Open **AWS Settings**, enter your **AWS Access Key**, **Secret Key**, and **Region**, then click **Save Connection Settings**.

ZozoMarket then sets up delivery tracking for you automatically. The full walkthrough, including how to create the keys, is in [AWS Setup & Configuration](03-aws-setup-and-configuration).

> [!IMPORTANT]
> Choose the **same region** where your sender email or domain is verified in Amazon SES. New AWS accounts start in the **SES sandbox**, which only allows sending to verified addresses. Request production access before you send to real subscribers.

---

## Step 5: Add contacts and tags

Go to **Audience & Tools → Contacts & Audience**.

- **Add one person:** Click **Add Contact**, enter a name and email, add tags (for example `Newsletter`), and confirm they agreed to receive email.
- **Import many people:** Click **Import CSV** and upload a file with `email` and `name` columns.

![Contacts & Audience](../zozomarket-frontend/public/documentation/contacts.png)

Then organise your audience:

- **Tags** (**Audience & Tools → Tags**) label people, for example `VIP` or `Webinar 2026`.
- **Lists & Segments** (**Audience & Tools → Lists & Segments**) group people automatically. For example, a "VIP Subscribers" list might match everyone who is *Subscribed* and has the `VIP` tag.

> [!NOTE]
> Only add people who have agreed to receive your email. Unsubscribed contacts are never emailed.

---

## Step 6: Design your email

Click **Create Campaign** on the Dashboard, or open **Email Campaigns** and start a new campaign. The **Email Builder** opens.

![Email Builder](../zozomarket-frontend/public/documentation/email-builder.png)

1. **Start fast.** Use the **Layouts** tab for a ready-made structure, or **Import Template** to reuse a saved design.
2. **Add blocks.** From the **Blocks** tab, add headings, text, images, buttons, columns, products, promo banners, social icons, and a footer.
3. **Edit.** Click any block to change it in the panel on the right. Use the text toolbar for **bold**, *italic*, links, and lists.
4. **Style.** The **Global Style** tab sets background colours, content width, and fonts for the whole email.
5. **Personalise.** Type merge tags such as `{{first_name}}` to greet each person by name.

---

## Step 7: Send a test, then launch

1. Enter a **subject line** and **preheader** (the preview text shown after the subject in most inboxes).
2. Choose your **audience** (all subscribers, or specific tags or lists).
3. Click **Send test** and check the email in your own inbox on desktop and mobile.
4. Click **Send now**, or pick a date and time to **Schedule** the campaign.

Scheduled campaigns appear on the **Campaign Calendar** and under **Upcoming scheduled emails** on the Dashboard.

---

## Step 8: Check the results

Within minutes of sending, results start appearing:

- **Dashboard:** emails delivered, open rate, click rate, and delivery rate.
- **Email Analytics:** charts and per-campaign breakdowns for a date range you choose.

![Email Analytics](../zozomarket-frontend/public/documentation/analytics.png)

**Congratulations, you've sent your first campaign!** Next, try an automated welcome series in [Email Automation](05-user-guide-features#email-automation).

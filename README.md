# Email Sender Switch for Dynamics 365

A **Send from** toggle for the Email form in Dynamics 365 Customer Engagement. One click switches the **From** field between the agent's own mailbox and the shared support mailbox, and new emails on a case start out from the shared mailbox.

![Turning Send from off switches From to the agent; turning it on switches back to the Help Desk queue](docs/images/00-toggle-demo.gif)

## Why

Help desk teams usually answer customers from a shared address such as `support@contoso.com`, so replies stay with the team and not with one person. In Dynamics 365 that shared address belongs to a queue. To send from it, an agent has to clear the From field, switch the lookup to queues, and search for the right one, on every email. Agents often forget, and the customer gets a reply from a personal mailbox.

This solution puts a toggle next to From:

- New emails regarding a case open with **Send from** set to **Shared mailbox**, and From is already set to the queue.
- Turn the toggle off and From changes to you. Turn it on and it changes back to the queue.
- Emails about anything else (leads, opportunities, accounts, no regarding record) open as they always have. The toggle still works on them if the agent wants it.

| Toggle on: shared mailbox | Toggle off: my mailbox |
|---|---|
| ![Toggle on](docs/images/01-shared-mailbox-default.png) | ![Toggle off](docs/images/02-my-mailbox.png) |

## Which queue it sends from

The script picks the queue in this order:

1. The case's own queue: if the case has an active queue item in a queue that has an email address, the newest one is used. With several support mailboxes (Billing, IT, Returns), each case replies from the mailbox of the queue it sits in.
2. The default queue: if the case is not in a queue with an email address, the script uses the queue named in the environment variable `cw_EmailSenderSwitch_DefaultQueue`.
3. No queue found: From stays on the agent, the toggle turns off, and a notice explains why.

Here a case in the Billing Support queue replies from Billing Support:

![A case in the Billing Support queue replies from that queue](docs/images/03-case-queue.png)

And here neither the case's queue nor the default queue gives a mailbox:

![Notice shown when no shared mailbox is found](docs/images/04-no-queue-notice.png)

## What's in the solution

| Component | Name | Purpose |
|---|---|---|
| Column (Yes/No) on Email | `cw_sendfromsharedmailbox` (display name **Send from**) | The toggle. Yes = Shared mailbox, No = My mailbox. |
| Environment variable (Text) | `cw_EmailSenderSwitch_DefaultQueue` | The fallback queue: its email address, exact name, or ID. |
| JavaScript web resource | `cw_/EmailSenderSwitch/emailSenderSwitch.js` | The form logic, with two functions: `ChadW.EmailSender.onLoad` and `ChadW.EmailSender.onToggleChange`. |

Publisher: Chad Weiner (`ChadW`, prefix `cw`). Solution unique name: `EmailSenderSwitch`.

The Email form is not included on purpose. Most organizations have already customized their Email form, and shipping a form would overwrite those changes or drag in dependencies on other apps. You add the toggle and two event handlers to your own form instead ([step 4](#4-add-the-toggle-to-your-email-form)).

![Solution contents](docs/images/10-solution-contents.png)

## Requirements

### Environment

- A Dataverse environment with Dynamics 365 Customer Service or another app that uses Email activities and queues. Built and tested on Dynamics 365 online, version 9.2, in Copilot Service workspace with the Email main form.
- A queue with an email address and a mailbox that is approved and enabled for outgoing email through server-side synchronization. Without that, the toggle still sets From to the queue, but Dynamics 365 cannot send the email. See [Connect to Exchange Online](https://learn.microsoft.com/power-platform/admin/connect-exchange-online) for mailbox setup.

### Agent security roles

| Privilege | Where to find it | Why |
|---|---|---|
| **Send Email as Another User** | Security role, **Business Management** tab, Miscellaneous Privileges | Required to send with a queue in From. Neither Basic User nor Customer Service Representative includes it by default. |
| **Read** on **Queue**, at a depth that covers the shared queues | Security role, **Queue** table | The script looks up the case's queue and the default queue. Basic User only reads queues the user owns; Customer Service Representative reads all queues. |
| **Read** on **Environment Variable Definition** | Security role, **Environment Variable Definition** table | The script reads the default queue setting. Basic User already has this at organization level. |

The script also reads queue items and environment variable values. Neither table has a privilege of its own; access follows the Queue and Environment Variable Definition privileges above. Microsoft documents the send-as rules in [Send email on behalf of another user](https://learn.microsoft.com/power-platform/admin/send-email-on-behalf).

## Install

### 1. Download the solution

From the [latest release](https://github.com/cweiner20/d365-email-sender-switch/releases/latest), download one of these:

- `EmailSenderSwitch_1_0_0_0_managed.zip` for test and production environments (recommended)
- `EmailSenderSwitch_1_0_0_0.zip` (unmanaged) if you want to change the script in a development environment

### 2. Import it

1. Go to [make.powerapps.com](https://make.powerapps.com), pick your environment, and open **Solutions**.
2. Select **Import solution**, browse to the zip, and select **Next**.
3. If the wizard asks for a value for **Email Sender Switch - Default queue**, enter the default queue (see step 3) or leave it empty and set it later.
4. Select **Import** and wait for the success message.

### 3. Set the default queue

1. In **Solutions**, open **Email Sender Switch**.
2. Select **Email Sender Switch - Default queue**.
3. In the panel that opens, enter one of these under **Current Value**:
   - the queue's email address, for example `helpdesk@contoso.com` (recommended, because it is unique)
   - the queue's exact name, for example `Help Desk`
   - the queue's ID (GUID)
4. Select **Save**.

![Setting the default queue](docs/images/11-environment-variable.png)

If every case lives in a queue with its own mailbox, you can leave this empty. The default only covers cases that are not in a mail-enabled queue.

### 4. Add the toggle to your Email form

Do this on every Email main form your agents use. In Copilot Service workspace that is usually the form named **Email**. If agents switch forms, check the form selector on a new email.

1. In **Solutions**, open the solution that holds your form customizations (or **Default Solution**), go to **Tables** > **Email** > **Forms**, and open the main form.
2. Select **Form field** in the command bar, search for **Send from**, and select it. Select the **From** field first if you want the toggle placed under it.

   ![Find the Send from column](docs/images/20-designer-find-column.png)

   ![Send from placed under From](docs/images/21-designer-column-placed.png)

3. With **Send from** selected, open **Components** in the properties pane, select **+ Component** > **Toggle**, then **Done**. The designer keeps showing `---`; the switch appears on the running form, as in the first screenshot.

   ![Toggle component added](docs/images/22-designer-toggle-component.png)

4. Still on **Send from**, open the **Events** tab and select **+ Event Handler**. Set it up like this:

   | Setting | Value |
   |---|---|
   | Event Type | On Change |
   | Library | select **+ Add library**, search for **Email Sender Switch**, select it, then **Add** |
   | Function | `ChadW.EmailSender.onToggleChange` |
   | Enabled | checked |
   | Pass execution context as first parameter | checked |

   ![Add the library](docs/images/23-designer-add-library.png)

   ![On Change handler](docs/images/24-designer-onchange.png)

5. Select an empty area of the form so the properties pane shows the form itself. Open **Events**, expand **On Load**, select **+ Event Handler**, and add:

   | Setting | Value |
   |---|---|
   | Event Type | On Load |
   | Library | `cw_/EmailSenderSwitch/emailSenderSwitch.js` |
   | Function | `ChadW.EmailSender.onLoad` |
   | Enabled | checked |
   | Pass execution context as first parameter | checked |

   ![On Load handler](docs/images/25-designer-onload.png)

6. Select **Save and publish**.

Function names are case-sensitive. Leave the other handlers on the form (Copilot, email engagement and so on) as they are.

### 5. Test it

1. Open a case in Copilot Service workspace.
2. In the timeline, select **+** > **Email**.
3. **Send from** should be on and **From** should show the queue. Turn the toggle off and From should change to you.

## What the script leaves alone

- Saved drafts and sent emails: the default only applies when a new email form opens. If an agent saved a draft with **My mailbox**, it stays that way.
- Emails not regarding a case: no default on load. The toggle works if the agent turns it on, using the default queue.
- Everything else on the form: the script only writes the From field and its own toggle.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| The toggle isn't on the form | The column wasn't added, or the form wasn't published | Repeat [step 4](#4-add-the-toggle-to-your-email-form) and select **Save and publish** |
| The toggle shows but From never changes | A handler is missing, a function name is misspelled, or **Pass execution context** is not checked | Check both handlers against the tables in step 4 |
| "No shared mailbox was found for this email" | The case is not in a queue with an email address, and the default queue is empty or doesn't match a queue | Set the environment variable (step 3) and check the spelling of the email address or name. Agents need to reload the page after a change, because the form keeps the first lookup result |
| The toggle picks the default queue instead of the case's queue | The case's queue has no email address, or the agent can't read that queue | Add an email address to the queue, or give the agent Read on Queue at a wider depth |
| "You cannot send email as the selected user" when sending | The agent's role lacks **Send Email as Another User**, or the agent can't read the queue | Add the privilege and check Read on Queue to the agent's security role. See Microsoft's [troubleshooting article](https://learn.microsoft.com/troubleshoot/power-platform/dataverse/email-exchange-synchronization/cannot-send-email-as-another-user) |
| The email stays in Pending Send or fails | The queue's mailbox is not approved or not enabled for outgoing email | In Power Platform admin center, go to **Environments**, select the environment, then **Settings** > **Email** > **Mailboxes**. Select the queue's mailbox, then **Approve Email** and **Test & Enable Mailbox**. Approving needs the **Approve Email Addresses for Users or Queues** privilege |

To see what the script is doing, open the browser console (F12) on any Dynamics 365 page and run:

```js
localStorage.setItem("ChadW.EmailSender.debug", "true")
```

Reload, open a new email, and look for lines that start with `[ChadW.EmailSender]`. Turn it off again with `localStorage.removeItem("ChadW.EmailSender.debug")`. The setting only affects your own browser.

## Uninstall

1. Remove both event handlers and the **Send from** field from every Email form that uses them, then publish the forms.
2. Delete the **Email Sender Switch** solution in **Solutions**.

For the managed solution, deleting it removes the column (and its values on every email record), the environment variable and the web resource. The emails themselves are not affected.

For the unmanaged solution, deleting it only removes the solution container. Delete the three components yourself afterwards: the `cw_sendfromsharedmailbox` column on Email, the `cw_EmailSenderSwitch_DefaultQueue` environment variable, and the `cw_/EmailSenderSwitch/emailSenderSwitch.js` web resource.

## How it works

`onLoad` runs when an Email form opens. It acts only on a new email (form type Create) that is a draft and is regarding a case. It sets the toggle to Yes and calls the same logic as the toggle.

`onToggleChange` runs when the toggle changes:

- Yes: the script finds a queue and writes it to From. It first reads the case's active queue items (newest first) and takes the first queue with an email address. If there is none, it reads `cw_EmailSenderSwitch_DefaultQueue` (current value, then default value) and looks up a queue by ID, email address, or name. If no queue is found, it sets the toggle back to No, sets From to the user, and shows a form notification.
- No: From becomes the signed-in user.

All lookups use `Xrm.WebApi` with the agent's own permissions. Nothing is hard-coded: no queue IDs, no org URLs. The result of the lookup is cached for as long as the form stays open, so flipping the toggle back and forth doesn't repeat the queries.

## Build from source

The `solution` folder holds the unpacked solution, created with the Power Platform CLI. To build zips from it:

```powershell
pac solution pack --zipfile EmailSenderSwitch.zip --folder solution --packagetype Both
```

This writes `EmailSenderSwitch.zip` (unmanaged) and `EmailSenderSwitch_managed.zip`. The release assets are the same files with the version added to the name. The script source is `solution/WebResources/cw_/EmailSenderSwitch/emailSenderSwitch.js`.

Solution Checker reports one medium item, `web-remove-console`. It refers to the `console.log` call in the debug helper, which only runs when the debug setting above is turned on.

## Tested

Tested on 2 December 2026 on Dynamics 365 online 9.2 in Copilot Service workspace, signed in as a system administrator, using emails started from the case timeline:

- A case in a queue with an email address: From set to that queue
- A case in a queue without an email address: From set to the default queue
- No usable queue: From stays on the user and the notice appears
- The toggle switches both ways
- An email not regarding a case: left alone on load, and the toggle uses the default queue
- The managed zip imports into a second environment with the column, environment variable and web resource in the solution

Not yet tested: Customer Service Hub; **Reply**, **Reply all** and **Forward** on a received email; agents with only the standard roles; and an actual send through an approved queue mailbox (the test environment had no approved mailbox). Reports from real help desks are welcome as [issues](https://github.com/cweiner20/d365-email-sender-switch/issues).

## License

[MIT](LICENSE).

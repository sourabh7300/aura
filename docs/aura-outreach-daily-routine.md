# AURA outreach — daily routine (15 minutes a day)

One budget: **5 sends per day total**. Due follow-ups go first, then new emails take the
rest. One follow-up only, **7 days after** the first email, and only when there is **no
reply and no bounce**.

Files:

- `docs/aura-outreach-tracker.csv` — one row per contact (the single source of truth).
- `docs/aura-outreach-email-template.txt` — subject + body for the first email and the
  follow-up. `{{org}}` is replaced by the organisation name.
- `tools/outreach-today.js` — prints today's plan and updates the tracker. No network,
  no keys, never sends anything.
- `LOCAL_ONLY` in `publish-all.js` keeps these three files off the public site.

## Every day (15 min)

1. **Get today's plan.** From the `AURA/` folder:

   ```bash
   node tools/outreach-today.js
   ```

   It prints: counts, the follow-ups due, the next queued emails with ready subject and
   body, and the exact tracker command for each one.

2. **Check before you send (3 min).** Open Gmail → Inbox, Spam, All Mail. Search:

   ```text
   from:(mailer-daemon OR postmaster) newer_than:8d
   ```

   For every address in today's plan:

   - human reply → answer the reply, then `mark <email> replied`
   - bounce / delivery failure → `mark <email> bounced` (never follow up)
   - only an auto-ack or ticket → keep it `auto_ack` (not a reply; follow-up still allowed)

   ```bash
   node tools/outreach-today.js mark someone@example.com replied
   node tools/outreach-today.js mark someone@example.com bounced
   ```

3. **Send the follow-ups first.** For each one, reply on the **same Gmail thread**
   (the plan shows the thread ID). Use the follow-up subject and body from the plan.
   Then:

   ```bash
   node tools/outreach-today.js followup someone@example.com <thread-id>
   ```

   The script refuses a second follow-up, and refuses a bounced or replied contact.

4. **Send the new emails.** One email per recipient. No CC. No BCC. Put the address in
   `To:` only. Open the source link once to confirm the address is still published on
   the organisation's own page. Copy subject and body from the plan. After each send:

   ```bash
   node tools/outreach-today.js mark someone@example.com sent <thread-id>
   ```

   This sets `sent_date = today` and `next_followup = today + 7 days`.

5. **Add new contacts** only from the organisation's own official contact page, and
   only outside Jaipur. Do not write JECRC or Jaipur in any email.

   ```bash
   node tools/outreach-today.js add "info@example.org,Example team,Example Org,Pune,https://example.org/contact"
   ```

   The script rejects a bad email, a missing source link, and any Jaipur/JECRC row.

   If a row turns out weak or its page no longer shows the email, drop it (only
   queued rows can be removed; sent rows get `mark <email> closed`):

   ```bash
   node tools/outreach-today.js remove someone@example.com
   ```

6. **Close the day.**

   ```bash
   node tools/outreach-today.js stats
   ```

## Status values in the tracker

| Status | Meaning | Follow-up allowed? |
|---|---|---|
| `queued` | Not contacted yet | — |
| `sent` | First email sent, no answer yet | Yes, once, on/after `next_followup` |
| `auto_ack` | Only a ticket / auto-reply arrived; no human reply | Yes, once, on/after `next_followup` |
| `followup_sent` | Follow-up sent | No. Closed unless they reply |
| `replied` | A human replied | No. Answer the reply |
| `bounced` | Delivery failed | No. Address is closed |
| `closed` | Done or not a fit | No |

## Rules that never change

- One recipient per email. No CC, no BCC, no mass mail.
- Only contacts published on the organisation's or person's own site/page.
- Never write JECRC or Jaipur. Skip Jaipur contacts.
- No phone number, key, bank or login detail in email, tracker or chat.
- Honest status only: MIT, v1.0 released 23 Dec 2026, early-stage solo student, no
  paying users yet. No invented numbers.
- One follow-up after 7 days, then stop. No second follow-up.
- No PDF attachment. The email body has no attachment line.

## Doing the whole week in one look

```bash
node tools/outreach-today.js --date 2027-01-09   # see a future day's plan without changing anything
```

## One-time leftovers (not in the CSV)

Seven old follow-up drafts from the 24 Dec 2026 wave are still in Gmail:
Krish Naik, CampusX, Neso Academy, KnowledgeGate, Coding Blocks, SINE IIT Bombay,
SIIC IIT Kanpur. Before sending any of them: check inbox, spam and bounce for that
thread. If no human reply and no bounce, send one follow-up and record it in the
main outreach tracker (`docs/aura-sponsor-outreach.md`). Delete the draft if the
contact replied or bounced. The IIT Madras reply draft stays unsent until the PDF is
attached in Gmail UI.

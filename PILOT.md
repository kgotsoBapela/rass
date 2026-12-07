# Phase 4: Pilot checklist

Goal: real members use RASS-DC for one month, starting at R0, with the treasurer recording every payment and expense in the app.

## 1. Put the app online

- [ ] Deploy to Vercel (free tier is enough for under 30 members).
- [ ] In Vercel → Project → Settings → Environment Variables (Production), add:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY` (secret: type it in Vercel yourself, never in chat or git)
  - `NEXT_PUBLIC_SITE_URL` = the live address, e.g. `https://rass-dc.vercel.app` (no trailing slash)
- [ ] Redeploy after adding the variables, so they take effect.

## 2. Point Supabase at the live address

- [ ] Authentication → URL Configuration → **Site URL**: the live address.
- [ ] **Redirect URLs**: add `https://<live address>/**`. Keep `http://localhost:3000/**` for local testing.
- [ ] Authentication → Emails → **SMTP Settings**: set up custom SMTP (e.g. Resend, Brevo, or a Gmail/Workspace app password). Supabase's built-in email sends only a few emails per hour, so inviting the whole group would stall without it.
- [ ] Send yourself a test invite and a password reset from the live site; both links must open the live site, not localhost.

## 3. Clean start at R0

- [ ] Delete the test cycles (each cycle page → **Delete cycle**). Only possible while they have no payments.
- [ ] Check **Members**: remove nothing (rows are never deleted), but set any test accounts to **Left**.
- [ ] Make sure there are two admins, so the group isn't locked out if one is unavailable.

## 4. Set up the first real cycle

- [ ] Cycles → New cycle: real name, dates and the 3 milestones.
- [ ] Invite every member from **Members** (name + email).
- [ ] Set each member's target on the cycle page.

## 5. During the month

- [ ] Treasurer records each payment the day it arrives, with proof where possible.
- [ ] Record expenses with receipts.
- [ ] Mistakes: use **Reverse** with a reason, never workarounds.
- [ ] Once a week: compare the pool balance on the dashboard with the bank balance.
- [ ] Keep a short list of anything confusing or missing.

## 6. End of the pilot

- [ ] Download the **full ledger CSV** and each **cycle statement** (Reports).
- [ ] Bank balance and app pool balance agree to the cent.
- [ ] Ask 3–5 members what was unclear on their dashboard.
- [ ] Decide what goes into Phase 5 (member proof uploads, expense approvals, reminders).

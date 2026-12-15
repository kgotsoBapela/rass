# RASS-DC

Group pool tracker for RASS-DC members. See [PLAN.md](PLAN.md) for the full plan.

**Phase 1:** sign-in with email + password, invites, password reset, members list, admin/member roles, member status (active / paused / left) with history, audit log.

**Phase 2:** cycles with 3 milestones, a personal target per member (group target = sum), payments and expenses with proof/receipt uploads, reversals instead of edits, exit refunds by share of contributions, and a dashboard showing each member's progress and the group's.

## Using it (admins)

1. **Cycles → New cycle:** name, start/end, and the 3 milestones (date + % of target; the last is 100%).
2. Open the cycle and **set each member's target**.
3. **Payments:** record each payment as it comes in (any amount), optionally with proof.
4. **Expenses:** record spending with a receipt. Add categories under "Categories".
5. Made a mistake? Use **Reverse** with a reason. Entries are never edited or deleted.
6. **Delete a cycle** (bottom of the cycle page): removes it with its milestones and targets. Only possible while no payments are recorded against it.
7. **Set a member's password** (Members → Edit → Set a new password): for when the reset email doesn't arrive. Give it to them privately. You can't set your own here; use "Forgot password".
8. Member leaving: open them from **Members**, check the calculated **exit refund**, record it, and set their status to **Left**.
9. **Reports:** a statement per cycle (every member's progress) and per member, each printable or saved as PDF from the browser's print dialog, or downloaded as CSV. **Download full ledger** gives every payment, expense and refund in one spreadsheet; its amount column adds up to the pool balance.

Members see **Reports** too, but only their own statement.

## Tests

```powershell
npm test
```

Stack: Next.js 16 (App Router, TypeScript, Tailwind) + Supabase (Postgres, Auth, row-level security).

## Set up Supabase (once)

1. Create a free project at supabase.com (region: Cape Town / `af-south-1` if offered).
2. **SQL Editor** → paste and run, in order:
   1. [`supabase/migrations/0001_members_and_roles.sql`](supabase/migrations/0001_members_and_roles.sql)
   2. [`supabase/migrations/0002_ledger.sql`](supabase/migrations/0002_ledger.sql) (cycles, targets, payments, expenses, refunds, and the private `receipts` storage bucket)
   3. [`supabase/migrations/0003_admin_tools.sql`](supabase/migrations/0003_admin_tools.sql) (delete a cycle, audit entry when an admin sets a password)
   4. [`supabase/migrations/0004_races.sql`](supabase/migrations/0004_races.sql) (races calendar, who rode, and the private `race-photos` storage bucket)
   5. [`supabase/migrations/0005_race_distance.sql`](supabase/migrations/0005_race_distance.sql) (race distance, for season points)
   6. [`supabase/migrations/0006_race_reminders.sql`](supabase/migrations/0006_race_reminders.sql) (entries closing date and push-notification reminders)
3. **Authentication → Sign In / Providers**
   - Email: enabled.
   - **Allow new users to sign up: OFF** (members join by invite only).
   - Minimum password length: 10.
4. **Authentication → URL Configuration**
   - Site URL: `http://localhost:3000` (later your live URL).
   - Redirect URLs: add `http://localhost:3000/**` (and the live URL later).
5. **Authentication → Emails → Templates** — change the link in these two templates:
   - **Invite user:**
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password`
   - **Reset password:**
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/set-password`
6. For real use, set up custom SMTP under **Authentication → Emails → SMTP Settings**; Supabase's built-in email is rate-limited to a few emails per hour.

## Run locally

```powershell
Copy-Item .env.example .env.local
```

Fill in `.env.local` from **Project Settings → API Keys**, then:

```powershell
npm run dev
```

Open http://localhost:3000.

## Create the first admin

Signups are off, so the first admin is created by hand:

1. Supabase → **Authentication → Users → Invite user** → your email.
2. Open the invite email, choose a password.
3. SQL Editor:
   ```sql
   update public.members set role = 'admin' where email = 'you@example.com';
   ```
4. Sign in. You'll now see **Members**, where you invite everyone else (and a second admin).

## Security notes

- Members only see their own row; admins see everyone. Enforced in the database with row-level security, not just the UI.
- Rows are never deleted. People who leave get status **Left** with a date.
- The database refuses any change that would leave no active admin.
- Every change to a member is written to `audit_log`.
- `SUPABASE_SECRET_KEY` is only used server-side to send invites and set passwords, after the caller is checked as an admin.
- When an admin sets a password, `audit_log` records who did it, for whom and when (action `PASSWORD_SET`), never the password.

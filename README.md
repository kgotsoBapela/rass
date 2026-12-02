# RASS-DC

Group pool tracker for RASS-DC members. See [PLAN.md](PLAN.md) for the full plan.

**Phase 1 (this code):** sign-in with email + password, invites, password reset, members list, admin/member roles, member status (active / paused / left) with history, audit log.

Stack: Next.js 16 (App Router, TypeScript, Tailwind) + Supabase (Postgres, Auth, row-level security).

## Set up Supabase (once)

1. Create a free project at supabase.com (region: Cape Town / `af-south-1` if offered).
2. **SQL Editor** → paste and run [`supabase/migrations/0001_members_and_roles.sql`](supabase/migrations/0001_members_and_roles.sql).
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
- `SUPABASE_SECRET_KEY` is only used server-side to send invites, after the caller is checked as an admin.

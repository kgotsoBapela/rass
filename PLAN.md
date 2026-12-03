# RASS-DC — Group Pool Tracker Plan (v0.3)

_Status: planning only. No code yet. v0.3 replaces the fixed-monthly-amount model with per-member targets and three milestone deadlines._

## 1. What we're building

**RASS-DC** is a mobile-friendly web app for one group (under 30 members) that runs a **shared expenses pool**. Each member commits to a **personal target** for the cycle and pays towards it **monthly, in any amount they choose**. Everyone can see how much of their own target is left and how far the **group target** (the sum of all members' targets) has come. The group spends from the pool on shared costs, and every rand in and out is recorded.

The app **records** money; it does not move money. Payments happen outside (EFT, cash, card), and an admin records them.

### Goals
- Each member always knows: my target, what I've paid, what's left, and what I need by the next milestone.
- Everyone sees group progress towards the group target and the pool balance.
- Every rand in and out has a record: who, when, how much, why, and proof.
- The treasurer's admin work takes minutes a month, not hours.

### Not in scope (for now)
- Taking payments or bank integration
- Multiple groups / multi-tenant product
- Native mobile app (the web app works on phones)
- Investments, interest, loans to members

## 2. Users and roles

| Role | Can do |
|---|---|
| **Admin** (treasurer, chair, 1–3 people) | Add/remove members, set cycles, targets and milestones, record contributions, record expenses, upload proof, reverse mistakes, export reports |
| **Member** | Log in, see their own target/paid/remaining and milestone status, see group target progress and pool balance, see all expenses, download their own statement |

**Decided:** members see **only their own payment status plus group totals**. Only admins see each member's payments and progress. This is enforced in the database (row-level security), not just hidden in the UI.

## 3. How targets and milestones work

- A **cycle** is the period the group saves over (e.g. Jan–Nov 2027).
- Each member has a **personal target** for the cycle (e.g. Thabo R6,000, Lerato R4,000).
- **Group target** = sum of the personal targets of members in the cycle.
- Each cycle has **3 milestones**, each a date and a cumulative percentage of the target. Example:

  | Milestone | Due by | Cumulative % of target |
  |---|---|---|
  | 1 | 31 March | 50% |
  | 2 | 31 July | 75% (**OPEN**) |
  | 3 | 30 November | 100% |

- Members pay **any amount, any month — no monthly minimum**.
- A member is **on track** if what they've paid ≥ the amount required by the next milestone date. After a milestone date passes, a member below it is flagged **behind** (visible to admins and to that member only).
- Each member sees: target · paid · remaining · next milestone (amount still needed and date) · a simple progress bar.

## 4. Core features (MVP)

1. **Sign-in** — email + password. An admin invites a member by email; the member sets their password from the invite link. Includes "forgot password" reset.
2. **Members** — name, contact, join date, status (active / paused / left).
3. **Cycles, targets & milestones** — admin creates a cycle, sets each member's personal target and the 3 milestone dates/percentages. Targets can be adjusted mid-cycle (logged).
4. **Contributions** — admin records a payment: member, amount, date, method (EFT/cash), reference, optional proof (photo/PDF). Any amount is accepted.
5. **Expenses** — one admin records spending: amount, date, category, description, who paid it out, receipt upload. No second-admin approval at launch. Starting category: **Events & gatherings**; admins can add more in Settings.
6. **Member exit & refund** — when a member leaves, the app calculates their refund (section 5), the admin confirms it, and it is recorded as a payout.
7. **Balances & progress**
   - Pool balance = contributions − expenses − refunds
   - Per member: target, paid, remaining, milestone status
   - Group: group target, total paid, remaining, % complete, next milestone
8. **Dashboard** — members: their progress card, group progress, pool balance, recent expenses. Admins also see each member's progress and who's behind.
9. **Reports** — cycle statement (PDF/CSV), per-member statement, full ledger export.
10. **Audit trail** — every create/change/reversal logged with who and when. Nothing is hard-deleted; mistakes are reversed with a correcting entry.

### Later (phase 2+)
- Members upload their own proof of payment → admin approves
- Expense approval (e.g. 2 admins must approve anything over R1,000)
- Reminders by email/WhatsApp/SMS before each milestone
- Budget per category / per event
- Splitting a specific expense across only some members

## 5. Key rules

- **Money is stored as whole cents** (integers), never floating point. Currency: **ZAR**.
- **Ledger, not running totals.** Balances and progress are always calculated from the list of entries, so they can't drift.
- **No deletes.** Corrections are reversal entries, so the history stays honest.
- **Every entry has an author and timestamp.**
- **Paused members:** no new contributions expected; milestone flags are not raised while paused (**OPEN**: does their target stay in the group target?).
- **Leaving members:** their target is removed from the group target from the exit date.
- **Refund on leaving (by contributions):**
  `refund = (leaver's total contributions ÷ total contributions of all current members incl. the leaver) × pool balance on the exit date`
  Example: pool R12,000; leaver paid R3,000 of R30,000 total → refund R1,200. Rounded down to the cent; the leftover cent stays in the pool.
- **Start fresh:** no data import. Pool and all members start at R0 on launch day.

## 6. Data model (first pass)

```
Member             id, name, email, role (admin|member), status, joined_on, left_on
MemberStatusChange id, member_id, status (active|paused|left), effective_on, recorded_by
Cycle              id, name, starts_on, ends_on
Milestone          id, cycle_id, seq (1..3), due_on, cumulative_pct
MemberTarget       id, cycle_id, member_id, target_cents, effective_from, recorded_by
Contribution       id, member_id, cycle_id, amount_cents, paid_on, method, reference, proof_file, recorded_by, reverses_id
Expense            id, amount_cents, spent_on, category_id, description, paid_to, receipt_file, recorded_by, reverses_id
Refund             id, member_id, amount_cents, calculated_cents, paid_on, method, reference, note, recorded_by, reverses_id
Category           id, name
AuditLog           id, actor_id, action, entity, entity_id, before, after, at
```

## 7. Screens

1. Sign in / set password
2. Dashboard (my progress, group progress, pool balance, next milestone)
3. Members list → member detail (target, history, statement) — admin only
4. Record contribution (quick form, phone-friendly)
5. Expenses list → expense detail (with receipt)
6. Record expense
7. Cycle setup (targets + 3 milestones)
8. Reports / exports
9. Settings (categories, admins)

## 8. Suggested tech stack

- **Frontend + backend:** Next.js (TypeScript), mobile-first UI
- **Database, auth, file storage:** Supabase (Postgres, email/password login, private storage for receipts, row-level security)
- **Hosting:** Vercel (free/low tier is enough for <30 users)
- **Reports:** CSV export first, PDF statements next

## 9. Security and privacy

- Members' names, emails and payments are personal information → handle under **POPIA**: collect only what's needed, restrict access by role, let members see their own data.
- Receipts and proof files stored privately; only logged-in members/admins can open them.
- Admin actions are logged; at least two admins so one person isn't a single point of failure.
- Regular backups (Supabase daily backups + monthly CSV export kept by the treasurer).

## 10. Delivery phases

| Phase | Outcome | Rough size |
|---|---|---|
| 0. Plan | This document agreed | now |
| 1. Foundations | Project set up, login, members, roles | 2–3 days |
| 2. Ledger | Cycles, targets, milestones, contributions, expenses, refunds, reversals | 5–6 days |
| 3. Dashboard & reports | Progress cards, dashboard, statements, CSV export | 2–3 days |
| 4. Pilot | Invite real members, start at R0, treasurer uses it for one month | 1 month |
| 5. Phase 2 features | Member uploads, approvals, reminders | after pilot |

## 11. Decisions log

| # | Question | Decision |
|---|---|---|
| 1 | App name | RASS-DC |
| 2 | Who sees payment status? | Members: own status + group totals. Admins: everyone. |
| 3 | Contribution model | Personal target per member; group target = sum; pay any amount monthly, no minimum |
| 4 | Deadlines | 3 milestones per cycle, each a date + cumulative % (e.g. 50% by date 1) |
| 5 | Paused / leaving members | Owe nothing while paused or after leaving; leavers get a refund share |
| 6 | Refund formula | Proportional to contributions (section 5) |
| 7 | Expense categories | Start with "Events & gatherings"; admins add more |
| 8 | Past records | None; start fresh at R0 |
| 9 | Login | Email + password |
| 10 | Expense approvals | Not at launch; phase 2 |

| 11 | Milestone percentages | Admins set them per cycle (default 50 / 75 / 100); the last is always 100% |
| 12 | Repeating cycles | Supported: admins create a new cycle with new targets whenever needed |
| 13 | Paused member's target | Stays in the group target; paused members are never flagged "behind" |
| 14 | Leaver's shortfall vs refund | Not deducted automatically; admin may change the amount, with a required note |

_Decisions 11–14 were defaults chosen during the Phase 2 build. Change any of them if the group decides otherwise._

### Still open
- Who the first admins are (names/emails), and the first cycle's dates — needed at setup.

## 12. Build status

| Phase | Status |
|---|---|
| 1. Foundations | Done |
| 2. Ledger, targets, milestones, refunds, dashboard | Done; needs testing against a real Supabase project |
| 3. Reports (statements, CSV) | Done: cycle and member statements (print / PDF / CSV), full ledger CSV |
| 4. Pilot | Next |

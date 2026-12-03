import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { ProgressBar, StatusPill, formatDate } from "@/components/format";
import { MEMBER_COLUMNS, getCurrentMember, type Member } from "@/lib/auth";
import { getCurrentCycle, getCycleLedger, getCycleSummary, type CycleWithMilestones } from "@/lib/data";
import { formatRand } from "@/lib/money";
import { computeProgress, todayInSA, type Progress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

export default function HomePage() {
  return (
    <Suspense fallback={<Card className="h-40 animate-pulse">{null}</Card>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const firstName = me.full_name.split(" ")[0] || me.email;
  const cycle = await getCurrentCycle();
  const today = todayInSA();

  if (!cycle) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Hi {firstName}</h1>
        <Card className="text-sm text-slate-600">
          No savings cycle has been set up yet.{" "}
          {isAdmin && (
            <Link href="/cycles" className="font-medium text-emerald-800 hover:underline">
              Create the first cycle
            </Link>
          )}
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const [summary, { targetBy, paidBy }, { data: recent }, members] = await Promise.all([
    getCycleSummary(cycle.id),
    getCycleLedger(cycle.id),
    supabase
      .from("expenses")
      .select("id, description, amount_cents, spent_on")
      .is("reverses_id", null)
      .order("spent_on", { ascending: false })
      .limit(5),
    isAdmin
      ? supabase.from("members").select(MEMBER_COLUMNS).neq("status", "left").order("full_name").then((r) => (r.data ?? []) as Member[])
      : Promise.resolve([] as Member[]),
  ]);

  const mine = computeProgress({
    targetCents: targetBy.has(me.id) ? targetBy.get(me.id)! : null,
    paidCents: paidBy.get(me.id) ?? 0,
    milestones: cycle.milestones,
    today,
    paused: me.status === "paused",
  });

  const groupPct = summary && summary.group_target_cents > 0
    ? Math.min(100, Math.floor((summary.group_paid_cents / summary.group_target_cents) * 1000) / 10)
    : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Hi {firstName}</h1>
        <p className="text-sm text-slate-500">
          {cycle.name} · {formatDate(cycle.starts_on)} – {formatDate(cycle.ends_on)}
        </p>
      </div>

      <MyProgress progress={mine} />

      {summary && (
        <Card>
          <h2 className="text-base font-semibold">Group progress</h2>
          <div className="mt-3 space-y-2">
            <ProgressBar pct={groupPct} />
            <p className="text-sm text-slate-700">
              {formatRand(summary.group_paid_cents)} of {formatRand(summary.group_target_cents)} ({groupPct}%) ·{" "}
              {summary.member_count} members
            </p>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-sm">
            <div>
              <dt className="text-slate-500">Pool balance</dt>
              <dd className="text-lg font-semibold">{formatRand(summary.pool_balance_cents)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Spent this cycle</dt>
              <dd className="text-lg font-semibold">{formatRand(summary.spent_cents)}</dd>
            </div>
          </dl>
        </Card>
      )}

      <Milestones cycle={cycle} today={today} />

      {isAdmin && <MemberProgress cycle={cycle} members={members} targetBy={targetBy} paidBy={paidBy} today={today} />}

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold">Recent expenses</h2>
          <Link href="/expenses" className="text-sm font-medium text-emerald-800 hover:underline">
            See all
          </Link>
        </div>
        {(recent ?? []).length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">None yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {(recent ?? []).map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 truncate">
                  {e.description} <span className="text-slate-500">· {formatDate(e.spent_on)}</span>
                </span>
                <span className="shrink-0 font-medium">{formatRand(Number(e.amount_cents))}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function MyProgress({ progress: p }: { progress: Progress }) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Your target</h2>
        <StatusPill status={p.status} />
      </div>
      {p.status === "no_target" ? (
        <p className="mt-2 text-sm text-slate-600">Your target for this cycle hasn&apos;t been set yet.</p>
      ) : (
        <div className="mt-3 space-y-3">
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-slate-500">Target</dt>
              <dd className="font-semibold">{formatRand(p.targetCents)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Paid</dt>
              <dd className="font-semibold">{formatRand(p.paidCents)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Left</dt>
              <dd className="font-semibold">{formatRand(p.remainingCents)}</dd>
            </div>
          </dl>
          <ProgressBar pct={p.pctPaid} tone={p.status === "behind" ? "amber" : "emerald"} />
          {p.missed && p.status === "behind" && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              You&apos;re {formatRand(p.missed.shortCents)} short of milestone {p.missed.seq}, which was due{" "}
              {formatDate(p.missed.dueOn)}.
            </p>
          )}
          {p.next && p.status !== "complete" && (
            <p className="text-sm text-slate-700">
              {p.next.stillNeededCents > 0 ? (
                <>
                  Pay <strong>{formatRand(p.next.stillNeededCents)}</strong> more by{" "}
                  <strong>{formatDate(p.next.dueOn)}</strong> to reach milestone {p.next.seq} ({p.next.pct}%).
                </>
              ) : (
                <>
                  Milestone {p.next.seq} ({p.next.pct}%, due {formatDate(p.next.dueOn)}) already reached.
                </>
              )}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function Milestones({ cycle, today }: { cycle: CycleWithMilestones; today: string }) {
  return (
    <Card>
      <h2 className="text-base font-semibold">Milestones</h2>
      <ol className="mt-3 space-y-2">
        {cycle.milestones.map((m) => {
          const past = m.due_on < today;
          return (
            <li key={m.seq} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${past ? "bg-slate-200 text-slate-600" : "bg-emerald-100 text-emerald-800"}`}
                >
                  {m.seq}
                </span>
                {m.cumulative_pct}% of target
              </span>
              <span className={past ? "text-slate-500" : "font-medium"}>by {formatDate(m.due_on)}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

const ORDER = { behind: 0, on_track: 1, no_target: 2, paused: 3, complete: 4 } as const;

function MemberProgress({
  cycle,
  members,
  targetBy,
  paidBy,
  today,
}: {
  cycle: CycleWithMilestones;
  members: Member[];
  targetBy: Map<string, number>;
  paidBy: Map<string, number>;
  today: string;
}) {
  const rows = members
    .map((m) => ({
      m,
      p: computeProgress({
        targetCents: targetBy.has(m.id) ? targetBy.get(m.id)! : null,
        paidCents: paidBy.get(m.id) ?? 0,
        milestones: cycle.milestones,
        today,
        paused: m.status === "paused",
      }),
    }))
    .sort((a, b) => ORDER[a.p.status] - ORDER[b.p.status] || b.p.remainingCents - a.p.remainingCents);
  const behind = rows.filter((r) => r.p.status === "behind").length;

  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-semibold">Members</h2>
        <span className="text-sm text-slate-500">{behind} behind · admins only</span>
      </div>
      <ul className="mt-2 divide-y divide-slate-100">
        {rows.map(({ m, p }) => (
          <li key={m.id} className="py-2.5">
            <Link href={`/members/${m.id}`} className="block space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-medium">{m.full_name || m.email}</span>
                <StatusPill status={p.status} />
              </div>
              {p.status !== "no_target" && (
                <>
                  <ProgressBar pct={p.pctPaid} tone={p.status === "behind" ? "amber" : p.status === "paused" ? "slate" : "emerald"} />
                  <p className="text-xs text-slate-500">
                    {formatRand(p.paidCents)} of {formatRand(p.targetCents)}
                    {p.status === "behind" && p.missed && ` · ${formatRand(p.missed.shortCents)} short`}
                  </p>
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { StatusPill, formatDate } from "@/components/format";
import { KitJersey } from "@/components/kit-jersey";
import { MEMBER_COLUMNS, getCurrentMember, type Member } from "@/lib/auth";
import { getCycleLedger, getCycleSummary, getPoolBalance, listCycles, type CycleWithMilestones } from "@/lib/data";
import { combineStatus, isKitGroup, missingPlannedGroups, openCycles, pctOf, poolShare, shareOf } from "@/lib/groups";
import { formatRand } from "@/lib/money";
import { computeProgress, todayInSA, type Progress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";

/*
 * Home: a splash with the whole team's contribution, then one small card per
 * group (Team entry, Food, Team kit), each with its own progress bar. The
 * Team kit card shows the jersey filling with colour as it gets paid.
 *
 * Design decisions:
 * - A "group" is a cycle. Each has its own target per rider and its own 3
 *   milestones, so adding Food and Team kit is just "New cycle". All cycles
 *   that haven't ended count towards the splash total.
 * - Money visibility: admins see rand amounts everywhere. Riders see rands
 *   only for their own money; every team figure (targets, raised, pool,
 *   expenses) is shown to them as a percentage.
 */

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function HomeSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className="h-56 animate-pulse rounded-3xl bg-emerald-950/90" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Card key={i} className="h-36 animate-pulse">
            {null}
          </Card>
        ))}
      </div>
    </div>
  );
}

// One colour per group, used for its slice of the splash bar and its card dot.
const TONES = [
  { splash: "bg-emerald-300", dot: "bg-emerald-500", fill: "bg-emerald-600" },
  { splash: "bg-amber-300", dot: "bg-amber-400", fill: "bg-amber-500" },
  { splash: "bg-sky-300", dot: "bg-sky-400", fill: "bg-sky-500" },
] as const;
const toneFor = (i: number) => TONES[i % TONES.length];

type Group = {
  cycle: CycleWithMilestones;
  paidCents: number;
  targetCents: number;
  riders: number;
  mine: Progress;
  targetBy: Map<string, number>;
  paidBy: Map<string, number>;
};

async function Dashboard() {
  const me = await getCurrentMember();
  const isAdmin = me.role === "admin";
  const firstName = me.full_name.split(" ")[0] || me.email;
  const today = todayInSA();
  const cycles = openCycles(await listCycles(), today);

  if (cycles.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Hi {firstName}</h1>
        <Card className="text-sm text-slate-600">
          Nothing to save towards yet.{" "}
          {isAdmin && (
            <Link href="/cycles" className="font-medium text-emerald-800 hover:underline">
              Create the first group
            </Link>
          )}
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const [groups, poolCents, members, { data: expenseRows }] = await Promise.all([
    Promise.all(
      cycles.map(async (cycle): Promise<Group> => {
        const [summary, { targetBy, paidBy }] = await Promise.all([getCycleSummary(cycle.id), getCycleLedger(cycle.id)]);
        return {
          cycle,
          paidCents: summary?.group_paid_cents ?? 0,
          targetCents: summary?.group_target_cents ?? 0,
          riders: summary?.member_count ?? 0,
          targetBy,
          paidBy,
          mine: computeProgress({
            targetCents: targetBy.has(me.id) ? targetBy.get(me.id)! : null,
            paidCents: paidBy.get(me.id) ?? 0,
            milestones: cycle.milestones,
            today,
            paused: me.status === "paused",
          }),
        };
      }),
    ),
    getPoolBalance(),
    isAdmin
      ? supabase.from("members").select(MEMBER_COLUMNS).neq("status", "left").order("full_name").then((r) => (r.data ?? []) as Member[])
      : Promise.resolve([] as Member[]),
    supabase
      .from("expenses")
      .select("id, description, amount_cents, spent_on, reverses_id")
      .order("spent_on", { ascending: false }),
  ]);

  const expenses = expenseRows ?? [];
  const spentCents = expenses.reduce((s, e) => s + Number(e.amount_cents), 0);
  const pool = poolShare(poolCents, spentCents);
  const recent = expenses.filter((e) => e.reverses_id === null).slice(0, 5);
  const missing = missingPlannedGroups(cycles.map((c) => c.name));

  return (
    <div className="space-y-6">
      <Splash firstName={firstName} groups={groups} poolCents={poolCents} poolPct={pool.poolPct} showMoney={isAdmin} />

      <section aria-labelledby="groups-heading" className="@container space-y-3">
        <h2 id="groups-heading" className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
          Groups
        </h2>
        <ul className="grid gap-3 @2xl:grid-cols-3">
          {groups.map((g, i) => (
            <GroupCard key={g.cycle.id} group={g} tone={toneFor(i)} isAdmin={isAdmin} today={today} />
          ))}
          {missing.map((g) => (
            <PlannedGroup key={g.key} label={g.label} isAdmin={isAdmin} kit={g.key === "kit"} />
          ))}
        </ul>
      </section>

      {isAdmin && <Riders members={members} groups={groups} today={today} />}

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold">Recent expenses</h2>
          <Link
            href="/expenses"
            className="rounded text-sm font-medium text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            See all
          </Link>
        </div>
        {!isAdmin && pool.base > 0 && (
          <p className="mt-1 text-xs text-slate-500">
            {pool.spentPct}% of the team&apos;s money has been spent; {pool.poolPct}% is still in the pool.
          </p>
        )}
        {recent.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">None yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {recent.map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 truncate">
                  {e.description} <span className="text-slate-500">· {formatDate(e.spent_on)}</span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {isAdmin ? formatRand(Number(e.amount_cents)) : `${shareOf(Number(e.amount_cents), pool.base)}%`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Splash: the whole team's contribution as the page's headline, and one bar
// split into each group's share. Admins see rands; riders see percentages.
// ---------------------------------------------------------------------------

function Splash({
  firstName,
  groups,
  poolCents,
  poolPct,
  showMoney,
}: {
  firstName: string;
  groups: Group[];
  poolCents: number;
  poolPct: number;
  showMoney: boolean;
}) {
  const paid = groups.reduce((s, g) => s + g.paidCents, 0);
  const target = groups.reduce((s, g) => s + g.targetCents, 0);
  const pct = pctOf(paid, target);
  const riders = Math.max(0, ...groups.map((g) => g.riders));

  return (
    <section
      aria-labelledby="splash-heading"
      className="splash relative overflow-hidden rounded-3xl bg-emerald-950 px-5 py-6 text-white shadow-sm sm:px-8 sm:py-8"
    >
      <p className="text-sm text-emerald-200/80">
        Hi {firstName} · the team has raised
      </p>
      <h1
        id="splash-heading"
        className="mt-1 text-[clamp(2.5rem,1.6rem+4vw,4rem)] leading-none font-bold tracking-tight tabular-nums"
      >
        {showMoney ? formatRand(paid) : `${pct}%`}
      </h1>
      <p className="mt-2 text-sm text-emerald-100/90">
        {target === 0 ? (
          "Targets haven't been set yet"
        ) : showMoney ? (
          <>
            of <span className="font-semibold text-white tabular-nums">{formatRand(target)}</span> ·{" "}
            <span className="font-semibold text-white">{pct}%</span>
            {riders > 0 && <> · {riders} riders</>}
          </>
        ) : (
          <>
            of the team target{riders > 0 && <> · {riders} riders</>}
          </>
        )}
      </p>

      {/* One bar, each group's paid amount as its own slice of the total target. */}
      <div
        className="mt-6 flex h-3.5 w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-label="Team total"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
      >
        {target > 0 &&
          groups.map((g, i) => (
            <div
              key={g.cycle.id}
              className={`bar-grow h-full ${toneFor(i).splash}`}
              style={{ width: `${Math.min(100, (g.paidCents / target) * 100)}%` }}
            />
          ))}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-emerald-100/90">
        {groups.map((g, i) => (
          <li key={g.cycle.id} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${toneFor(i).splash}`} aria-hidden="true" />
            {g.cycle.name}{" "}
            <span className="text-white tabular-nums">
              {showMoney ? formatRand(g.paidCents) : `${pctOf(g.paidCents, g.targetCents)}%`}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-5 border-t border-white/10 pt-3 text-xs text-emerald-200/70">
        {showMoney ? (
          <>
            In the pool today <span className="font-semibold text-white tabular-nums">{formatRand(poolCents)}</span>
          </>
        ) : (
          <>
            <span className="font-semibold text-white tabular-nums">{poolPct}%</span> of the team&apos;s money is
            still in the pool
          </>
        )}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Small bar with optional milestone ticks.
// ---------------------------------------------------------------------------

function MiniBar({
  pct,
  fill,
  size = "md",
  ticks = [],
  label,
}: {
  pct: number;
  fill: string;
  size?: "sm" | "md";
  ticks?: number[];
  label: string;
}) {
  return (
    <div
      className={`relative w-full rounded-full bg-slate-100 ${size === "sm" ? "h-1.5" : "h-2"}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className={`bar-grow h-full rounded-full ${fill}`} style={{ width: `${pct}%` }} />
      {ticks
        .filter((t) => t > 0 && t < 100)
        .map((t) => (
          <span
            key={t}
            aria-hidden="true"
            className="absolute -top-0.5 h-[calc(100%+4px)] w-0.5 rounded-full bg-white ring-1 ring-slate-300"
            style={{ left: `calc(${t}% - 1px)` }}
          />
        ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One group: team progress on top (rands for admins, % for riders), the
// rider's own money underneath.
// ---------------------------------------------------------------------------

function GroupCard({
  group: g,
  tone,
  isAdmin,
  today,
}: {
  group: Group;
  tone: (typeof TONES)[number];
  isAdmin: boolean;
  today: string;
}) {
  const pct = pctOf(g.paidCents, g.targetCents);
  const p = g.mine;
  const next = g.cycle.milestones.find((m) => m.due_on >= today);
  const href = isAdmin ? `/cycles/${g.cycle.id}` : `/payments?cycle=${g.cycle.id}`;
  const kit = isKitGroup(g.cycle.name);

  return (
    <li className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={href}
          className="flex min-w-0 items-center gap-2 rounded font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
          <span className="truncate">{g.cycle.name}</span>
        </Link>
        <span className="text-sm font-semibold tabular-nums">{pct}%</span>
      </div>

      {kit && (
        <div className="mt-3">
          <KitJersey pct={pct} caption={`Team kit jersey, ${pct}% paid for`} />
        </div>
      )}

      <div className="mt-3">
        <MiniBar
          pct={pct}
          fill={tone.fill}
          ticks={g.cycle.milestones.map((m) => m.cumulative_pct)}
          label={`${g.cycle.name}: team progress`}
        />
      </div>
      <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
        {isAdmin ? (
          <>
            {formatRand(g.paidCents)} of {formatRand(g.targetCents)}
          </>
        ) : (
          <>{pct}% of the team target</>
        )}
        {next && (
          <>
            {" "}
            · {next.cumulative_pct}% by {formatDate(next.due_on)}
          </>
        )}
      </p>

      {/* The rider's own money, visually lighter than the team bar above. */}
      <div className="mt-auto pt-4">
        <div className="rounded-xl bg-slate-50 p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700">You</span>
            <StatusPill status={p.status} />
          </div>
          {p.status === "no_target" ? (
            <p className="mt-1.5 text-xs text-slate-500">Your target isn&apos;t set yet.</p>
          ) : (
            <>
              <div className="mt-2">
                <MiniBar
                  pct={p.pctPaid}
                  size="sm"
                  fill={p.status === "behind" ? "bg-amber-500" : p.status === "paused" ? "bg-slate-400" : "bg-emerald-600"}
                  label={`${g.cycle.name}: your progress`}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                {formatRand(p.paidCents)} of {formatRand(p.targetCents)}
              </p>
              {p.status === "behind" && p.missed ? (
                <p className="mt-1 text-xs font-medium text-amber-800">
                  {formatRand(p.missed.shortCents)} short of milestone {p.missed.seq}
                </p>
              ) : (
                p.next &&
                p.status !== "complete" &&
                p.next.stillNeededCents > 0 && (
                  <p className="mt-1 text-xs text-slate-600">
                    Pay <strong className="tabular-nums">{formatRand(p.next.stillNeededCents)}</strong> by{" "}
                    {formatDate(p.next.dueOn)}
                  </p>
                )
              )}
            </>
          )}
        </div>
      </div>
    </li>
  );
}

/** A planned group (Food, Team kit) that hasn't been created as a cycle yet. */
function PlannedGroup({ label, isAdmin, kit }: { label: string; isAdmin: boolean; kit: boolean }) {
  return (
    <li className="flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-slate-300 p-4 text-sm">
      <div>
        <p className="font-semibold text-slate-700">{label}</p>
        <p className="mt-1 text-xs text-slate-500">Target coming soon.</p>
      </div>
      {kit && <KitJersey pct={0} caption="Team kit jersey, not paid for yet" />}
      {isAdmin && (
        <Link
          href="/cycles"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 active:bg-slate-100"
        >
          Set up {label}
        </Link>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Admins: every rider across all open groups, behind first.
// ---------------------------------------------------------------------------

const ORDER = { behind: 0, on_track: 1, no_target: 2, paused: 3, complete: 4 } as const;

function Riders({ members, groups, today }: { members: Member[]; groups: Group[]; today: string }) {
  const rows = members
    .map((m) => {
      const per = groups.map((g) =>
        computeProgress({
          targetCents: g.targetBy.has(m.id) ? g.targetBy.get(m.id)! : null,
          paidCents: g.paidBy.get(m.id) ?? 0,
          milestones: g.cycle.milestones,
          today,
          paused: m.status === "paused",
        }),
      );
      const withTarget = per.filter((p) => p.status !== "no_target");
      const target = withTarget.reduce((s, p) => s + p.targetCents, 0);
      const paid = per.reduce((s, p) => s + p.paidCents, 0);
      const short = per.reduce((s, p) => s + (p.status === "behind" && p.missed ? p.missed.shortCents : 0), 0);
      return { m, target, paid, short, status: combineStatus(per.map((p) => p.status)) };
    })
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.target - b.paid - (a.target - a.paid));
  const behind = rows.filter((r) => r.status === "behind").length;

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">Riders</h2>
        <span className="text-xs text-slate-500">{behind} behind · all groups · admins only</span>
      </div>
      <ul className="mt-2 divide-y divide-slate-100">
        {rows.map(({ m, target, paid, short, status }) => (
          <li key={m.id}>
            <Link
              href={`/members/${m.id}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-1 py-2.5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <span className="truncate text-sm font-medium">{m.full_name || m.email}</span>
              <StatusPill status={status} />
              {status !== "no_target" && (
                <>
                  <MiniBar
                    pct={pctOf(paid, target)}
                    size="sm"
                    fill={status === "behind" ? "bg-amber-500" : status === "paused" ? "bg-slate-400" : "bg-emerald-600"}
                    label={`${m.full_name || m.email}: progress`}
                  />
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatRand(paid)} / {formatRand(target)}
                  </span>
                  {short > 0 && <span className="col-span-2 text-xs text-amber-800">{formatRand(short)} short</span>}
                </>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

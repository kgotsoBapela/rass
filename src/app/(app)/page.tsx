import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { StatusPill, formatDate } from "@/components/format";
import { GroupArt } from "@/components/group-art";
import { MEMBER_COLUMNS, getCurrentMember, type Member } from "@/lib/auth";
import { getCycleLedger, getCycleSummary, getPoolBalance, listCycles, type CycleWithMilestones } from "@/lib/data";
import { combineStatus, groupKind, missingPlannedGroups, openCycles, pctOf, poolShare, shareOf } from "@/lib/groups";
import type { GroupKey } from "@/lib/groups";
import { formatRand } from "@/lib/money";
import { computeProgress, todayInSA, type Progress } from "@/lib/progress";
import { createClient } from "@/lib/supabase/server";
import { RaceSummary } from "./race-summary";

/*
 * Home: a splash with the whole team's contribution, then one small card per
 * group (Team entry, Food, Team kit, Accommodation), each with its own progress bar. The
 * Team entry, Food, Team kit and Accommodation cards show their artwork filling up as they get paid.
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
      <div className="h-72 animate-pulse rounded-[1.75rem] bg-ink/90" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i} className="h-36 animate-pulse">
            {null}
          </Card>
        ))}
      </div>
    </div>
  );
}

// One marker colour per group, from the jersey's dye run.
const TONES = [
  { dot: "bg-peloton-500" },
  { dot: "bg-heat-pink" },
  { dot: "bg-heat-sun" },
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
        <h1 className="font-display text-3xl font-extrabold">Hi {firstName}</h1>
        <Card className="text-sm text-slate-600">
          Nothing to save towards yet.{" "}
          {isAdmin && (
            <Link href="/cycles" className="font-medium text-peloton-800 hover:underline">
              Create the first group
            </Link>
          )}
        </Card>
        <RaceSummary />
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
        <h2 id="groups-heading" className="font-display text-xl font-extrabold">
          What we&apos;re saving for
        </h2>
        <ul className="grid gap-3 @xl:grid-cols-2 @5xl:grid-cols-4">
          {groups.map((g, i) => (
            <GroupCard key={g.cycle.id} group={g} tone={toneFor(i)} isAdmin={isAdmin} today={today} />
          ))}
          {missing.map((g) => (
            <PlannedGroup key={g.key} label={g.label} isAdmin={isAdmin} kind={g.key} />
          ))}
        </ul>
      </section>

      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <RaceSummary />
      </Suspense>

      {isAdmin && <Riders members={members} groups={groups} today={today} />}

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold">Recent expenses</h2>
          <Link
            href="/expenses"
            className="rounded text-sm font-medium text-peloton-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700"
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
// Splash: the team's total drawn as a stage profile, the climb chart printed
// in every race guide. The road climbs from 0% at the start to the summit
// finish at 100% of the target; the part already ridden is lit in the
// jersey's heat colours, with a marker where the team is now.
// Admins see rands; riders see percentages.
// ---------------------------------------------------------------------------

// A stylised climb: x runs 0..1000 (0..100% of target), y is height (SVG, down = lower).
const PROFILE: [number, number][] = [
  [0, 176], [70, 168], [130, 158], [190, 128], [235, 136], [300, 104], [355, 112],
  [420, 80], [470, 90], [540, 66], [600, 78], [665, 46], [720, 58], [790, 34],
  [850, 46], [920, 20], [1000, 12],
];
const BASE = 200;

function heightAt(x: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const [x1, y1] = PROFILE[i];
    const [x0, y0] = PROFILE[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return PROFILE[PROFILE.length - 1][1];
}

const ROAD = PROFILE.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x} ${y}`).join(" ");
const AREA = `${ROAD} L1000 ${BASE} L0 ${BASE} Z`;

function StageProfile({ pct, label }: { pct: number; label: string }) {
  const x = Math.max(0, Math.min(100, pct)) * 10;
  const y = heightAt(x);
  return (
    <svg viewBox={`0 -16 1000 ${BASE + 40}`} className="mt-6 h-auto w-full overflow-visible" role="img" aria-label={label}>
      <defs>
        <linearGradient id="heat-road" x1="0" x2="1000" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="var(--color-heat-cool)" />
          <stop offset="0.32" stopColor="#b585c9" />
          <stop offset="0.62" stopColor="var(--color-heat-pink)" />
          <stop offset="0.84" stopColor="#f38a43" />
          <stop offset="1" stopColor="var(--color-heat-sun)" />
        </linearGradient>
        <clipPath id="ridden">
          <rect className="bar-grow" x="0" y="-20" height={BASE + 40} style={{ width: x }} />
        </clipPath>
      </defs>

      {/* Quarter lines, like distance markers on a race profile. */}
      {[250, 500, 750].map((q) => (
        <g key={q} aria-hidden="true">
          <line x1={q} x2={q} y1={heightAt(q) + 6} y2={BASE} stroke="currentColor" strokeOpacity="0.14" strokeDasharray="3 5" />
          <text x={q} y={BASE + 22} textAnchor="middle" className="fill-peloton-300 text-[22px]">
            {q / 10}%
          </text>
        </g>
      ))}

      {/* The road still to ride, then the part already ridden. */}
      <path d={AREA} className="fill-white/[0.06]" />
      <path d={ROAD} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" strokeLinejoin="round" />
      <g clipPath="url(#ridden)">
        <path d={AREA} fill="url(#heat-road)" fillOpacity="0.9" />
        <path d={ROAD} fill="none" stroke="var(--color-heat-sun)" strokeWidth="4" strokeLinejoin="round" />
      </g>
      <line x1="0" x2="1000" y1={BASE} y2={BASE} stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />

      {/* Summit finish = the target. */}
      <g aria-hidden="true">
        <line x1="1000" x2="1000" y1={PROFILE[PROFILE.length - 1][1]} y2={-14} stroke="var(--color-chamois)" strokeWidth="3" />
        <path d="M1000 -14 L960 -4 L1000 6 Z" fill="var(--color-chamois)" />
      </g>

      {/* Where the team is now. */}
      {pct > 0 && (
        <g className="profile-marker" aria-hidden="true">
          <circle cx={x} cy={y} r="11" fill="var(--color-ink)" stroke="var(--color-heat-sun)" strokeWidth="5" />
        </g>
      )}
    </svg>
  );
}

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
    <section aria-labelledby="splash-heading" className="overflow-hidden rounded-[1.75rem] bg-ink px-5 pt-6 pb-5 text-paper sm:px-8 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-sm text-peloton-200">Hi {firstName}, the team has raised</p>
          <h1
            id="splash-heading"
            className="font-display mt-1 text-[clamp(3rem,1.8rem+5vw,5rem)] leading-[0.9] font-extrabold tabular-nums"
          >
            {showMoney ? formatRand(paid) : `${pct}%`}
          </h1>
        </div>
        <p className="max-w-[24ch] text-sm text-peloton-200 sm:text-right">
          {target === 0
            ? "Targets haven't been set yet."
            : showMoney
              ? `${pct}% of the ${formatRand(target)} target${riders > 0 ? `, ${riders} riders` : ""}`
              : `of the team target${riders > 0 ? `, shared by ${riders} riders` : ""}`}
        </p>
      </div>

      <StageProfile pct={target > 0 ? pct : 0} label={`Team progress: ${pct}% of the way to the target`} />

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-4">
        {groups.map((g) => (
          <div key={g.cycle.id} className="min-w-0">
            <dt className="truncate text-peloton-200">{g.cycle.name}</dt>
            <dd className="font-display text-lg font-bold tabular-nums">
              {showMoney ? formatRand(g.paidCents) : `${pctOf(g.paidCents, g.targetCents)}%`}
            </dd>
          </div>
        ))}
        <div className="min-w-0">
          <dt className="text-peloton-200">In the pool</dt>
          <dd className="font-display text-lg font-bold tabular-nums">
            {showMoney ? formatRand(poolCents) : `${poolPct}%`}
          </dd>
        </div>
      </dl>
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
      className={`relative w-full rounded-full bg-peloton-100 ${size === "sm" ? "h-1.5" : "h-2"}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className={`bar-grow h-full rounded-full ${fill}`} style={{ width: `${pct}%`, ["--pct" as string]: pct }} />
      {ticks
        .filter((t) => t > 0 && t < 100)
        .map((t) => (
          <span
            key={t}
            aria-hidden="true"
            className="absolute -top-0.5 h-[calc(100%+4px)] w-0.5 rounded-full bg-paper ring-1 ring-peloton-300"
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
  const kind = groupKind(g.cycle.name);

  return (
    <li className="flex flex-col rounded-2xl border border-peloton-100 bg-paper p-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={href}
          className="flex min-w-0 items-center gap-2 rounded font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700"
        >
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tone.dot}`} aria-hidden="true" />
          <span className="truncate">{g.cycle.name}</span>
        </Link>
        <span className="text-sm font-semibold tabular-nums">{pct}%</span>
      </div>

      {kind && (
        <div className="mt-3">
          <GroupArt kind={kind} pct={pct} caption={`${g.cycle.name}: ${pct}% paid for`} />
        </div>
      )}

      <div className="mt-3">
        <MiniBar
          pct={pct}
          fill="heat"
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
        <div className="rounded-xl bg-fog p-3">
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
                  fill={p.status === "behind" ? "bg-amber-500" : p.status === "paused" ? "bg-slate-400" : "heat"}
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

/** A planned group (Team entry, Food, Team kit, Accommodation) that hasn't been created as a cycle yet. */
function PlannedGroup({ label, isAdmin, kind }: { label: string; isAdmin: boolean; kind: GroupKey }) {
  return (
    <li className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-dashed border-peloton-200 p-4 text-sm">
      <div>
        <p className="font-semibold text-slate-700">{label}</p>
        <p className="mt-1 text-xs text-slate-500">Target coming soon.</p>
      </div>
      <GroupArt kind={kind} pct={0} caption={`${label}: not set up yet`} />
      {isAdmin && (
        <Link
          href="/cycles"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700 active:bg-slate-100"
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
        <h2 className="text-base font-semibold">Rider payments</h2>
        <span className="text-xs text-slate-500">{behind} behind · all groups · admins only</span>
      </div>
      <ul className="mt-2 divide-y divide-slate-100">
        {rows.map(({ m, target, paid, short, status }) => (
          <li key={m.id}>
            <Link
              href={`/members/${m.id}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-1 py-2.5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700"
            >
              <span className="truncate text-sm font-medium">{m.full_name || m.email}</span>
              <StatusPill status={status} />
              {status !== "no_target" && (
                <>
                  <MiniBar
                    pct={pctOf(paid, target)}
                    size="sm"
                    fill={status === "behind" ? "bg-amber-500" : status === "paused" ? "bg-slate-400" : "heat"}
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

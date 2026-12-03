// Progress against a personal target and the cycle's 3 milestones.
// Pure functions: no database or framework imports, so they're unit-tested.

import { percentOf } from "./money.ts";

export type Milestone = { seq: number; due_on: string; cumulative_pct: number };

export type ProgressStatus = "complete" | "on_track" | "behind" | "paused" | "no_target";

export type Progress = {
  targetCents: number;
  paidCents: number;
  remainingCents: number;
  pctPaid: number; // 0..100, one decimal
  status: ProgressStatus;
  /** The next milestone not yet due (today counts as not yet due). */
  next: null | {
    seq: number;
    dueOn: string;
    pct: number;
    requiredCents: number;
    stillNeededCents: number;
  };
  /** The most recent milestone already past, if the member fell short of it. */
  missed: null | { seq: number; dueOn: string; shortCents: number };
};

/**
 * @param today ISO date (YYYY-MM-DD) in the group's timezone.
 * @param paused paused members are never flagged as behind.
 */
export function computeProgress(args: {
  targetCents: number | null;
  paidCents: number;
  milestones: Milestone[];
  today: string;
  paused?: boolean;
}): Progress {
  const target = args.targetCents ?? 0;
  const paid = args.paidCents;
  const remaining = Math.max(target - paid, 0);
  const pctPaid = target > 0 ? Math.min(100, Math.floor((paid / target) * 1000) / 10) : 0;
  const ms = [...args.milestones].sort((a, b) => a.seq - b.seq);

  const upcoming = ms.find((m) => m.due_on >= args.today);
  const pastMs = ms.filter((m) => m.due_on < args.today);
  const lastPast = pastMs[pastMs.length - 1];

  const next =
    upcoming && target > 0
      ? {
          seq: upcoming.seq,
          dueOn: upcoming.due_on,
          pct: Number(upcoming.cumulative_pct),
          requiredCents: percentOf(target, Number(upcoming.cumulative_pct)),
          stillNeededCents: Math.max(percentOf(target, Number(upcoming.cumulative_pct)) - paid, 0),
        }
      : null;

  let missed: Progress["missed"] = null;
  if (lastPast && target > 0) {
    const required = percentOf(target, Number(lastPast.cumulative_pct));
    if (paid < required) {
      missed = { seq: lastPast.seq, dueOn: lastPast.due_on, shortCents: required - paid };
    }
  }

  let status: ProgressStatus;
  if (args.targetCents === null) status = "no_target";
  else if (target === 0 || paid >= target) status = "complete";
  else if (args.paused) status = "paused";
  else if (missed) status = "behind";
  else status = "on_track";

  return { targetCents: target, paidCents: paid, remainingCents: remaining, pctPaid, status, next, missed };
}

/** Today's date as YYYY-MM-DD in South Africa. */
export function todayInSA(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * The cycle to show by default: the one running today, else the next one to
 * start, else the most recent one that ended.
 */
export function pickCurrentCycle<T extends { starts_on: string; ends_on: string }>(
  cycles: T[],
  today: string,
): T | null {
  const running = cycles.find((c) => c.starts_on <= today && today <= c.ends_on);
  if (running) return running;
  const upcoming = cycles.filter((c) => c.starts_on > today).sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  if (upcoming[0]) return upcoming[0];
  const past = cycles.filter((c) => c.ends_on < today).sort((a, b) => b.ends_on.localeCompare(a.ends_on));
  return past[0] ?? null;
}

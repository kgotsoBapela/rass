import { test } from "node:test";
import assert from "node:assert/strict";
import { computeProgress, pickCurrentCycle, todayInSA } from "./progress.ts";

const milestones = [
  { seq: 1, due_on: "2027-03-31", cumulative_pct: 50 },
  { seq: 2, due_on: "2027-07-31", cumulative_pct: 75 },
  { seq: 3, due_on: "2027-11-30", cumulative_pct: 100 },
];
const target = 600000; // R6 000

test("before the first milestone: on track, shows what's still needed", () => {
  const p = computeProgress({ targetCents: target, paidCents: 100000, milestones, today: "2027-02-01" });
  assert.equal(p.status, "on_track");
  assert.equal(p.remainingCents, 500000);
  assert.equal(p.next?.seq, 1);
  assert.equal(p.next?.requiredCents, 300000);
  assert.equal(p.next?.stillNeededCents, 200000);
  assert.equal(p.missed, null);
});

test("milestone day itself is not yet missed", () => {
  const p = computeProgress({ targetCents: target, paidCents: 0, milestones, today: "2027-03-31" });
  assert.equal(p.status, "on_track");
  assert.equal(p.next?.seq, 1);
});

test("day after a missed milestone: behind, with the shortfall", () => {
  const p = computeProgress({ targetCents: target, paidCents: 250000, milestones, today: "2027-04-01" });
  assert.equal(p.status, "behind");
  assert.deepEqual(p.missed, { seq: 1, dueOn: "2027-03-31", shortCents: 50000 });
  assert.equal(p.next?.seq, 2);
  assert.equal(p.next?.stillNeededCents, 450000 - 250000);
});

test("catching up clears the behind flag", () => {
  const p = computeProgress({ targetCents: target, paidCents: 300000, milestones, today: "2027-04-01" });
  assert.equal(p.status, "on_track");
});

test("paused members are never flagged behind", () => {
  const p = computeProgress({ targetCents: target, paidCents: 0, milestones, today: "2027-08-15", paused: true });
  assert.equal(p.status, "paused");
  assert.ok(p.missed); // shortfall is still reported for admins
});

test("paying the full target completes it, even early", () => {
  const p = computeProgress({ targetCents: target, paidCents: 600000, milestones, today: "2027-01-10" });
  assert.equal(p.status, "complete");
  assert.equal(p.remainingCents, 0);
  assert.equal(p.pctPaid, 100);
});

test("overpaying caps remaining at zero", () => {
  const p = computeProgress({ targetCents: target, paidCents: 700000, milestones, today: "2027-12-10" });
  assert.equal(p.remainingCents, 0);
  assert.equal(p.status, "complete");
});

test("after the cycle with a shortfall: behind on the last milestone", () => {
  const p = computeProgress({ targetCents: target, paidCents: 500000, milestones, today: "2027-12-01" });
  assert.equal(p.status, "behind");
  assert.equal(p.next, null);
  assert.equal(p.missed?.seq, 3);
  assert.equal(p.missed?.shortCents, 100000);
});

test("no target set yet", () => {
  const p = computeProgress({ targetCents: null, paidCents: 0, milestones, today: "2027-02-01" });
  assert.equal(p.status, "no_target");
  assert.equal(p.next, null);
});

test("pickCurrentCycle prefers running, then upcoming, then latest past", () => {
  const a = { id: "a", starts_on: "2026-01-01", ends_on: "2026-11-30" };
  const b = { id: "b", starts_on: "2027-01-01", ends_on: "2027-11-30" };
  assert.equal(pickCurrentCycle([a, b], "2027-05-01")?.id, "b");
  assert.equal(pickCurrentCycle([a, b], "2026-12-15")?.id, "b");
  assert.equal(pickCurrentCycle([a, b], "2028-01-01")?.id, "b");
  assert.equal(pickCurrentCycle([a], "2026-12-15")?.id, "a");
  assert.equal(pickCurrentCycle([], "2026-12-15"), null);
});

test("todayInSA uses Johannesburg time", () => {
  // 23:30 UTC on 31 Dec is already 1 Jan in South Africa (UTC+2).
  assert.equal(todayInSA(new Date("2026-12-31T23:30:00Z")), "2027-01-01");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRand, parseRandToCents, percentOf } from "./money.ts";

test("parseRandToCents accepts common ways of typing rands", () => {
  assert.equal(parseRandToCents("1500"), 150000);
  assert.equal(parseRandToCents("1 500"), 150000);
  assert.equal(parseRandToCents("R1 500.50"), 150050);
  assert.equal(parseRandToCents("r 200"), 20000);
  assert.equal(parseRandToCents("1500,5"), 150050);
  assert.equal(parseRandToCents("1500,50"), 150050);
  assert.equal(parseRandToCents("1,500.50"), 150050);
  assert.equal(parseRandToCents("1.500,50"), 150050);
  assert.equal(parseRandToCents("1,500"), 150000);
  assert.equal(parseRandToCents("0.01"), 1);
});

test("parseRandToCents rejects bad input", () => {
  for (const bad of ["", "abc", "0", "-50", "12.345", "1e5", "R", "  "]) {
    assert.equal(parseRandToCents(bad), null, `expected null for ${JSON.stringify(bad)}`);
  }
});

test("formatRand uses rands and cents", () => {
  const s = formatRand(123456);
  assert.match(s, /^R/);
  assert.match(s.replace(/[\s ]/g, ""), /1234[,.]56$/);
});

test("percentOf rounds up to the cent", () => {
  assert.equal(percentOf(600000, 50), 300000);
  assert.equal(percentOf(100001, 50), 50001);
  assert.equal(percentOf(100000, 33.33), 33330);
  assert.equal(percentOf(0, 75), 0);
});

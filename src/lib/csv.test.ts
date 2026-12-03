import { test } from "node:test";
import assert from "node:assert/strict";
import { centsToDecimal, csvField, slug, toCsv } from "./csv.ts";

test("centsToDecimal writes plain two-decimal numbers", () => {
  assert.equal(centsToDecimal(0), "0.00");
  assert.equal(centsToDecimal(5), "0.05");
  assert.equal(centsToDecimal(123456), "1234.56");
  assert.equal(centsToDecimal(-150050), "-1500.50");
  assert.equal(centsToDecimal(-7), "-0.07");
});

test("csvField quotes commas, quotes and line breaks", () => {
  assert.equal(csvField("plain"), "plain");
  assert.equal(csvField("a,b"), '"a,b"');
  assert.equal(csvField('say "hi"'), '"say ""hi"""');
  assert.equal(csvField("two\nlines"), '"two\nlines"');
  assert.equal(csvField(null), "");
  assert.equal(csvField(undefined), "");
  assert.equal(csvField(42), "42");
});

test("csvField stops text from running as a spreadsheet formula", () => {
  assert.equal(csvField("=1+1"), "'=1+1");
  assert.equal(csvField("+27 82"), "'+27 82");
  assert.equal(csvField("-note"), "'-note");
  assert.equal(csvField("@SUM(A1)"), "'@SUM(A1)");
  assert.equal(csvField('=HYPERLINK("x","y")'), `"'=HYPERLINK(""x"",""y"")"`);
});

test("negative amounts stay numbers", () => {
  assert.equal(csvField(centsToDecimal(-150050)), "-1500.50");
  assert.equal(csvField("-12"), "-12");
  assert.equal(csvField("-12abc"), "'-12abc");
});

test("toCsv adds a BOM, header and CRLF rows", () => {
  assert.equal(toCsv(["Name", "Amount"], [["Thabo", 10], ["A, B", null]]), "﻿Name,Amount\r\nThabo,10\r\n\"A, B\",\r\n");
});

test("slug makes safe file names", () => {
  assert.equal(slug("Food 2026"), "food-2026");
  assert.equal(slug("  Été / Winter!! "), "ete-winter");
  assert.equal(slug("***"), "export");
});

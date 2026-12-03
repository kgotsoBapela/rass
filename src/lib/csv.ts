// CSV export helpers. Pure functions, unit-tested.

export type Cell = string | number | null | undefined;

/** 123456 -> "1234.56": a plain number spreadsheets can add up. */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * One CSV field. Text that a spreadsheet would run as a formula (starting
 * with = + - @ or a tab/return) gets a leading apostrophe, so a member name or
 * note can't execute anything when the file is opened. Plain numbers such as
 * "-1500.50" are left alone.
 */
export function csvField(value: Cell): string {
  if (value === null || value === undefined) return "";
  let s = typeof value === "number" ? String(value) : value;
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * A whole CSV file: header row plus data rows, CRLF line endings and a
 * byte-order mark so Excel reads accents and the "R" correctly.
 */
export function toCsv(headers: string[], rows: Cell[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(csvField).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

/** A safe download file name: "Food 2026" -> "food-2026". */
export function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "export"
  );
}

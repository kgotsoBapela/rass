// Money helpers. All amounts are whole cents (integers). Currency is ZAR.

const ZAR = new Intl.NumberFormat("en-ZA", {
  style: "currency",
  currency: "ZAR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 123456 -> "R 1 234,56" (South African formatting). */
export function formatRand(cents: number): string {
  return ZAR.format(cents / 100);
}

/**
 * Parse what a person types into a whole number of cents.
 * Accepts "1500", "1 500", "1,500.50", "1500,50", "R1 500.50".
 * Returns null for anything that isn't a positive amount with at most 2 decimals.
 */
export function parseRandToCents(input: string): number | null {
  let s = input.trim().replace(/^R\s*/i, "").replace(/[\s ]/g, "");
  if (!s) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot !== -1 && lastComma !== -1) {
    // Both present: the later one is the decimal separator.
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastComma !== -1) {
    // Only commas: decimal if exactly 1-2 digits follow the single comma.
    const parts = s.split(",");
    s = parts.length === 2 && parts[1].length <= 2 ? `${parts[0]}.${parts[1]}` : parts.join("");
  } else if (lastDot !== -1) {
    // Only dots: one dot is a decimal point ("12.345" is ambiguous, so it's
    // rejected below); several dots must be thousands groups ("1.234.567").
    const parts = s.split(".");
    if (parts.length > 2) {
      if (!parts.slice(1).every((p) => p.length === 3)) return null;
      s = parts.join("");
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0) return null;
  return cents;
}

/** Cents needed to reach `pct` percent of a target, rounded up to the cent. */
export function percentOf(targetCents: number, pct: number): number {
  return Math.ceil((targetCents * Math.round(pct * 100)) / 10000);
}

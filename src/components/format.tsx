export function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Progress bar. The default "heat" fill warms from lavender to sun yellow as it nears 100%. */
export function ProgressBar({ pct, tone = "heat" }: { pct: number; tone?: "heat" | "amber" | "slate" }) {
  const color = { heat: "heat", amber: "bg-amber-500", slate: "bg-slate-400" }[tone];
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-peloton-100"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`bar-grow h-full rounded-full ${color}`} style={{ width: `${clamped}%`, ["--pct" as string]: clamped }} />
    </div>
  );
}

const STATUS = {
  complete: { label: "Target reached", cls: "bg-green-100 text-green-900" },
  on_track: { label: "On track", cls: "bg-peloton-100 text-peloton-800" },
  behind: { label: "Behind", cls: "bg-amber-100 text-amber-900" },
  paused: { label: "Paused", cls: "bg-slate-100 text-slate-600" },
  no_target: { label: "No target", cls: "bg-slate-100 text-slate-600" },
} as const;

export function StatusPill({ status }: { status: keyof typeof STATUS }) {
  const s = STATUS[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

export function ReceiptLink({ path, label = "View proof" }: { path: string | null; label?: string }) {
  if (!path) return null;
  return (
    <a
      href={`/receipt?path=${encodeURIComponent(path)}`}
      target="_blank"
      rel="noopener"
      className="text-xs font-medium text-peloton-800 hover:underline"
    >
      {label}
    </a>
  );
}

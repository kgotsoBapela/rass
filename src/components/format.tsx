export function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ProgressBar({ pct, tone = "emerald" }: { pct: number; tone?: "emerald" | "amber" | "slate" }) {
  const color = { emerald: "bg-emerald-600", amber: "bg-amber-500", slate: "bg-slate-400" }[tone];
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`h-full rounded-full ${color}`} style={{ width: `${clamped}%` }} />
    </div>
  );
}

const STATUS = {
  complete: { label: "Target reached", cls: "bg-emerald-50 text-emerald-800" },
  on_track: { label: "On track", cls: "bg-emerald-50 text-emerald-800" },
  behind: { label: "Behind", cls: "bg-amber-50 text-amber-800" },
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
      className="text-xs font-medium text-emerald-800 hover:underline"
    >
      {label}
    </a>
  );
}

"use client";

/** Print / save-as-PDF and CSV download buttons, hidden on the printout. */
export function ReportTools({ csvHref }: { csvHref: string }) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center justify-center rounded-lg bg-peloton-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-peloton-800"
      >
        Print or save as PDF
      </button>
      <a
        href={csvHref}
        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
      >
        Download CSV
      </a>
    </div>
  );
}

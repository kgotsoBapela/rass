import type { ComponentProps, ReactNode } from "react";
import { Logo } from "./logo";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-peloton-100 bg-paper p-5 shadow-[0_1px_0_rgb(27_31_56/0.05)] ${className}`}>
      {children}
    </div>
  );
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
      {children}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={`block w-full rounded-xl border border-peloton-200 bg-white px-3 py-2.5 text-base text-ink outline-none focus:border-peloton-600 focus:ring-2 focus:ring-peloton-600/25 ${props.className ?? ""}`}
    />
  );
}

export function Select(props: ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={`block w-full rounded-xl border border-peloton-200 bg-white px-3 py-2.5 text-base text-ink outline-none focus:border-peloton-600 focus:ring-2 focus:ring-peloton-600/25 ${props.className ?? ""}`}
    />
  );
}

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: "primary" | "secondary" }) {
  const styles =
    variant === "primary"
      ? "bg-ink text-paper hover:bg-peloton-800 disabled:bg-ink/50"
      : "border border-peloton-200 bg-paper text-ink hover:bg-peloton-50 disabled:opacity-60";
  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition-[background-color,transform] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${styles} ${className}`}
    />
  );
}

export function FormMessage({ state }: { state: { error?: string; ok?: string } | null }) {
  if (!state) return null;
  if (state.error)
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="rounded-lg bg-peloton-50 px-3 py-2 text-sm text-peloton-800">
        {state.ok}
      </p>
    );
  return null;
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-fog px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo className="h-28 w-auto" priority />
        </div>
        <Card>
          <h1 className="font-display text-2xl font-extrabold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </Card>
      </div>
    </main>
  );
}

export type FormState = { error?: string; ok?: string } | null;

import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { getCurrentMember } from "@/lib/auth";
import { signOut } from "../(auth)/actions";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Link
            href="/"
            aria-label="RASS-DC home"
            className="-my-1 shrink-0 rounded-lg transition-transform hover:-rotate-3 motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 active:scale-95"
          >
            <Logo className="h-11 w-auto" priority />
          </Link>
          <Suspense fallback={<span className="h-5 w-24 animate-pulse rounded bg-slate-100" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 print:max-w-none print:p-0">{children}</main>
    </div>
  );
}

async function UserNav() {
  const me = await getCurrentMember();
  return (
    <nav className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm">
      <Link href="/" className="font-medium text-slate-700 hover:text-slate-900">
        Home
      </Link>
      <Link href="/payments" className="font-medium text-slate-700 hover:text-slate-900">
        Payments
      </Link>
      <Link href="/expenses" className="font-medium text-slate-700 hover:text-slate-900">
        Expenses
      </Link>
      <Link href="/reports" className="font-medium text-slate-700 hover:text-slate-900">
        Reports
      </Link>
      {me.role === "admin" && (
        <>
          <Link href="/members" className="font-medium text-slate-700 hover:text-slate-900">
            Members
          </Link>
          <Link href="/cycles" className="font-medium text-slate-700 hover:text-slate-900">
            Cycles
          </Link>
        </>
      )}
      <form action={signOut}>
        <button type="submit" className="font-medium text-slate-500 hover:text-slate-900">
          Sign out
        </button>
      </form>
    </nav>
  );
}

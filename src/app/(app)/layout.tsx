import Link from "next/link";
import { Suspense } from "react";
import { getCurrentMember } from "@/lib/auth";
import { signOut } from "../(auth)/actions";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="text-lg font-bold tracking-tight text-emerald-800">
            RASS-DC
          </Link>
          <Suspense fallback={<span className="h-5 w-24 animate-pulse rounded bg-slate-100" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}

async function UserNav() {
  const me = await getCurrentMember();
  return (
    <nav className="flex items-center gap-4 text-sm">
      <Link href="/" className="font-medium text-slate-700 hover:text-slate-900">
        Home
      </Link>
      {me.role === "admin" && (
        <Link href="/members" className="font-medium text-slate-700 hover:text-slate-900">
          Members
        </Link>
      )}
      <form action={signOut}>
        <button type="submit" className="font-medium text-slate-500 hover:text-slate-900">
          Sign out
        </button>
      </form>
    </nav>
  );
}

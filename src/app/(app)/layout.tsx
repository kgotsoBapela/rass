import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { getCurrentMember } from "@/lib/auth";
import { NavLinks } from "./nav-links";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-peloton-100 bg-paper print:hidden">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 pt-3 pb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:py-3">
          <Link
            href="/"
            aria-label="RASS-DC home"
            className="w-fit shrink-0 rounded-lg transition-transform hover:-rotate-3 motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-700 active:scale-95"
          >
            <Logo className="h-11 w-auto" priority />
          </Link>
          <Suspense fallback={<span className="h-10 w-64 animate-pulse rounded-full bg-peloton-100" />}>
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
  return <NavLinks isAdmin={me.role === "admin"} />;
}

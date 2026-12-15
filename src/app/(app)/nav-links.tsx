"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "../(auth)/actions";

const RIDER_LINKS = [
  { href: "/", label: "Home" },
  { href: "/races", label: "Races" },
  { href: "/payments", label: "Payments" },
  { href: "/expenses", label: "Expenses" },
  { href: "/reports", label: "Reports" },
];
const ADMIN_LINKS = [
  { href: "/members", label: "Members" },
  { href: "/cycles", label: "Cycles" },
];

/**
 * Main navigation. One row of pills that scrolls sideways on a phone, so every
 * section stays one tap away; the current section is filled in ink.
 */
export function NavLinks({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const links = isAdmin ? [...RIDER_LINKS, ...ADMIN_LINKS] : RIDER_LINKS;
  const isCurrent = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <nav aria-label="Main" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max items-center gap-1 text-sm">
        {links.map((l) => {
          const current = isCurrent(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-10 items-center rounded-full px-3.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-600 ${
                  current ? "bg-ink text-paper" : "text-peloton-800 hover:bg-peloton-100"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
        <li className="ml-1 border-l border-peloton-200 pl-1">
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center rounded-full px-3.5 font-medium text-peloton-600 transition-colors hover:bg-peloton-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-600"
            >
              Sign out
            </button>
          </form>
        </li>
      </ul>
    </nav>
  );
}

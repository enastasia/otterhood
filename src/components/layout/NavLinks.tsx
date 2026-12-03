"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/events", label: "Події" },
  { href: "/communities", label: "Спільноти" },
  { href: "/#how", label: "Як це працює" },
];

export function NavLinks({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const links = isAdmin
    ? [...LINKS, { href: "/admin", label: "Адміністрування" }]
    : LINKS;
  return (
    <nav aria-label="Головне меню" className="flex grow flex-wrap gap-6">
      {links.map((l) => {
        const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "font-semibold decoration-2 underline-offset-[6px] hover:underline",
              active && "underline",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

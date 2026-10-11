"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  {
    href: "/accounts",
    label: "Accounts Center",
    exact: true,
  },
  {
    href: "/accounts/personal-details",
    label: "Personal details",
  },
  {
    href: "/accounts/password-and-security",
    label: "Password and security",
  },
  {
    href: "/accounts/sessions",
    label: "Where you're logged in",
  },
  {
    href: "/accounts/account",
    label: "Account ownership",
  },
  {
    href: "/settings",
    label: "Settings and activity",
  },
];

export function AccountsNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {links.map((link) => {
        const active = link.exact
          ? pathname === link.href
          : pathname.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={[
              "rounded-lg px-3 py-2.5 text-[15px] transition-colors",
              active
                ? "bg-[var(--ig-row-hover)] font-semibold text-[var(--ig-text)]"
                : "text-[var(--ig-muted)] hover:bg-[var(--ig-row-hover)] hover:text-[var(--ig-text)]",
            ].join(" ")}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

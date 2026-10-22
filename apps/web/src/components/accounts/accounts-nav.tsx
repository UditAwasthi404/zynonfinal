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
    <nav className="flex flex-col gap-0.5">
      {links.map((link) => {
        const active = link.exact
          ? pathname === link.href
          : pathname.startsWith(link.href);

        return (
          <Link
            key={link.href}
            href={link.href}
            className={[
              "rounded-full px-3 py-2 text-sm transition-colors",
              active
                ? "bg-[var(--z-accent-soft)] font-medium text-[var(--z-accent-text)]"
                : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
            ].join(" ")}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

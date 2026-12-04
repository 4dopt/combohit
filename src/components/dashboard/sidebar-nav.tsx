"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  Database,
  GitBranch,
  LayoutDashboard,
  Mail,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Counts {
  apps: number;
  dbs: number;
  mailboxes: number;
}

export function SidebarNav({
  showAdminLink = false,
  counts,
}: {
  showAdminLink?: boolean;
  counts: Counts;
}) {
  const pathname = usePathname();

  const items = [
    {
      href: "/dashboard",
      label: "Overview",
      icon: LayoutDashboard,
      exact: true,
      badge: null,
    },
    {
      href: "/dashboard/apps",
      label: "Deployments",
      icon: GitBranch,
      exact: false,
      badge: counts.apps,
    },
    {
      href: "/dashboard/databases",
      label: "Databases",
      icon: Database,
      exact: false,
      badge: counts.dbs,
    },
    {
      href: "/dashboard/email",
      label: "Domains & Email",
      icon: Mail,
      exact: false,
      badge: counts.mailboxes,
    },
    {
      href: "/dashboard/billing",
      label: "Billing & Plans",
      icon: CreditCard,
      exact: false,
      badge: null,
    },
    {
      href: "/dashboard/settings",
      label: "Settings",
      icon: Settings,
      exact: false,
      badge: null,
    },
  ];

  return (
    <nav className="space-y-6 px-3 py-4">
      <div className="space-y-0.5">
        <p className="px-2.5 pb-2 text-[11px] font-medium uppercase tracking-widest text-zinc-400">
          Infrastructure
        </p>
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium transition-all",
                active
                  ? "bg-zinc-950 text-white shadow-2xs"
                  : "text-zinc-600 hover:bg-zinc-100/90 hover:text-zinc-950"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    active
                      ? "text-teal-400"
                      : "text-zinc-400 group-hover:text-zinc-800"
                  )}
                />
                <span>{item.label}</span>
              </span>

              {item.badge !== null && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums",
                    active
                      ? "bg-zinc-800 text-zinc-200"
                      : "bg-zinc-100 text-zinc-500 group-hover:bg-zinc-200/70 group-hover:text-zinc-800"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      {showAdminLink && (
        <div className="space-y-0.5">
          <p className="px-2.5 pb-2 text-[11px] font-medium uppercase tracking-widest text-zinc-400">
            Agency Operations
          </p>
          <Link
            href="/admin"
            className={cn(
              "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-all",
              pathname.startsWith("/admin")
                ? "bg-zinc-950 text-white"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
            )}
          >
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Super-Admin Console</span>
          </Link>
        </div>
      )}
    </nav>
  );
}

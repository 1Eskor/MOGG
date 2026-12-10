"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Flame,
  Gamepad2,
  LayoutDashboard,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types/database";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  staffOnly?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  {
    label: "Main Arcade",
    href: "/",
    icon: Gamepad2,
  },
  {
    label: "Waiting Room",
    href: "/waiting-room",
    icon: Flame,
    badge: "Vote",
  },
  {
    label: "Creator Studio",
    href: "/studio",
    icon: Sparkles,
  },
  {
    label: "Creator Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Collaborations",
    href: "/collabs",
    icon: Trophy,
  },
  {
    label: "Creators",
    href: "/creators",
    icon: Users,
  },
  {
    label: "Administration",
    href: "/admin",
    icon: ShieldCheck,
    staffOnly: true,
  },
];

export function SidebarNav({
  userRole,
  occupiedSlots,
  maxSlots,
}: {
  userRole?: UserRole | null;
  occupiedSlots: number;
  maxSlots: number;
}) {
  const pathname = usePathname();
  const isStaff = userRole === "moderator" || userRole === "admin";

  return (
    <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-arcade-border/80 bg-arcade-surface/85 p-4 backdrop-blur-xl lg:flex">
      <div className="space-y-6">
        {/* Brand Header */}
        <Link href="/" className="flex items-center gap-3 px-2 py-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-arcade-cta shadow-neon">
            <Gamepad2 className="h-5 w-5 text-white" />
          </div>
          <div>
            <span className="block text-base font-extrabold tracking-tight text-white">
              MOGG <span className="text-fuchsia-400">AI</span>
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-widest text-arcade-muted">
              Crowdsourced Arcade
            </span>
          </div>
        </Link>

        {/* Primary 5-Area Navigation */}
        <nav className="space-y-1.5" aria-label="Primary Platform Navigation">
          {PRIMARY_NAV.filter((item) => !item.staffOnly || isStaff).map(
            (item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                    isActive
                      ? "bg-arcade-cta text-white shadow-neon"
                      : "text-arcade-muted hover:bg-arcade-elevated hover:text-white"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={cn(
                        "h-4 w-4 transition-colors",
                        isActive
                          ? "text-white"
                          : "text-arcade-muted group-hover:text-violet-300"
                      )}
                    />
                    {item.label}
                  </span>
                  {item.badge && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-fuchsia-500/15 text-fuchsia-300"
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            }
          )}
        </nav>

        {/* Live Platform Slot Scarcity Meter */}
        <div className="rounded-2xl border border-arcade-border bg-arcade-bg/70 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-violet-200">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              Main Platform Slots
            </span>
            <span className="font-mono font-bold text-white">
              {occupiedSlots}/{maxSlots}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-arcade-elevated">
            <div
              className="h-full rounded-full bg-arcade-cta transition-all"
              style={{
                width: `${Math.min(
                  100,
                  maxSlots > 0 ? Math.round((occupiedSlots / maxSlots) * 100) : 0
                )}%`,
              }}
            />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-arcade-muted">
            Only top-voted &amp; editorially selected Waiting Room games earn an
            active arcade slot.
          </p>
        </div>
      </div>

      {/* Bottom Creator Call-To-Action Card (Replaces casino reward chest) */}
      <div className="rounded-2xl border border-fuchsia-500/30 bg-gradient-to-br from-violet-950/80 via-arcade-elevated to-fuchsia-950/60 p-4 shadow-neon">
        <p className="text-xs font-bold uppercase tracking-wider text-fuchsia-300">
          Compete for a Slot
        </p>
        <p className="mt-1 text-sm font-semibold text-white">
          Build something absurd &amp; original.
        </p>
        <p className="mt-1 text-xs text-arcade-muted">
          Submit AI video games, Phaser simulations, or hybrid experiences.
        </p>
        <Link
          href="/studio"
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-arcade-cta px-3 py-2 text-xs font-bold text-white shadow-neon transition hover:opacity-95"
        >
          <PlusCircle className="h-4 w-4" />
          Submit a Game
        </Link>
      </div>
    </aside>
  );
}

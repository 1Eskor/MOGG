import Link from "next/link";
import {
  Bell,
  Award,
  LogOut,
  Plus,
  Search,
  Settings,
  User,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth.actions";
import { formatCompactNumber } from "@/lib/utils";
import type { AuthenticatedSession } from "@/services/auth.service";

export function TopBar({
  session,
  defaultSearch = "",
}: {
  session: AuthenticatedSession | null;
  defaultSearch?: string;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-arcade-border/80 bg-arcade-bg/80 px-4 py-3 backdrop-blur-xl md:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        {/* Mobile Brand + Search Form */}
        <div className="flex flex-1 items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl bg-arcade-cta px-2.5 py-1.5 text-xs font-extrabold tracking-tight text-white lg:hidden"
          >
            MOGG AI
          </Link>

          <form
            action="/"
            method="GET"
            className="relative w-full max-w-md"
            role="search"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-arcade-muted" />
            <input
              type="search"
              name="q"
              defaultValue={defaultSearch}
              placeholder="Search featured games, creators, or genres..."
              className="w-full rounded-xl border border-arcade-border bg-arcade-surface/90 py-2 pl-10 pr-4 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </form>
        </div>

        {/* Mobile Quick Links */}
        <nav className="hidden items-center gap-3 text-xs font-medium text-arcade-muted sm:flex lg:hidden">
          <Link href="/waiting-room" className="hover:text-white">
            Waiting Room
          </Link>
          <Link href="/studio" className="hover:text-white">
            Studio
          </Link>
          <Link href="/dashboard" className="hover:text-white">
            Dashboard
          </Link>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/studio"
            className="hidden items-center gap-1.5 rounded-xl bg-arcade-cta px-3.5 py-2 text-xs font-bold text-white shadow-neon transition hover:opacity-95 sm:inline-flex"
          >
            <Plus className="h-4 w-4" />
            Submit Game
          </Link>

          {session ? (
            <>
              {/* Non-Monetary Reputation & Arcade Points Pill */}
              <Link
                href="/dashboard"
                title="Free-to-play non-monetary Creator Reputation & Arcade Points"
                className="hidden items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-950/40 px-3 py-1.5 text-xs font-semibold text-violet-200 md:inline-flex"
              >
                <Award className="h-3.5 w-3.5 text-fuchsia-400" />
                <span>
                  {formatCompactNumber(
                    session.creatorProfile?.reputation_score ?? 0
                  )}{" "}
                  Rep
                </span>
                <span className="text-arcade-muted">·</span>
                <span className="text-cyan-300">
                  {formatCompactNumber(session.user.arcade_points)} pts
                </span>
              </Link>

              {/* Notifications Link */}
              <Link
                href="/dashboard#notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-arcade-border bg-arcade-surface text-arcade-muted transition hover:border-violet-500/50 hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {session.unreadNotifications > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-fuchsia-500 px-1 text-[10px] font-bold text-white">
                    {session.unreadNotifications}
                  </span>
                )}
              </Link>

              {/* Profile Pill */}
              <div className="flex items-center gap-2 rounded-xl border border-arcade-border bg-arcade-surface/90 p-1 pl-2.5">
                <Link
                  href={`/creators/${
                    session.creatorProfile?.handle ?? session.user.username
                  }`}
                  className="flex items-center gap-2 text-left"
                >
                  <div className="hidden sm:block">
                    <p className="max-w-[120px] truncate text-xs font-bold text-white">
                      {session.user.display_name}
                    </p>
                    <p className="text-[10px] font-medium capitalize text-violet-300">
                      {session.user.role}
                    </p>
                  </div>
                  {session.user.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={session.user.avatar_url}
                      alt={session.user.display_name}
                      className="h-7 w-7 rounded-lg object-cover"
                    />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600/30 text-violet-200">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </Link>

                <Link
                  href="/settings/profile"
                  title="Edit Profile"
                  className="rounded-lg p-1.5 text-arcade-muted transition hover:bg-arcade-elevated hover:text-white"
                >
                  <Settings className="h-3.5 w-3.5" />
                </Link>

                <form action={signOutAction}>
                  <button
                    type="submit"
                    title="Sign Out"
                    className="rounded-lg p-1.5 text-arcade-muted transition hover:bg-red-500/15 hover:text-red-300"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-xl border border-arcade-border bg-arcade-surface px-3.5 py-2 text-xs font-semibold text-white transition hover:border-violet-500/60"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                Join Free
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

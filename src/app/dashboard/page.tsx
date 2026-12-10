import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Award,
  BarChart3,
  Clock,
  ExternalLink,
  Gamepad2,
  LayoutDashboard,
  Link2,
  Percent,
  PlusCircle,
  ThumbsUp,
  Trophy,
  Users,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatCompactNumber, formatDurationSeconds } from "@/lib/utils";
import { getCreatorAnalyticsDashboard } from "@/services/analytics.service";
import { getCurrentSessionUser } from "@/services/auth.service";
import { resolveReputationTier } from "@/services/profiles.service";
import { NotificationsListClient } from "@/components/dashboard/NotificationsListClient";

export default async function CreatorDashboardPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-8 text-center">
        <h1 className="text-xl font-extrabold text-white">
          Creator Dashboard Requires Supabase Connection
        </h1>
        <p className="mt-2 text-xs text-arcade-muted">
          Configure <code>.env.local</code> and sign in to view your real-time
          creator metrics, reputation, and notifications.
        </p>
      </div>
    );
  }

  const session = await getCurrentSessionUser();
  if (!session) {
    redirect("/login?next=/dashboard");
  }

  const supabase = await createSupabaseServerClient();
  const [analytics, { data: notifications }] = await Promise.all([
    getCreatorAnalyticsDashboard(session.user.id),
    supabase
      ? supabase
          .from("notifications")
          .select("id, category, title, body, action_url, created_at, read_at")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false })
          .limit(15)
      : Promise.resolve({ data: [] }),
  ]);

  const profile = session.creatorProfile;
  const repScore = profile?.reputation_score ?? 0;
  const tier = resolveReputationTier(repScore);
  const handle = profile?.handle ?? session.user.username;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-400">
            Creator Analytics &amp; Non-Monetary Rewards
          </span>
          <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-black text-white">
            <LayoutDashboard className="h-7 w-7 text-violet-400" />
            Welcome, {session.user.display_name}
          </h1>
          <p className="mt-1 text-xs text-arcade-muted">
            Authoritative gameplay sessions, Waiting Room votes, approval rate,
            referral traffic, and free-to-play reputation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/creators/${handle}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-border bg-arcade-surface px-4 py-2.5 text-xs font-bold text-white hover:border-violet-500"
          >
            Public Profile
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/studio/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-arcade-cta px-4 py-2.5 text-xs font-extrabold text-white shadow-neon"
          >
            <PlusCircle className="h-4 w-4" />
            New Submission
          </Link>
        </div>
      </div>

      {/* 8-Card Comprehensive Creator Analytics KPI Grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Total Game Plays</span>
            <Gamepad2 className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {formatCompactNumber(analytics.totalPlays)}
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            Across {analytics.perGameBreakdown.length} game(s)
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Unique Players</span>
            <Users className="h-4 w-4 text-violet-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {formatCompactNumber(analytics.uniquePlayers)}
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            Distinct authenticated &amp; guest runs
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Avg Session Duration</span>
            <Clock className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-emerald-300">
            {formatDurationSeconds(analytics.avgSessionDurationSeconds)}
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            Measured via runtime heartbeats
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Community Votes</span>
            <ThumbsUp className="h-4 w-4 text-fuchsia-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {formatCompactNumber(analytics.totalVotes)}
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            Verified active upvotes
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Approval Rate</span>
            <Percent className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-white">
            {analytics.approvalRatePct}%
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            {analytics.approvedSubmissions} / {analytics.totalSubmissions}{" "}
            submitted
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Featured Placements</span>
            <Trophy className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-amber-300">
            {analytics.featuredPlacements}
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            Main Platform slot awards
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Referral Traffic</span>
            <Link2 className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-cyan-300">
            {formatCompactNumber(analytics.referralClicks)}
          </p>
          <p className="mt-1 text-[11px] text-arcade-muted">
            {formatCompactNumber(analytics.referralPlays)} attributed plays
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
          <div className="flex items-center justify-between text-xs text-arcade-muted">
            <span>Reputation &amp; Points</span>
            <Award className="h-4 w-4 text-fuchsia-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-black text-fuchsia-300">
            {formatCompactNumber(repScore)}
          </p>
          <span
            className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${tier.accentClass}`}
          >
            {tier.label} · {formatCompactNumber(session.user.arcade_points)} pts
          </span>
        </div>
      </div>

      {/* Per-Game Performance Table */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
          <BarChart3 className="h-5 w-5 text-cyan-400" />
          Per-Game Performance Breakdown
        </h2>

        {analytics.perGameBreakdown.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-arcade-border bg-arcade-elevated/60 uppercase text-arcade-muted">
                <tr>
                  <th className="px-4 py-3">Game</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Plays</th>
                  <th className="px-4 py-3">Votes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-arcade-border/60">
                {analytics.perGameBreakdown.map((g) => (
                  <tr key={g.gameId}>
                    <td className="px-4 py-3 font-bold text-white">
                      <Link
                        href={`/games/${g.slug}`}
                        className="hover:text-fuchsia-300"
                      >
                        {g.title}
                      </Link>
                      {g.isStaffPick && (
                        <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                          STAFF PICK
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] uppercase text-arcade-muted">
                      {g.gameType.replace("_", " ")}
                    </td>
                    <td className="px-4 py-3 font-mono uppercase text-violet-200">
                      {g.status}
                    </td>
                    <td className="px-4 py-3 font-mono text-white">
                      {g.plays}
                    </td>
                    <td className="px-4 py-3 font-mono text-fuchsia-300">
                      {g.votes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-8 text-center text-xs text-arcade-muted">
            Submit your first game in Creator Studio to see live per-game play,
            vote, and referral analytics here.
          </div>
        )}
      </section>

      {/* Interactive Notifications */}
      <NotificationsListClient
        notifications={
          (notifications ?? []) as Array<{
            id: string;
            category: string;
            title: string;
            body: string;
            action_url: string | null;
            read_at: string | null;
            created_at: string;
          }>
        }
      />
    </div>
  );
}

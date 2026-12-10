import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface CreatorAnalyticsSummary {
  totalPlays: number;
  uniquePlayers: number;
  avgSessionDurationSeconds: number;
  totalVotes: number;
  totalSubmissions: number;
  approvedSubmissions: number;
  approvalRatePct: number;
  featuredPlacements: number;
  referralClicks: number;
  referralPlays: number;
  perGameBreakdown: Array<{
    gameId: string;
    slug: string;
    title: string;
    status: string;
    gameType: string;
    plays: number;
    votes: number;
    avgSessionSeconds: number;
    isStaffPick: boolean;
  }>;
}

export function calculateApprovalRate(
  approvedCount: number,
  submittedCount: number
): number {
  if (submittedCount <= 0) return 0;
  return Number(
    Math.min(100, (Math.max(0, approvedCount) / submittedCount) * 100).toFixed(1)
  );
}

export function calculateAverageSessionDuration(
  totalSeconds: number,
  sessionCount: number
): number {
  if (sessionCount <= 0) return 0;
  return Math.max(0, Math.round(totalSeconds / sessionCount));
}

export async function getCreatorAnalyticsDashboard(
  creatorId: string
): Promise<CreatorAnalyticsSummary> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      totalPlays: 0,
      uniquePlayers: 0,
      avgSessionDurationSeconds: 0,
      totalVotes: 0,
      totalSubmissions: 0,
      approvedSubmissions: 0,
      approvalRatePct: 0,
      featuredPlacements: 0,
      referralClicks: 0,
      referralPlays: 0,
      perGameBreakdown: [],
    };
  }

  const [{ data: gamesRows }, { data: subRows }, { data: profileRow }] =
    await Promise.all([
      supabase
        .from("games")
        .select(
          "id, slug, title, status, game_type, total_plays, total_votes, avg_session_seconds, is_staff_pick"
        )
        .eq("creator_id", creatorId)
        .order("total_plays", { ascending: false }),
      supabase
        .from("game_submissions")
        .select("id, state")
        .eq("creator_id", creatorId)
        .neq("state", "DRAFT"),
      supabase
        .from("creator_profiles")
        .select("featured_placements")
        .eq("user_id", creatorId)
        .maybeSingle(),
    ]);

  const games = gamesRows ?? [];
  const gameIds = games.map((g: { id: string }) => g.id);

  let uniquePlayers = 0;
  let totalDurationSeconds = 0;
  let sessionCount = 0;
  let referralClicks = 0;
  let referralPlays = 0;

  if (gameIds.length > 0) {
    const admin = createSupabaseAdminClient();
    const db = admin ?? supabase;

    const [{ data: sessions }, { data: campaigns }] = await Promise.all([
      db
        .from("game_sessions")
        .select("player_id, visitor_hash, duration_seconds")
        .in("game_id", gameIds)
        .limit(5000),
      db
        .from("campaigns")
        .select("id, referrals(clicks_count, play_sessions_count)")
        .in("game_id", gameIds),
    ]);

    const playerSet = new Set<string>();
    for (const s of sessions ?? []) {
      sessionCount += 1;
      totalDurationSeconds += Number(s.duration_seconds ?? 0);
      const key = s.player_id ?? s.visitor_hash;
      if (key) playerSet.add(String(key));
    }
    uniquePlayers = playerSet.size;

    for (const c of campaigns ?? []) {
      const refs = Array.isArray(c.referrals) ? c.referrals : [];
      for (const r of refs as Array<{
        clicks_count?: number;
        play_sessions_count?: number;
      }>) {
        referralClicks += Number(r.clicks_count ?? 0);
        referralPlays += Number(r.play_sessions_count ?? 0);
      }
    }
  }

  const totalPlays = games.reduce(
    (sum: number, g: { total_plays?: number }) =>
      sum + Number(g.total_plays ?? 0),
    0
  );
  const totalVotes = games.reduce(
    (sum: number, g: { total_votes?: number }) =>
      sum + Number(g.total_votes ?? 0),
    0
  );

  const submittedList = subRows ?? [];
  const approvedSubmissions = submittedList.filter((s: { state: string }) =>
    ["APPROVED", "FEATURED", "ARCHIVED"].includes(s.state)
  ).length;

  return {
    totalPlays,
    uniquePlayers,
    avgSessionDurationSeconds: calculateAverageSessionDuration(
      totalDurationSeconds,
      sessionCount
    ),
    totalVotes,
    totalSubmissions: submittedList.length,
    approvedSubmissions,
    approvalRatePct: calculateApprovalRate(
      approvedSubmissions,
      submittedList.length
    ),
    featuredPlacements: Number(profileRow?.featured_placements ?? 0),
    referralClicks,
    referralPlays,
    perGameBreakdown: games.map((g: Record<string, unknown>) => ({
      gameId: String(g.id),
      slug: String(g.slug),
      title: String(g.title),
      status: String(g.status),
      gameType: String(g.game_type),
      plays: Number(g.total_plays ?? 0),
      votes: Number(g.total_votes ?? 0),
      avgSessionSeconds: Number(g.avg_session_seconds ?? 0),
      isStaffPick: Boolean(g.is_staff_pick),
    })),
  };
}

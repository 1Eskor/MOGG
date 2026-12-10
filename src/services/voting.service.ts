import { createHash } from "crypto";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { GameType, SubmissionState } from "@/types/database";

export type WaitingRoomTab =
  | "ranked"
  | "trending"
  | "promising"
  | "staff"
  | "recent";

export interface SelectionWeights {
  community_votes: number;
  demo_engagement: number;
  technical_originality: number;
  editorial_review: number;
}

export interface VotingConfig {
  default_voting_period_days: number;
  max_votes_per_hour_per_user: number;
  max_votes_per_hour_per_ip: number;
  new_account_flag_hours: number;
}

export const DEFAULT_SELECTION_WEIGHTS: SelectionWeights = {
  community_votes: 0.3,
  demo_engagement: 0.25,
  technical_originality: 0.25,
  editorial_review: 0.2,
};

export const DEFAULT_VOTING_CONFIG: VotingConfig = {
  default_voting_period_days: 14,
  max_votes_per_hour_per_user: 20,
  max_votes_per_hour_per_ip: 35,
  new_account_flag_hours: 24,
};

export interface WaitingRoomSubmissionItem {
  submissionId: string;
  gameId: string;
  versionId: string;
  slug: string;
  title: string;
  shortDescription: string;
  category: string;
  gameType: GameType;
  state: SubmissionState;
  voteCount: number;
  trending48hVotes: number;
  compositeRankScore: number;
  promisingScore: number;
  totalPlays: number;
  avgSessionSeconds: number;
  isStaffPick: boolean;
  submittedAt: string | null;
  votingEndsAt: string | null;
  thumbnailUrl: string | null;
  previewVideoUrl: string | null;
  creatorId: string;
  creatorHandle: string;
  creatorDisplayName: string;
  viewerHasVoted: boolean;
  isOwnSubmission: boolean;
  rank: number;
}

export interface RisingCreatorItem {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  reputationScore: number;
  activeWaitingSubmissions: number;
  recentVotes48h: number;
}

/**
 * Time-decayed "Most Promising" formula: rewards strong demo engagement and
 * early vote momentum relative to submission age (in hours).
 */
export function calculateMostPromisingScore(params: {
  voteCount: number;
  trending48hVotes: number;
  totalPlays: number;
  avgSessionSeconds: number;
  ageHours: number;
}): number {
  const safeAge = Math.max(2, params.ageHours);
  const engagementSignal =
    params.voteCount * 2.0 +
    params.trending48hVotes * 3.0 +
    params.totalPlays * 0.6 +
    Math.min(params.avgSessionSeconds, 600) * 0.08;

  const gravity = Math.pow(safeAge + 6, 1.25);
  return Number(((engagementSignal / gravity) * 100).toFixed(4));
}

/**
 * Multi-signal selection score so large external audiences cannot monopolize
 * promotion with raw votes alone. All normalized inputs are expected on [0, 100].
 */
export function calculateCompositeSelectionScore(params: {
  normalizedVotes: number;
  normalizedEngagement: number;
  technicalOriginalityScore: number; // 0..100
  editorialScore: number; // 0..100
  weights?: SelectionWeights;
}): number {
  const w = params.weights ?? DEFAULT_SELECTION_WEIGHTS;
  const clamp = (n: number) => Math.max(0, Math.min(100, n));

  const score =
    clamp(params.normalizedVotes) * w.community_votes +
    clamp(params.normalizedEngagement) * w.demo_engagement +
    clamp(params.technicalOriginalityScore) * w.technical_originality +
    clamp(params.editorialScore) * w.editorial_review;

  return Number(score.toFixed(4));
}

export function evaluateVoteRisk(params: {
  userVotesLastHour: number;
  ipVotesLastHour: number;
  sameIpVotesOnSubmission: number;
  accountAgeHours: number;
  config?: VotingConfig;
}): {
  allowed: boolean;
  status: "active" | "flagged";
  weight: number;
  reason?: string;
} {
  const cfg = params.config ?? DEFAULT_VOTING_CONFIG;

  if (params.userVotesLastHour >= cfg.max_votes_per_hour_per_user) {
    return {
      allowed: false,
      status: "flagged",
      weight: 0,
      reason: `Hourly voting rate limit reached (${cfg.max_votes_per_hour_per_user}/hr). Please wait before voting again.`,
    };
  }

  if (params.ipVotesLastHour >= cfg.max_votes_per_hour_per_ip) {
    return {
      allowed: false,
      status: "flagged",
      weight: 0,
      reason: "Too many votes from this network in the last hour.",
    };
  }

  // Anti-sybil control: brand new account voting from an IP that already voted on this exact submission
  if (
    params.accountAgeHours < cfg.new_account_flag_hours &&
    params.sameIpVotesOnSubmission >= 1
  ) {
    return {
      allowed: true,
      status: "flagged",
      weight: 0,
      reason:
        "Flagged for moderation review: new account voting from a network that already upvoted this submission.",
    };
  }

  // Slightly dampened weight for brand-new accounts (<24h) until aged
  const weight = params.accountAgeHours < cfg.new_account_flag_hours ? 0.5 : 1.0;
  return {
    allowed: true,
    status: "active",
    weight,
  };
}

export function hashIdentifier(raw: string): string {
  return createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

export function sortWaitingRoomItems(
  items: WaitingRoomSubmissionItem[],
  tab: WaitingRoomTab
): WaitingRoomSubmissionItem[] {
  let list = [...items];
  if (tab === "staff") {
    list = list.filter((i) => i.isStaffPick);
  }

  list.sort((a, b) => {
    switch (tab) {
      case "trending":
        return (
          b.trending48hVotes - a.trending48hVotes ||
          b.voteCount - a.voteCount
        );
      case "promising":
        return (
          b.promisingScore - a.promisingScore ||
          b.trending48hVotes - a.trending48hVotes
        );
      case "staff":
        return (
          b.compositeRankScore - a.compositeRankScore ||
          b.voteCount - a.voteCount
        );
      case "recent":
        return (
          new Date(b.submittedAt ?? 0).getTime() -
          new Date(a.submittedAt ?? 0).getTime()
        );
      case "ranked":
      default:
        return (
          b.compositeRankScore - a.compositeRankScore ||
          b.voteCount - a.voteCount ||
          b.promisingScore - a.promisingScore
        );
    }
  });

  return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export async function getWaitingRoomFeed(params: {
  tab?: WaitingRoomTab;
  searchQuery?: string;
  viewerUserId?: string | null;
}): Promise<{
  dbConfigured: boolean;
  submissions: WaitingRoomSubmissionItem[];
  risingCreators: RisingCreatorItem[];
}> {
  if (!isSupabaseConfigured()) {
    return { dbConfigured: false, submissions: [], risingCreators: [] };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { dbConfigured: false, submissions: [], risingCreators: [] };
  }

  const [{ data: subRows }, { data: userVotes }] = await Promise.all([
    supabase
      .from("game_submissions")
      .select(
        `
        id, game_id, version_id, creator_id, state, vote_count, trending_48h_votes,
        composite_rank_score, submitted_at, voting_ends_at,
        game:games(
          slug, title, short_description, category, game_type, is_staff_pick,
          total_plays, avg_session_seconds,
          thumbnail:game_assets!fk_games_thumbnail_asset(public_url),
          preview_video:game_assets!fk_games_preview_video_asset(public_url)
        ),
        creator:users!game_submissions_creator_id_fkey(
          id, username, display_name, avatar_url,
          creator_profile:creator_profiles(handle, reputation_score)
        )
      `
      )
      .in("state", ["PENDING", "APPROVED"])
      .limit(100),
    params.viewerUserId
      ? supabase
          .from("votes")
          .select("submission_id")
          .eq("user_id", params.viewerUserId)
          .in("status", ["active", "flagged"])
      : Promise.resolve({ data: [] }),
  ]);

  const votedSet = new Set(
    (userVotes ?? []).map((v: { submission_id: string }) => v.submission_id)
  );

  const nowMs = Date.now();
  const creatorMomentum = new Map<string, RisingCreatorItem>();

  let items: WaitingRoomSubmissionItem[] = (subRows ?? [])
    .filter((row: Record<string, unknown>) => Boolean(row.game))
    .map((row: Record<string, unknown>) => {
      const g = row.game as Record<string, unknown>;
      const thumb = g.thumbnail as { public_url?: string | null } | null;
      const prevVid = g.preview_video as { public_url?: string | null } | null;
      const c = row.creator as {
        id?: string;
        username?: string;
        display_name?: string;
        avatar_url?: string | null;
        creator_profile?: { handle?: string; reputation_score?: number } | null;
      } | null;

      const submittedAt = (row.submitted_at as string | null) ?? null;
      const ageHours = submittedAt
        ? Math.max(1, (nowMs - new Date(submittedAt).getTime()) / 3600000)
        : 24;

      const voteCount = Number(row.vote_count ?? 0);
      const trending48hVotes = Number(row.trending_48h_votes ?? 0);
      const totalPlays = Number(g.total_plays ?? 0);
      const avgSessionSeconds = Number(g.avg_session_seconds ?? 0);

      const promisingScore = calculateMostPromisingScore({
        voteCount,
        trending48hVotes,
        totalPlays,
        avgSessionSeconds,
        ageHours,
      });

      const creatorId = String(row.creator_id);
      const creatorHandle =
        c?.creator_profile?.handle ?? c?.username ?? "creator";
      const creatorDisplayName = c?.display_name ?? creatorHandle;

      const existingCreator = creatorMomentum.get(creatorId);
      if (existingCreator) {
        existingCreator.activeWaitingSubmissions += 1;
        existingCreator.recentVotes48h += trending48hVotes;
      } else {
        creatorMomentum.set(creatorId, {
          userId: creatorId,
          handle: creatorHandle,
          displayName: creatorDisplayName,
          avatarUrl: c?.avatar_url ?? null,
          reputationScore: Number(c?.creator_profile?.reputation_score ?? 0),
          activeWaitingSubmissions: 1,
          recentVotes48h: trending48hVotes,
        });
      }

      return {
        submissionId: String(row.id),
        gameId: String(row.game_id),
        versionId: String(row.version_id),
        slug: String(g.slug),
        title: String(g.title),
        shortDescription: String(g.short_description ?? ""),
        category: String(g.category ?? "arcade"),
        gameType: (g.game_type as GameType) ?? "coded",
        state: row.state as SubmissionState,
        voteCount,
        trending48hVotes,
        compositeRankScore: Number(row.composite_rank_score ?? 0),
        promisingScore,
        totalPlays,
        avgSessionSeconds,
        isStaffPick: Boolean(g.is_staff_pick),
        submittedAt,
        votingEndsAt: (row.voting_ends_at as string | null) ?? null,
        thumbnailUrl: thumb?.public_url ?? null,
        previewVideoUrl: prevVid?.public_url ?? null,
        creatorId,
        creatorHandle,
        creatorDisplayName,
        viewerHasVoted: votedSet.has(String(row.id)),
        isOwnSubmission: Boolean(
          params.viewerUserId && params.viewerUserId === creatorId
        ),
        rank: 0,
      };
    });

  if (params.searchQuery && params.searchQuery.trim().length > 0) {
    const q = params.searchQuery.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.shortDescription.toLowerCase().includes(q) ||
        i.creatorHandle.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }

  const sorted = sortWaitingRoomItems(items, params.tab ?? "ranked");

  const risingCreators = Array.from(creatorMomentum.values())
    .sort(
      (a, b) =>
        b.recentVotes48h - a.recentVotes48h ||
        b.activeWaitingSubmissions - a.activeWaitingSubmissions ||
        b.reputationScore - a.reputationScore
    )
    .slice(0, 6);

  return {
    dbConfigured: true,
    submissions: sorted,
    risingCreators,
  };
}

export async function castSubmissionVote(params: {
  userId: string;
  userCreatedAt: string;
  submissionId: string;
  ipHash: string;
  deviceHash: string;
}): Promise<{
  voteId: string;
  status: "active" | "flagged";
  newVoteCount: number;
  message: string;
}> {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase is not configured.");

  // 1. Load submission + voting config
  const [{ data: sub, error: subErr }, { data: cfgRow }] = await Promise.all([
    db
      .from("game_submissions")
      .select(
        "id, game_id, creator_id, state, voting_starts_at, voting_ends_at, vote_count"
      )
      .eq("id", params.submissionId)
      .maybeSingle(),
    db
      .from("platform_settings")
      .select("value")
      .eq("key", "voting_configuration")
      .maybeSingle(),
  ]);

  if (subErr || !sub) {
    throw new Error("Submission not found.");
  }

  if (sub.creator_id === params.userId) {
    throw new Error("You cannot upvote your own game submission.");
  }

  if (sub.state !== "PENDING" && sub.state !== "APPROVED") {
    throw new Error(
      `This submission is currently in state ${sub.state} and is not open for voting.`
    );
  }

  const now = new Date();
  if (sub.voting_starts_at && new Date(sub.voting_starts_at) > now) {
    throw new Error("Voting has not opened for this submission yet.");
  }
  if (sub.voting_ends_at && new Date(sub.voting_ends_at) < now) {
    throw new Error("The voting period for this submission has ended.");
  }

  // 2. Duplicate vote check
  const { data: existing } = await db
    .from("votes")
    .select("id")
    .eq("submission_id", params.submissionId)
    .eq("user_id", params.userId)
    .maybeSingle();

  if (existing) {
    throw new Error("You have already upvoted this game.");
  }

  // 3. Anti-manipulation velocity & sybil checks
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const [
    { count: userVotesLastHour },
    { count: ipVotesLastHour },
    { count: sameIpVotesOnSub },
  ] = await Promise.all([
    db
      .from("votes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", params.userId)
      .gte("created_at", oneHourAgo),
    db
      .from("votes")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", params.ipHash)
      .gte("created_at", oneHourAgo),
    db
      .from("votes")
      .select("id", { count: "exact", head: true })
      .eq("submission_id", params.submissionId)
      .eq("ip_hash", params.ipHash),
  ]);

  const accountAgeHours = Math.max(
    0,
    Math.floor((Date.now() - new Date(params.userCreatedAt).getTime()) / 3600000)
  );

  const votingConfig: VotingConfig = {
    ...DEFAULT_VOTING_CONFIG,
    ...((cfgRow?.value as Partial<VotingConfig> | null) ?? {}),
  };

  const risk = evaluateVoteRisk({
    userVotesLastHour: userVotesLastHour ?? 0,
    ipVotesLastHour: ipVotesLastHour ?? 0,
    sameIpVotesOnSubmission: sameIpVotesOnSub ?? 0,
    accountAgeHours,
    config: votingConfig,
  });

  if (!risk.allowed) {
    throw new Error(risk.reason ?? "Vote blocked by anti-manipulation controls.");
  }

  // 4. Insert vote (DB trigger recalculates game_submissions.vote_count & trending_48h_votes)
  const { data: inserted, error: insertErr } = await db
    .from("votes")
    .insert({
      submission_id: params.submissionId,
      game_id: sub.game_id,
      user_id: params.userId,
      weight: risk.weight,
      account_age_hours: accountAgeHours,
      ip_hash: params.ipHash,
      device_hash: params.deviceHash,
      status: risk.status,
      dispute_reason: risk.status === "flagged" ? risk.reason : null,
    })
    .select("id")
    .single();

  if (insertErr || !inserted) {
    if (insertErr?.code === "23505") {
      throw new Error("You have already upvoted this game.");
    }
    throw new Error(insertErr?.message ?? "Failed to record vote.");
  }

  // Award non-monetary engagement points (+5 arcade_points to voter, +10 rep to creator) on active vote
  if (risk.status === "active" && admin) {
    const { data: voterRow } = await admin
      .from("users")
      .select("arcade_points")
      .eq("id", params.userId)
      .single();

    if (voterRow) {
      await admin
        .from("users")
        .update({ arcade_points: Number(voterRow.arcade_points ?? 0) + 5 })
        .eq("id", params.userId);
    }

    const { data: creatorRow } = await admin
      .from("creator_profiles")
      .select("reputation_score")
      .eq("user_id", sub.creator_id)
      .maybeSingle();

    if (creatorRow) {
      await admin
        .from("creator_profiles")
        .update({
          reputation_score: Number(creatorRow.reputation_score ?? 0) + 10,
        })
        .eq("user_id", sub.creator_id);
    }
  }

  // Read updated vote count
  const { data: updatedSub } = await db
    .from("game_submissions")
    .select("vote_count")
    .eq("id", params.submissionId)
    .single();

  return {
    voteId: inserted.id as string,
    status: risk.status,
    newVoteCount: Number(updatedSub?.vote_count ?? Number(sub.vote_count) + 1),
    message:
      risk.status === "flagged"
        ? "Vote recorded and queued for anti-manipulation verification."
        : "Upvote recorded! (+5 Arcade Points)",
  };
}

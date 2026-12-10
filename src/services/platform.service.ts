import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { GameType, SlotKind, SubmissionState } from "@/types/database";

export interface LobbyGameSummary {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  category: string;
  gameType: GameType;
  isStaffPick: boolean;
  totalPlays: number;
  totalVotes: number;
  thumbnailUrl: string | null;
  creatorHandle: string;
  creatorDisplayName: string;
  slotNumber?: number;
  slotKind?: SlotKind;
}

export interface WaitingRoomCardSummary {
  submissionId: string;
  gameId: string;
  slug: string;
  title: string;
  shortDescription: string;
  gameType: GameType;
  category: string;
  state: SubmissionState;
  voteCount: number;
  trending48hVotes: number;
  compositeRankScore: number;
  isStaffPick: boolean;
  submittedAt: string | null;
  thumbnailUrl: string | null;
  creatorHandle: string;
  creatorDisplayName: string;
}

export interface LobbyOverviewData {
  dbConfigured: boolean;
  maxActiveSlots: number;
  occupiedSlotsCount: number;
  featuredHero: LobbyGameSummary | null;
  activeSlotGames: LobbyGameSummary[];
  trendingGames: LobbyGameSummary[];
  influencerExclusives: LobbyGameSummary[];
  newArrivals: LobbyGameSummary[];
  communityFavourites: LobbyGameSummary[];
  waitingRoomCount: number;
}

function mapGameRowToSummary(
  row: Record<string, unknown>,
  slotInfo?: { slotNumber: number; slotKind: SlotKind }
): LobbyGameSummary {
  const thumb = row.thumbnail as { public_url?: string | null } | null;
  const creator = row.creator as {
    username?: string;
    display_name?: string;
  } | null;

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    shortDescription: String(row.short_description ?? ""),
    category: String(row.category ?? "arcade"),
    gameType: (row.game_type as GameType) ?? "coded",
    isStaffPick: Boolean(row.is_staff_pick),
    totalPlays: Number(row.total_plays ?? 0),
    totalVotes: Number(row.total_votes ?? 0),
    thumbnailUrl: thumb?.public_url ?? null,
    creatorHandle: creator?.username ?? "creator",
    creatorDisplayName: creator?.display_name ?? "Creator",
    slotNumber: slotInfo?.slotNumber,
    slotKind: slotInfo?.slotKind,
  };
}

export async function getLobbyOverview(
  searchQuery?: string
): Promise<LobbyOverviewData> {
  if (!isSupabaseConfigured()) {
    return {
      dbConfigured: false,
      maxActiveSlots: 20,
      occupiedSlotsCount: 0,
      featuredHero: null,
      activeSlotGames: [],
      trendingGames: [],
      influencerExclusives: [],
      newArrivals: [],
      communityFavourites: [],
      waitingRoomCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return {
      dbConfigured: false,
      maxActiveSlots: 20,
      occupiedSlotsCount: 0,
      featuredHero: null,
      activeSlotGames: [],
      trendingGames: [],
      influencerExclusives: [],
      newArrivals: [],
      communityFavourites: [],
      waitingRoomCount: 0,
    };
  }

  const [
    { data: slotSettingRow },
    { data: slotRows },
    { count: waitingCount },
  ] = await Promise.all([
    supabase
      .from("platform_settings")
      .select("value")
      .eq("key", "slot_configuration")
      .maybeSingle(),
    supabase
      .from("game_slots")
      .select(
        "slot_number, slot_kind, game:games(id, slug, title, short_description, category, game_type, is_staff_pick, total_plays, total_votes, created_at, thumbnail:game_assets!fk_games_thumbnail_asset(public_url), creator:users!games_creator_id_fkey(username, display_name))"
      )
      .eq("is_active", true)
      .order("slot_number", { ascending: true }),
    supabase
      .from("game_submissions")
      .select("id", { count: "exact", head: true })
      .in("state", ["PENDING", "APPROVED"]),
  ]);

  const maxActiveSlots = Number(
    (slotSettingRow?.value as { max_active_slots?: number } | null)
      ?.max_active_slots ?? 20
  );

  let activeSlotGames: LobbyGameSummary[] = (slotRows ?? [])
    .filter((s: Record<string, unknown>) => Boolean(s.game))
    .map((s: Record<string, unknown>) =>
      mapGameRowToSummary(s.game as Record<string, unknown>, {
        slotNumber: Number(s.slot_number),
        slotKind: (s.slot_kind as SlotKind) ?? "standard",
      })
    );

  if (searchQuery && searchQuery.trim().length > 0) {
    const q = searchQuery.trim().toLowerCase();
    activeSlotGames = activeSlotGames.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.shortDescription.toLowerCase().includes(q) ||
        g.creatorDisplayName.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
    );
  }

  const featuredHero =
    activeSlotGames.find((g) => g.slotKind === "featured_hero") ??
    activeSlotGames[0] ??
    null;

  const influencerExclusives = activeSlotGames.filter(
    (g) => g.slotKind === "influencer_exclusive"
  );

  const trendingGames = [...activeSlotGames]
    .sort((a, b) => b.totalPlays + b.totalVotes * 3 - (a.totalPlays + a.totalVotes * 3))
    .slice(0, 8);

  const newArrivals = [...activeSlotGames].slice(0, 8);

  const communityFavourites = [...activeSlotGames]
    .sort((a, b) => b.totalVotes - a.totalVotes)
    .slice(0, 8);

  return {
    dbConfigured: true,
    maxActiveSlots,
    occupiedSlotsCount: activeSlotGames.length,
    featuredHero,
    activeSlotGames,
    trendingGames,
    influencerExclusives,
    newArrivals,
    communityFavourites,
    waitingRoomCount: waitingCount ?? 0,
  };
}

export async function getWaitingRoomPreviewList(): Promise<{
  dbConfigured: boolean;
  submissions: WaitingRoomCardSummary[];
}> {
  if (!isSupabaseConfigured()) {
    return { dbConfigured: false, submissions: [] };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { dbConfigured: false, submissions: [] };
  }

  const { data } = await supabase
    .from("game_submissions")
    .select(
      "id, game_id, state, vote_count, trending_48h_votes, composite_rank_score, submitted_at, game:games(slug, title, short_description, game_type, category, is_staff_pick, thumbnail:game_assets!fk_games_thumbnail_asset(public_url)), creator:users!game_submissions_creator_id_fkey(username, display_name)"
    )
    .in("state", ["PENDING", "APPROVED"])
    .order("composite_rank_score", { ascending: false })
    .order("vote_count", { ascending: false })
    .limit(40);

  const submissions: WaitingRoomCardSummary[] = (data ?? [])
    .filter((row: Record<string, unknown>) => Boolean(row.game))
    .map((row: Record<string, unknown>) => {
      const g = row.game as Record<string, unknown>;
      const thumb = g.thumbnail as { public_url?: string | null } | null;
      const c = row.creator as {
        username?: string;
        display_name?: string;
      } | null;

      return {
        submissionId: String(row.id),
        gameId: String(row.game_id),
        slug: String(g.slug),
        title: String(g.title),
        shortDescription: String(g.short_description ?? ""),
        gameType: (g.game_type as GameType) ?? "coded",
        category: String(g.category ?? "arcade"),
        state: row.state as SubmissionState,
        voteCount: Number(row.vote_count ?? 0),
        trending48hVotes: Number(row.trending_48h_votes ?? 0),
        compositeRankScore: Number(row.composite_rank_score ?? 0),
        isStaffPick: Boolean(g.is_staff_pick),
        submittedAt: (row.submitted_at as string | null) ?? null,
        thumbnailUrl: thumb?.public_url ?? null,
        creatorHandle: c?.username ?? "creator",
        creatorDisplayName: c?.display_name ?? "Creator",
      };
    });

  return { dbConfigured: true, submissions };
}

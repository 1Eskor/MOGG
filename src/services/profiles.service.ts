import { createSupabaseServerClient } from "@/lib/supabase/server";
import { profileUpdateSchema } from "@/lib/validation/schemas";
import type {
  CreatorProfileRecord,
  CreatorPublicDirectoryEntry,
  UserRecord,
} from "@/types/database";
import { z } from "zod";

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export interface ReputationTier {
  label: string;
  minScore: number;
  nextScore: number | null;
  accentClass: string;
}

export const REPUTATION_TIERS: readonly ReputationTier[] = [
  {
    label: "Arcade Rookie",
    minScore: 0,
    nextScore: 100,
    accentClass: "text-slate-300 border-slate-600/50 bg-slate-800/40",
  },
  {
    label: "Indie Challenger",
    minScore: 100,
    nextScore: 500,
    accentClass: "text-cyan-300 border-cyan-500/40 bg-cyan-950/40",
  },
  {
    label: "Waiting Room Contender",
    minScore: 500,
    nextScore: 1500,
    accentClass: "text-violet-300 border-violet-500/40 bg-violet-950/50",
  },
  {
    label: "Featured Architect",
    minScore: 1500,
    nextScore: 5000,
    accentClass: "text-fuchsia-300 border-fuchsia-500/40 bg-fuchsia-950/50",
  },
  {
    label: "MOGG Hall of Fame",
    minScore: 5000,
    nextScore: null,
    accentClass: "text-amber-300 border-amber-500/40 bg-amber-950/50",
  },
];

export function resolveReputationTier(score: number): ReputationTier {
  const safeScore = Math.max(0, score);
  let matched = REPUTATION_TIERS[0];
  for (const tier of REPUTATION_TIERS) {
    if (safeScore >= tier.minScore) {
      matched = tier;
    }
  }
  return matched;
}

export async function getCreatorByHandle(
  handle: string
): Promise<CreatorPublicDirectoryEntry | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const normalizedHandle = handle.trim().toLowerCase();

  const { data: profileRow, error: profileErr } = await supabase
    .from("creator_profiles")
    .select("*")
    .eq("handle", normalizedHandle)
    .maybeSingle();

  if (profileErr || !profileRow) {
    return null;
  }

  const profile = profileRow as CreatorProfileRecord;

  const [{ data: userRow }, { data: gamesRows }, { data: submissionRows }] =
    await Promise.all([
      supabase
        .from("users")
        .select("id, username, display_name, avatar_url, bio, role, created_at")
        .eq("id", profile.user_id)
        .maybeSingle(),
      supabase
        .from("games")
        .select(
          "id, slug, title, short_description, category, game_type, status, is_staff_pick, total_plays, total_votes, created_at, thumbnail:game_assets!fk_games_thumbnail_asset(public_url)"
        )
        .eq("creator_id", profile.user_id)
        .order("created_at", { ascending: false }),
      supabase
        .from("game_submissions")
        .select(
          "id, game_id, state, vote_count, submitted_at, created_at, game:games(title)"
        )
        .eq("creator_id", profile.user_id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  if (!userRow) {
    return null;
  }

  const games = (gamesRows ?? []).map((row: Record<string, unknown>) => {
    const thumb = row.thumbnail as { public_url?: string | null } | null;
    return {
      id: String(row.id),
      slug: String(row.slug),
      title: String(row.title),
      short_description: String(row.short_description),
      category: String(row.category),
      game_type: row.game_type as CreatorPublicDirectoryEntry["games"][number]["game_type"],
      status: row.status as CreatorPublicDirectoryEntry["games"][number]["status"],
      is_staff_pick: Boolean(row.is_staff_pick),
      total_plays: Number(row.total_plays ?? 0),
      total_votes: Number(row.total_votes ?? 0),
      created_at: String(row.created_at),
      thumbnail_url: thumb?.public_url ?? null,
    };
  });

  const submissions = (submissionRows ?? []).map(
    (row: Record<string, unknown>) => {
      const g = row.game as { title?: string } | null;
      return {
        id: String(row.id),
        game_id: String(row.game_id),
        state: row.state as CreatorPublicDirectoryEntry["submissions"][number]["state"],
        vote_count: Number(row.vote_count ?? 0),
        submitted_at: (row.submitted_at as string | null) ?? null,
        created_at: String(row.created_at),
        game_title: g?.title,
      };
    }
  );

  return {
    user: userRow as Pick<
      UserRecord,
      "id" | "username" | "display_name" | "avatar_url" | "bio" | "role" | "created_at"
    >,
    profile,
    games,
    submissions,
  };
}

export async function listCreatorsDirectory(limit = 24) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [];
  }

  const { data: profiles } = await supabase
    .from("creator_profiles")
    .select(
      "*, user:users(id, username, display_name, avatar_url, bio, role, created_at)"
    )
    .order("reputation_score", { ascending: false })
    .order("total_votes_received", { ascending: false })
    .limit(limit);

  return (profiles ?? []).map((row: Record<string, unknown>) => ({
    profile: {
      user_id: String(row.user_id),
      handle: String(row.handle),
      headline: String(row.headline ?? ""),
      studio_bio: String(row.studio_bio ?? ""),
      website_url: (row.website_url as string | null) ?? null,
      reputation_score: Number(row.reputation_score ?? 0),
      badges: Array.isArray(row.badges) ? row.badges : [],
      total_submissions: Number(row.total_submissions ?? 0),
      approved_games: Number(row.approved_games ?? 0),
      featured_placements: Number(row.featured_placements ?? 0),
      total_plays: Number(row.total_plays ?? 0),
      total_votes_received: Number(row.total_votes_received ?? 0),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    } as CreatorProfileRecord,
    user: row.user as Pick<
      UserRecord,
      "id" | "username" | "display_name" | "avatar_url" | "bio" | "role" | "created_at"
    >,
  }));
}

export async function updateCreatorAndUserProfile(
  userId: string,
  rawInput: unknown
) {
  const parsed = profileUpdateSchema.parse(rawInput);
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured in .env.local.");
  }

  const { data: conflictingHandle } = await supabase
    .from("creator_profiles")
    .select("user_id")
    .eq("handle", parsed.handle)
    .neq("user_id", userId)
    .maybeSingle();

  if (conflictingHandle) {
    throw new Error(`Creator handle "@${parsed.handle}" is already taken.`);
  }

  const { error: userErr } = await supabase
    .from("users")
    .update({
      display_name: parsed.displayName,
      bio: parsed.bio,
      avatar_url: parsed.avatarUrl || null,
    })
    .eq("id", userId);

  if (userErr) {
    throw new Error(userErr.message);
  }

  const { error: creatorErr } = await supabase
    .from("creator_profiles")
    .upsert(
      {
        user_id: userId,
        handle: parsed.handle,
        headline: parsed.headline,
        studio_bio: parsed.studioBio,
        website_url: parsed.websiteUrl || null,
      },
      { onConflict: "user_id" }
    );

  if (creatorErr) {
    throw new Error(creatorErr.message);
  }
}

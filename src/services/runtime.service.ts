import JSZip from "jszip";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AiMediaGraph } from "@/lib/validation/submissions";
import { createPresignedAssetDownload } from "@/services/storage.service";
import type {
  GameType,
  RuntimeManifest,
  SessionContext,
  SlotKind,
} from "@/types/database";

export interface PlayableGameBundle {
  game: {
    id: string;
    slug: string;
    title: string;
    shortDescription: string;
    description: string;
    rules: string;
    category: string;
    gameType: GameType;
    status: string;
    isStaffPick: boolean;
    totalPlays: number;
    totalVotes: number;
    avgSessionSeconds: number;
    thumbnailUrl: string | null;
  };
  creator: {
    id: string;
    handle: string;
    displayName: string;
    avatarUrl: string | null;
  };
  slot: {
    id: string;
    slotNumber: number;
    slotKind: SlotKind;
  } | null;
  version: {
    id: string;
    versionString: string;
    entryFile: string;
    runtimeManifest: Partial<RuntimeManifest>;
    maxSessionMinutes: number;
  } | null;
  aiMediaGraph: AiMediaGraph | null;
  phaserEntryCode: string | null;
  runtimeLoadError: string | null;
}

export async function getPlayableGameBySlug(
  slug: string
): Promise<PlayableGameBundle | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: gameRow } = await supabase
    .from("games")
    .select(
      `
      *,
      thumbnail:game_assets!fk_games_thumbnail_asset(public_url),
      creator:users!games_creator_id_fkey(
        id, username, display_name, avatar_url,
        creator_profile:creator_profiles(handle)
      )
    `
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!gameRow) return null;

  const [{ data: slotRow }, { data: versionRow }] = await Promise.all([
    supabase
      .from("game_slots")
      .select("id, slot_number, slot_kind")
      .eq("game_id", gameRow.id)
      .eq("is_active", true)
      .maybeSingle(),
    gameRow.active_version_id
      ? supabase
          .from("game_versions")
          .select(
            "id, version_string, entry_file, runtime_manifest, package_asset:game_assets!game_versions_package_asset_id_fkey(r2_key)"
          )
          .eq("id", gameRow.active_version_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const creator = gameRow.creator as {
    id?: string;
    username?: string;
    display_name?: string;
    avatar_url?: string | null;
    creator_profile?: { handle?: string } | null;
  } | null;

  const thumb = gameRow.thumbnail as { public_url?: string | null } | null;

  const manifestObj = (versionRow?.runtime_manifest ?? {}) as Partial<
    RuntimeManifest & { aiMediaGraph?: AiMediaGraph }
  >;

  let aiMediaGraph: AiMediaGraph | null = null;
  let phaserEntryCode: string | null = null;
  let runtimeLoadError: string | null = null;

  if (gameRow.game_type === "ai_media") {
    aiMediaGraph = manifestObj.aiMediaGraph ?? null;
  } else if (versionRow) {
    const pkg = versionRow.package_asset as { r2_key?: string } | null;
    if (pkg?.r2_key) {
      try {
        const signedUrl = await createPresignedAssetDownload(pkg.r2_key, 120);
        const res = await fetch(signedUrl);
        if (!res.ok) {
          throw new Error(`Storage returned HTTP ${res.status}`);
        }
        const zip = await JSZip.loadAsync(await res.arrayBuffer());
        const entry = zip.file(versionRow.entry_file || "index.js");
        if (!entry) {
          runtimeLoadError = `Entry file "${versionRow.entry_file}" missing in package.`;
        } else {
          phaserEntryCode = await entry.async("string");
        }
      } catch (err) {
        runtimeLoadError =
          err instanceof Error ? err.message : "Unable to load game bundle.";
      }
    } else {
      runtimeLoadError = "No game package attached to active version yet.";
    }
  }

  return {
    game: {
      id: String(gameRow.id),
      slug: String(gameRow.slug),
      title: String(gameRow.title),
      shortDescription: String(gameRow.short_description ?? ""),
      description: String(gameRow.description ?? ""),
      rules: String(gameRow.rules ?? ""),
      category: String(gameRow.category ?? "arcade"),
      gameType: gameRow.game_type as GameType,
      status: String(gameRow.status),
      isStaffPick: Boolean(gameRow.is_staff_pick),
      totalPlays: Number(gameRow.total_plays ?? 0),
      totalVotes: Number(gameRow.total_votes ?? 0),
      avgSessionSeconds: Number(gameRow.avg_session_seconds ?? 0),
      thumbnailUrl: thumb?.public_url ?? null,
    },
    creator: {
      id: String(creator?.id ?? gameRow.creator_id),
      handle: creator?.creator_profile?.handle ?? creator?.username ?? "creator",
      displayName: creator?.display_name ?? "Creator",
      avatarUrl: creator?.avatar_url ?? null,
    },
    slot: slotRow
      ? {
          id: String(slotRow.id),
          slotNumber: Number(slotRow.slot_number),
          slotKind: slotRow.slot_kind as SlotKind,
        }
      : null,
    version: versionRow
      ? {
          id: String(versionRow.id),
          versionString: String(versionRow.version_string),
          entryFile: String(versionRow.entry_file),
          runtimeManifest: manifestObj,
          maxSessionMinutes: Number(
            manifestObj.limits?.maxSessionMinutes ?? 20
          ),
        }
      : null,
    aiMediaGraph,
    phaserEntryCode,
    runtimeLoadError,
  };
}

export async function startArcadeSession(params: {
  gameId: string;
  versionId?: string | null;
  playerId?: string | null;
  slotId?: string | null;
  referralId?: string | null;
  context: SessionContext;
}) {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase not configured.");

  const { data: sessionRow, error } = await db
    .from("game_sessions")
    .insert({
      game_id: params.gameId,
      version_id: params.versionId ?? null,
      player_id: params.playerId ?? null,
      slot_id: params.slotId ?? null,
      referral_id: params.referralId ?? null,
      context: params.context,
    })
    .select("id")
    .single();

  if (error || !sessionRow) {
    throw new Error(error?.message ?? "Failed to start gameplay session.");
  }

  // Increment game, creator & referral lifetime plays counter
  if (admin) {
    if (params.referralId) {
      const { data: refRow } = await admin
        .from("referrals")
        .select("play_sessions_count")
        .eq("id", params.referralId)
        .maybeSingle();

      if (refRow) {
        await admin
          .from("referrals")
          .update({
            play_sessions_count: Number(refRow.play_sessions_count ?? 0) + 1,
          })
          .eq("id", params.referralId);

        await admin.from("referral_events").insert({
          referral_id: params.referralId,
          event_type: "play",
          user_id: params.playerId ?? null,
        });
      }
    }

    const { data: g } = await admin
      .from("games")
      .select("creator_id, total_plays")
      .eq("id", params.gameId)
      .single();

    if (g) {
      await admin
        .from("games")
        .update({ total_plays: Number(g.total_plays ?? 0) + 1 })
        .eq("id", params.gameId);

      const { data: cp } = await admin
        .from("creator_profiles")
        .select("total_plays")
        .eq("user_id", g.creator_id)
        .maybeSingle();

      if (cp) {
        await admin
          .from("creator_profiles")
          .update({ total_plays: Number(cp.total_plays ?? 0) + 1 })
          .eq("user_id", g.creator_id);
      }
    }
  }

  return { sessionId: sessionRow.id as string };
}

export async function recordSessionHeartbeat(params: {
  sessionId: string;
  playerId?: string | null;
  durationSeconds: number;
  completed?: boolean;
  score?: number;
}) {
  const admin = createSupabaseAdminClient();
  if (!admin) return { ok: true };

  const { data: existing } = await admin
    .from("game_sessions")
    .select("id, completed, player_id, telemetry")
    .eq("id", params.sessionId)
    .maybeSingle();

  if (!existing) return { ok: false };

  const safeDuration = Math.max(0, Math.min(3600, Math.floor(params.durationSeconds)));
  const newlyCompleted = Boolean(params.completed) && !existing.completed;

  await admin
    .from("game_sessions")
    .update({
      last_heartbeat_at: new Date().toISOString(),
      duration_seconds: safeDuration,
      completed: existing.completed || Boolean(params.completed),
      ended_at: params.completed ? new Date().toISOString() : undefined,
      telemetry: {
        ...((existing.telemetry as Record<string, unknown>) ?? {}),
        ...(params.score !== undefined ? { latestScore: params.score } : {}),
      },
    })
    .eq("id", params.sessionId);

  // Award +10 non-monetary Arcade Points on first completion of a session
  const targetUserId = existing.player_id ?? params.playerId;
  if (newlyCompleted && targetUserId) {
    const { data: u } = await admin
      .from("users")
      .select("arcade_points")
      .eq("id", targetUserId)
      .maybeSingle();
    if (u) {
      await admin
        .from("users")
        .update({ arcade_points: Number(u.arcade_points ?? 0) + 10 })
        .eq("id", targetUserId);
    }
  }

  return { ok: true, awardedPoints: newlyCompleted ? 10 : 0 };
}

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SlotKind, SubmissionState, UserRole } from "@/types/database";

export interface SlotConfiguration {
  max_active_slots: number;
  hero_slots: number;
  max_influencer_exclusive_slots: number;
  min_daily_plays_threshold: number;
  grace_period_hours: number;
}

export const DEFAULT_SLOT_CONFIG: SlotConfiguration = {
  max_active_slots: 20,
  hero_slots: 1,
  max_influencer_exclusive_slots: 3,
  min_daily_plays_threshold: 5,
  grace_period_hours: 48,
};

export interface SlotRotationCandidate {
  id: string;
  slotNumber: number;
  slotKind: SlotKind;
  gameId: string;
  submissionId: string | null;
  startsAt: string;
  endsAt: string | null;
  isManualOverride: boolean;
  minDailyPlaysThreshold: number;
  recentDailyPlays: number;
}

export function validateSlotAssignment(params: {
  slotNumber: number;
  slotKind: SlotKind;
  activeSlots: Array<{ slot_number: number; slot_kind: SlotKind }>;
  config?: SlotConfiguration;
}): { ok: boolean; error?: string } {
  const cfg = params.config ?? DEFAULT_SLOT_CONFIG;

  if (
    !Number.isInteger(params.slotNumber) ||
    params.slotNumber < 1 ||
    params.slotNumber > cfg.max_active_slots
  ) {
    return {
      ok: false,
      error: `Slot number must be between 1 and ${cfg.max_active_slots}.`,
    };
  }

  // Count other slots (excluding the slotNumber being replaced)
  const others = params.activeSlots.filter(
    (s) => s.slot_number !== params.slotNumber
  );

  if (params.slotKind === "featured_hero") {
    const heroCount = others.filter((s) => s.slot_kind === "featured_hero").length;
    if (heroCount >= cfg.hero_slots) {
      return {
        ok: false,
        error: `Maximum Featured Hero slots (${cfg.hero_slots}) already occupied. Archive or replace the existing hero slot first.`,
      };
    }
  }

  if (params.slotKind === "influencer_exclusive") {
    const infCount = others.filter(
      (s) => s.slot_kind === "influencer_exclusive"
    ).length;
    if (infCount >= cfg.max_influencer_exclusive_slots) {
      return {
        ok: false,
        error: `Maximum Influencer Exclusive slots (${cfg.max_influencer_exclusive_slots}) already occupied.`,
      };
    }
  }

  return { ok: true };
}

/**
 * Pure rotation evaluator: determines which active slots should be archived
 * due to scheduled expiration (`endsAt`) or underperformance past `grace_period_hours`.
 */
export function identifySlotsForRotation(
  slots: SlotRotationCandidate[],
  now: Date,
  config: SlotConfiguration = DEFAULT_SLOT_CONFIG
): Array<{ slot: SlotRotationCandidate; reason: string }> {
  const toArchive: Array<{ slot: SlotRotationCandidate; reason: string }> = [];

  for (const slot of slots) {
    if (slot.endsAt && new Date(slot.endsAt) <= now) {
      toArchive.push({
        slot,
        reason: "Scheduled slot rotation period ended.",
      });
      continue;
    }

    if (slot.isManualOverride) {
      continue;
    }

    const activeHours =
      (now.getTime() - new Date(slot.startsAt).getTime()) / 3600000;
    if (activeHours < config.grace_period_hours) {
      continue;
    }

    const threshold =
      slot.minDailyPlaysThreshold || config.min_daily_plays_threshold;
    if (slot.recentDailyPlays < threshold) {
      toArchive.push({
        slot,
        reason: `Automatic underperformance archival (${slot.recentDailyPlays} daily plays < threshold ${threshold}).`,
      });
    }
  }

  return toArchive;
}

export async function getSlotConfiguration(): Promise<SlotConfiguration> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return DEFAULT_SLOT_CONFIG;

  const { data } = await supabase
    .from("platform_settings")
    .select("value")
    .eq("key", "slot_configuration")
    .maybeSingle();

  return {
    ...DEFAULT_SLOT_CONFIG,
    ...((data?.value as Partial<SlotConfiguration> | null) ?? {}),
  };
}

export async function getAdminSlotBoard() {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) {
    return {
      config: DEFAULT_SLOT_CONFIG,
      activeSlots: [],
      eligibleSubmissions: [],
    };
  }

  const [config, { data: activeSlots }, { data: eligibleSubs }] =
    await Promise.all([
      getSlotConfiguration(),
      db
        .from("game_slots")
        .select(
          "id, slot_number, slot_kind, game_id, submission_id, starts_at, ends_at, is_manual_override, min_daily_plays_threshold, rotation_notes, game:games(slug, title, total_plays, total_votes, game_type)"
        )
        .eq("is_active", true)
        .order("slot_number", { ascending: true }),
      db
        .from("game_submissions")
        .select(
          "id, game_id, state, vote_count, composite_rank_score, submitted_at, game:games(slug, title, game_type, category), creator:users!game_submissions_creator_id_fkey(username, display_name)"
        )
        .in("state", ["PENDING", "APPROVED"])
        .order("composite_rank_score", { ascending: false })
        .order("vote_count", { ascending: false })
        .limit(40),
    ]);

  return {
    config,
    activeSlots: (activeSlots ?? []).map((s: Record<string, unknown>) => {
      const g = s.game as {
        slug?: string;
        title?: string;
        total_plays?: number;
        total_votes?: number;
        game_type?: string;
      } | null;
      return {
        id: String(s.id),
        slotNumber: Number(s.slot_number),
        slotKind: s.slot_kind as SlotKind,
        gameId: String(s.game_id),
        submissionId: (s.submission_id as string | null) ?? null,
        startsAt: String(s.starts_at),
        endsAt: (s.ends_at as string | null) ?? null,
        isManualOverride: Boolean(s.is_manual_override),
        rotationNotes: String(s.rotation_notes ?? ""),
        gameSlug: g?.slug ?? "",
        gameTitle: g?.title ?? "Unknown Game",
        totalPlays: Number(g?.total_plays ?? 0),
        totalVotes: Number(g?.total_votes ?? 0),
        gameType: g?.game_type ?? "coded",
      };
    }),
    eligibleSubmissions: (eligibleSubs ?? []).map((s: Record<string, unknown>) => {
      const g = s.game as {
        slug?: string;
        title?: string;
        game_type?: string;
        category?: string;
      } | null;
      const c = s.creator as {
        username?: string;
        display_name?: string;
      } | null;
      return {
        submissionId: String(s.id),
        gameId: String(s.game_id),
        state: s.state as SubmissionState,
        voteCount: Number(s.vote_count ?? 0),
        compositeRankScore: Number(s.composite_rank_score ?? 0),
        gameTitle: g?.title ?? "Untitled",
        gameSlug: g?.slug ?? "",
        gameType: g?.game_type ?? "coded",
        category: g?.category ?? "arcade",
        creatorHandle: c?.username ?? "creator",
      };
    }),
  };
}

export async function promoteSubmissionToSlot(params: {
  actorId: string;
  actorRole: UserRole;
  submissionId: string;
  slotNumber: number;
  slotKind: SlotKind;
  durationDays?: number | null;
  isManualOverride?: boolean;
  rotationNotes?: string;
  campaignId?: string | null;
}) {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase not configured.");

  const [config, { data: activeSlots }, { data: sub, error: subErr }] =
    await Promise.all([
      getSlotConfiguration(),
      db
        .from("game_slots")
        .select("id, slot_number, slot_kind, game_id, submission_id")
        .eq("is_active", true),
      db
        .from("game_submissions")
        .select("id, game_id, creator_id, state, game:games(title, slug)")
        .eq("id", params.submissionId)
        .single(),
    ]);

  if (subErr || !sub) {
    throw new Error("Submission not found.");
  }

  const check = validateSlotAssignment({
    slotNumber: params.slotNumber,
    slotKind: params.slotKind,
    activeSlots: (activeSlots ?? []) as Array<{
      slot_number: number;
      slot_kind: SlotKind;
    }>,
    config,
  });

  if (!check.ok) {
    throw new Error(check.error);
  }

  // If this slotNumber is currently occupied, archive the previous occupant cleanly
  const occupant = (activeSlots ?? []).find(
    (s: { slot_number: number }) => s.slot_number === params.slotNumber
  ) as
    | { id: string; game_id: string; submission_id: string | null }
    | undefined;

  if (occupant) {
    await archiveSlot({
      actorId: params.actorId,
      actorRole: params.actorRole,
      slotId: occupant.id,
      reason: `Replaced by newly promoted submission ${params.submissionId}`,
    });
  }

  // Also ensure this game doesn't already occupy another active slot
  const existingGameSlot = (activeSlots ?? []).find(
    (s: { game_id: string; slot_number: number }) =>
      s.game_id === sub.game_id && s.slot_number !== params.slotNumber
  ) as { id: string } | undefined;

  if (existingGameSlot) {
    await archiveSlot({
      actorId: params.actorId,
      actorRole: params.actorRole,
      slotId: existingGameSlot.id,
      reason: `Moved to slot #${params.slotNumber}`,
    });
  }

  const now = new Date();
  const endsAt =
    params.durationDays && params.durationDays > 0
      ? new Date(now.getTime() + params.durationDays * 86400 * 1000).toISOString()
      : null;

  const { data: createdSlot, error: slotErr } = await db
    .from("game_slots")
    .insert({
      slot_number: params.slotNumber,
      slot_kind: params.slotKind,
      game_id: sub.game_id,
      submission_id: sub.id,
      campaign_id: params.campaignId ?? null,
      assigned_by: params.actorId,
      starts_at: now.toISOString(),
      ends_at: endsAt,
      is_active: true,
      min_daily_plays_threshold: config.min_daily_plays_threshold,
      is_manual_override: Boolean(params.isManualOverride),
      rotation_notes: params.rotationNotes ?? "",
    })
    .select("id")
    .single();

  if (slotErr || !createdSlot) {
    throw new Error(slotErr?.message ?? "Failed to allocate platform slot.");
  }

  // Transition submission cleanly to FEATURED (recording APPROVED intermediate if coming from PENDING)
  const prevState = sub.state as SubmissionState;
  if (prevState === "PENDING") {
    await db.from("submission_state_transitions").insert({
      submission_id: sub.id,
      from_state: "PENDING",
      to_state: "APPROVED",
      actor_id: params.actorId,
      actor_role: params.actorRole,
      reason: "Approved by staff during slot promotion.",
    });
  }

  await db
    .from("game_submissions")
    .update({
      state: "FEATURED",
      approved_at: prevState === "PENDING" ? now.toISOString() : undefined,
      featured_at: now.toISOString(),
    })
    .eq("id", sub.id);

  await db.from("submission_state_transitions").insert({
    submission_id: sub.id,
    from_state: prevState === "PENDING" ? "APPROVED" : prevState,
    to_state: "FEATURED",
    actor_id: params.actorId,
    actor_role: params.actorRole,
    reason: `Promoted to Main Platform Slot #${params.slotNumber} (${params.slotKind}).`,
  });

  await db
    .from("games")
    .update({ status: "featured" })
    .eq("id", sub.game_id);

  // Award creator reputation & featured count
  const { data: cp } = await db
    .from("creator_profiles")
    .select("reputation_score, approved_games, featured_placements")
    .eq("user_id", sub.creator_id)
    .maybeSingle();

  if (cp) {
    await db
      .from("creator_profiles")
      .update({
        reputation_score: Number(cp.reputation_score ?? 0) + 100,
        approved_games: Number(cp.approved_games ?? 0) + (prevState === "PENDING" ? 1 : 0),
        featured_placements: Number(cp.featured_placements ?? 0) + 1,
      })
      .eq("user_id", sub.creator_id);
  }

  const gameMeta = sub.game as { title?: string; slug?: string } | null;

  await db.from("notifications").insert({
    user_id: sub.creator_id,
    category: "slot_promotion",
    title: `Promoted to Main Platform Slot #${params.slotNumber}!`,
    body: `"${gameMeta?.title ?? "Your game"}" is now live on the MOGG AI Main Arcade (+100 Creator Reputation).`,
    action_url: gameMeta?.slug ? `/games/${gameMeta.slug}` : "/",
  });

  // Mandatory immutable audit_logs entry
  await db.from("audit_logs").insert({
    actor_id: params.actorId,
    actor_role: params.actorRole,
    action: "slot.promote",
    target_type: "game_slot",
    target_id: createdSlot.id,
    reason: params.rotationNotes || `Promoted to slot #${params.slotNumber}`,
    after_state: {
      slot_number: params.slotNumber,
      slot_kind: params.slotKind,
      game_id: sub.game_id,
      submission_id: sub.id,
      ends_at: endsAt,
    },
  });

  return { slotId: createdSlot.id as string };
}

export async function archiveSlot(params: {
  actorId: string;
  actorRole: UserRole;
  slotId: string;
  reason: string;
}) {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase not configured.");

  const { data: slot, error } = await db
    .from("game_slots")
    .select("*")
    .eq("id", params.slotId)
    .single();

  if (error || !slot) {
    throw new Error("Slot not found.");
  }

  const now = new Date().toISOString();

  await db
    .from("game_slots")
    .update({
      is_active: false,
      archived_at: now,
      archived_reason: params.reason,
    })
    .eq("id", params.slotId);

  await db
    .from("games")
    .update({ status: "archived" })
    .eq("id", slot.game_id);

  if (slot.submission_id) {
    await db
      .from("game_submissions")
      .update({ state: "ARCHIVED", archived_at: now })
      .eq("id", slot.submission_id);

    await db.from("submission_state_transitions").insert({
      submission_id: slot.submission_id,
      from_state: "FEATURED",
      to_state: "ARCHIVED",
      actor_id: params.actorId,
      actor_role: params.actorRole,
      reason: params.reason,
    });
  }

  await db.from("audit_logs").insert({
    actor_id: params.actorId,
    actor_role: params.actorRole,
    action: "slot.archive",
    target_type: "game_slot",
    target_id: params.slotId,
    reason: params.reason,
    before_state: {
      slot_number: slot.slot_number,
      game_id: slot.game_id,
      is_active: true,
    },
    after_state: {
      is_active: false,
      archived_reason: params.reason,
    },
  });

  return { archived: true };
}

export async function runScheduledRotationSweep(params: {
  actorId: string;
  actorRole: UserRole;
}) {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase not configured.");

  const config = await getSlotConfiguration();
  const { data: activeSlots } = await db
    .from("game_slots")
    .select(
      "id, slot_number, slot_kind, game_id, submission_id, starts_at, ends_at, is_manual_override, min_daily_plays_threshold"
    )
    .eq("is_active", true);

  const oneDayAgo = new Date(Date.now() - 86400 * 1000).toISOString();
  const candidates: SlotRotationCandidate[] = [];

  for (const s of activeSlots ?? []) {
    const { count } = await db
      .from("game_sessions")
      .select("id", { count: "exact", head: true })
      .eq("game_id", s.game_id)
      .gte("started_at", oneDayAgo);

    candidates.push({
      id: String(s.id),
      slotNumber: Number(s.slot_number),
      slotKind: s.slot_kind as SlotKind,
      gameId: String(s.game_id),
      submissionId: (s.submission_id as string | null) ?? null,
      startsAt: String(s.starts_at),
      endsAt: (s.ends_at as string | null) ?? null,
      isManualOverride: Boolean(s.is_manual_override),
      minDailyPlaysThreshold: Number(s.min_daily_plays_threshold ?? 5),
      recentDailyPlays: count ?? 0,
    });
  }

  const archivedList = identifySlotsForRotation(candidates, new Date(), config);

  for (const entry of archivedList) {
    await archiveSlot({
      actorId: params.actorId,
      actorRole: params.actorRole,
      slotId: entry.slot.id,
      reason: entry.reason,
    });
  }

  return {
    evaluatedCount: candidates.length,
    archivedCount: archivedList.length,
    archivedSlotNumbers: archivedList.map((e) => e.slot.slotNumber),
  };
}

import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { calculateCompositeSelectionScore } from "@/services/voting.service";
import type { SubmissionState, UserRole } from "@/types/database";

export const moderationReviewSchema = z.object({
  submissionId: z.string().uuid(),
  securityPassed: z.boolean(),
  functionalityPassed: z.boolean(),
  originalityScore: z.number().int().min(1).max(10),
  technicalScore: z.number().int().min(1).max(10),
  editorialScore: z.number().int().min(1).max(10),
  decision: z.enum(["approve", "reject", "request_changes", "suspend"]),
  isStaffPick: z.boolean().optional(),
  notes: z.string().trim().max(2000).default(""),
});

export const disputeResolutionSchema = z.object({
  voteId: z.string().uuid(),
  resolution: z.enum(["active", "voided"]),
  reason: z.string().trim().min(3).max(500),
});

export const creatorSuspensionSchema = z.object({
  targetUserId: z.string().uuid(),
  suspend: z.boolean(),
  reason: z.string().trim().min(3).max(500),
});

export const platformSettingsPatchSchema = z.object({
  maxActiveSlots: z.number().int().min(1).max(100),
  defaultVotingPeriodDays: z.number().int().min(1).max(90),
});

export async function submitModerationReview(
  reviewerId: string,
  reviewerRole: UserRole,
  rawInput: unknown
) {
  const input = moderationReviewSchema.parse(rawInput);
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase not configured.");

  const { data: sub, error: subErr } = await db
    .from("game_submissions")
    .select(
      "id, game_id, creator_id, state, vote_count, game:games(title, total_plays)"
    )
    .eq("id", input.submissionId)
    .single();

  if (subErr || !sub) {
    throw new Error("Submission not found.");
  }

  // 1. Record formal review
  const { error: revErr } = await db.from("game_reviews").insert({
    submission_id: input.submissionId,
    reviewer_id: reviewerId,
    security_passed: input.securityPassed,
    functionality_passed: input.functionalityPassed,
    originality_score: input.originalityScore,
    technical_score: input.technicalScore,
    editorial_score: input.editorialScore,
    decision: input.decision,
    notes: input.notes,
  });

  if (revErr) throw new Error(revErr.message);

  // 2. Compute updated composite selection score
  const gameMeta = sub.game as { title?: string; total_plays?: number } | null;
  const normalizedVotes = Math.min(100, Number(sub.vote_count ?? 0) * 2);
  const normalizedEngagement = Math.min(
    100,
    Number(gameMeta?.total_plays ?? 0) * 2
  );
  const techOrigScore =
    ((input.technicalScore + input.originalityScore) / 2) * 10;
  const editorial100 = input.editorialScore * 10;

  const compositeScore = calculateCompositeSelectionScore({
    normalizedVotes,
    normalizedEngagement,
    technicalOriginalityScore: techOrigScore,
    editorialScore: editorial100,
  });

  const prevState = sub.state as SubmissionState;
  const nextState: SubmissionState =
    input.decision === "approve"
      ? "APPROVED"
      : input.decision === "suspend"
        ? "SUSPENDED"
        : "REJECTED";

  await db
    .from("game_submissions")
    .update({
      state: nextState,
      composite_rank_score: compositeScore,
      approved_at:
        nextState === "APPROVED" ? new Date().toISOString() : undefined,
      rejection_reason:
        nextState === "REJECTED" || nextState === "SUSPENDED"
          ? input.notes
          : null,
    })
    .eq("id", input.submissionId);

  await db.from("submission_state_transitions").insert({
    submission_id: input.submissionId,
    from_state: prevState,
    to_state: nextState,
    actor_id: reviewerId,
    actor_role: reviewerRole,
    reason: input.notes || `Moderation decision: ${input.decision}`,
  });

  // Update game status & optional Staff Pick flag
  const gamePatch: Record<string, unknown> = {};
  if (input.isStaffPick !== undefined) {
    gamePatch.is_staff_pick = input.isStaffPick;
  }
  if (nextState === "SUSPENDED") {
    gamePatch.status = "suspended";
  } else if (nextState === "APPROVED") {
    gamePatch.status = "waiting_room";
  }
  if (Object.keys(gamePatch).length > 0) {
    await db.from("games").update(gamePatch).eq("id", sub.game_id);
  }

  // Notify creator
  await db.from("notifications").insert({
    user_id: sub.creator_id,
    category: "moderation_review",
    title: `Moderation Review: "${gameMeta?.title ?? "Your Game"}" → ${nextState}`,
    body:
      input.notes ||
      `Your submission received a moderation decision of ${input.decision.toUpperCase()}.`,
    action_url: `/studio/submissions/${sub.id}`,
  });

  // Mandatory audit_logs entry
  await db.from("audit_logs").insert({
    actor_id: reviewerId,
    actor_role: reviewerRole,
    action: `moderation.${input.decision}`,
    target_type: "game_submission",
    target_id: input.submissionId,
    reason: input.notes || input.decision,
    before_state: { state: prevState },
    after_state: {
      state: nextState,
      composite_rank_score: compositeScore,
      is_staff_pick: input.isStaffPick,
    },
  });

  return { nextState, compositeScore };
}

export async function resolveVotingDispute(
  actorId: string,
  actorRole: UserRole,
  rawInput: unknown
) {
  const input = disputeResolutionSchema.parse(rawInput);
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Service role key required for dispute actions.");

  const { data: vote } = await admin
    .from("votes")
    .select("id, status, submission_id")
    .eq("id", input.voteId)
    .single();

  if (!vote) throw new Error("Vote record not found.");

  await admin
    .from("votes")
    .update({
      status: input.resolution,
      dispute_reason: input.reason,
      reviewed_by: actorId,
    })
    .eq("id", input.voteId);

  await admin.from("audit_logs").insert({
    actor_id: actorId,
    actor_role: actorRole,
    action: `vote.resolve_${input.resolution}`,
    target_type: "vote",
    target_id: input.voteId,
    reason: input.reason,
    before_state: { status: vote.status },
    after_state: { status: input.resolution },
  });

  return { voteId: input.voteId, status: input.resolution };
}

export async function setCreatorSuspension(
  actorId: string,
  actorRole: UserRole,
  rawInput: unknown
) {
  const input = creatorSuspensionSchema.parse(rawInput);
  if (input.targetUserId === actorId) {
    throw new Error("You cannot suspend your own administrative account.");
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Service role key required.");

  const { data: target } = await admin
    .from("users")
    .select("id, username, role, is_suspended")
    .eq("id", input.targetUserId)
    .single();

  if (!target) throw new Error("User not found.");
  if (target.role === "admin" && actorRole !== "admin") {
    throw new Error("Only admins can modify admin accounts.");
  }

  await admin
    .from("users")
    .update({
      is_suspended: input.suspend,
      suspended_reason: input.suspend ? input.reason : null,
      suspended_at: input.suspend ? new Date().toISOString() : null,
    })
    .eq("id", input.targetUserId);

  await admin.from("audit_logs").insert({
    actor_id: actorId,
    actor_role: actorRole,
    action: input.suspend ? "user.suspend" : "user.reinstate",
    target_type: "user",
    target_id: input.targetUserId,
    reason: input.reason,
    before_state: { is_suspended: target.is_suspended },
    after_state: { is_suspended: input.suspend },
  });

  return { userId: input.targetUserId, isSuspended: input.suspend };
}

export async function updatePlatformSettings(
  actorId: string,
  actorRole: UserRole,
  rawInput: unknown
) {
  const input = platformSettingsPatchSchema.parse(rawInput);
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Service role key required.");

  const [{ data: slotRow }, { data: voteRow }] = await Promise.all([
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", "slot_configuration")
      .maybeSingle(),
    admin
      .from("platform_settings")
      .select("value")
      .eq("key", "voting_configuration")
      .maybeSingle(),
  ]);

  const newSlotCfg = {
    ...((slotRow?.value as Record<string, unknown>) ?? {}),
    max_active_slots: input.maxActiveSlots,
  };
  const newVoteCfg = {
    ...((voteRow?.value as Record<string, unknown>) ?? {}),
    default_voting_period_days: input.defaultVotingPeriodDays,
  };

  await Promise.all([
    admin
      .from("platform_settings")
      .update({
        value: newSlotCfg,
        updated_by: actorId,
        updated_at: new Date().toISOString(),
      })
      .eq("key", "slot_configuration"),
    admin
      .from("platform_settings")
      .update({
        value: newVoteCfg,
        updated_by: actorId,
        updated_at: new Date().toISOString(),
      })
      .eq("key", "voting_configuration"),
  ]);

  await admin.from("audit_logs").insert({
    actor_id: actorId,
    actor_role: actorRole,
    action: "settings.update",
    target_type: "platform_settings",
    target_id: "slot_and_voting_configuration",
    reason: `Updated max_active_slots=${input.maxActiveSlots}, voting_days=${input.defaultVotingPeriodDays}`,
    after_state: {
      max_active_slots: input.maxActiveSlots,
      default_voting_period_days: input.defaultVotingPeriodDays,
    },
  });

  return { ok: true };
}

export async function getAdminGovernanceOverview() {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) {
    return {
      platformStats: {
        totalUsers: 0,
        totalGames: 0,
        totalSessions: 0,
        totalActiveVotes: 0,
        flaggedVotesCount: 0,
      },
      moderationQueue: [],
      flaggedVotes: [],
      creatorsList: [],
      defaultVotingDays: 14,
    };
  }

  const [
    { count: totalUsers },
    { count: totalGames },
    { count: totalSessions },
    { count: totalActiveVotes },
    { data: flaggedVotesRows },
    { data: queueRows },
    { data: creatorsRows },
    { data: voteCfgRow },
  ] = await Promise.all([
    db.from("users").select("id", { count: "exact", head: true }),
    db.from("games").select("id", { count: "exact", head: true }),
    db.from("game_sessions").select("id", { count: "exact", head: true }),
    db
      .from("votes")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    db
      .from("votes")
      .select(
        "id, submission_id, status, dispute_reason, account_age_hours, created_at, user:users!votes_user_id_fkey(username), game:games(title)"
      )
      .in("status", ["flagged", "disputed"])
      .order("created_at", { ascending: false })
      .limit(25),
    db
      .from("game_submissions")
      .select(
        "id, game_id, state, vote_count, validation_report, submitted_at, game:games(slug, title, game_type, is_staff_pick), creator:users!game_submissions_creator_id_fkey(username)"
      )
      .in("state", ["PENDING", "APPROVED", "SUBMITTED"])
      .order("submitted_at", { ascending: false })
      .limit(30),
    db
      .from("users")
      .select("id, username, display_name, role, is_suspended, suspended_reason, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
    db
      .from("platform_settings")
      .select("value")
      .eq("key", "voting_configuration")
      .maybeSingle(),
  ]);

  return {
    platformStats: {
      totalUsers: totalUsers ?? 0,
      totalGames: totalGames ?? 0,
      totalSessions: totalSessions ?? 0,
      totalActiveVotes: totalActiveVotes ?? 0,
      flaggedVotesCount: (flaggedVotesRows ?? []).length,
    },
    moderationQueue: (queueRows ?? []).map((r: Record<string, unknown>) => {
      const g = r.game as {
        slug?: string;
        title?: string;
        game_type?: string;
        is_staff_pick?: boolean;
      } | null;
      const c = r.creator as { username?: string } | null;
      return {
        submissionId: String(r.id),
        state: r.state as SubmissionState,
        voteCount: Number(r.vote_count ?? 0),
        gameSlug: g?.slug ?? "",
        gameTitle: g?.title ?? "Untitled",
        gameType: g?.game_type ?? "coded",
        isStaffPick: Boolean(g?.is_staff_pick),
        creatorHandle: c?.username ?? "creator",
        validationPassed: Boolean(
          (r.validation_report as { passed?: boolean } | null)?.passed
        ),
      };
    }),
    flaggedVotes: (flaggedVotesRows ?? []).map((v: Record<string, unknown>) => ({
      voteId: String(v.id),
      status: String(v.status),
      disputeReason: String(v.dispute_reason ?? "Flagged by anti-abuse"),
      accountAgeHours: Number(v.account_age_hours ?? 0),
      voterUsername:
        (v.user as { username?: string } | null)?.username ?? "user",
      gameTitle: (v.game as { title?: string } | null)?.title ?? "Game",
      createdAt: String(v.created_at),
    })),
    creatorsList: (creatorsRows ?? []).map((u: Record<string, unknown>) => ({
      id: String(u.id),
      username: String(u.username),
      displayName: String(u.display_name),
      role: String(u.role),
      isSuspended: Boolean(u.is_suspended),
      suspendedReason: (u.suspended_reason as string | null) ?? null,
    })),
    defaultVotingDays: Number(
      (voteCfgRow?.value as { default_voting_period_days?: number } | null)
        ?.default_voting_period_days ?? 14
    ),
  };
}

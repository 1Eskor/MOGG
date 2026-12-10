import { randomBytes } from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  assertValidStateTransition,
  createDraftSchema,
  registerAssetSchema,
  slugifyGameTitle,
  updateDraftSchema,
} from "@/lib/validation/submissions";
import { createPresignedAssetDownload } from "@/services/storage.service";
import {
  validateAiMediaSubmission,
  validateGamePackageZip,
  type ValidationReport,
} from "@/services/validator.service";
import type {
  GameType,
  SubmissionState,
  UserRole,
} from "@/types/database";

export interface CreatorSubmissionListItem {
  submissionId: string;
  gameId: string;
  versionId: string;
  slug: string;
  title: string;
  shortDescription: string;
  category: string;
  gameType: GameType;
  versionString: string;
  state: SubmissionState;
  voteCount: number;
  rightsConfirmed: boolean;
  thumbnailUrl: string | null;
  submittedAt: string | null;
  updatedAt: string;
}

export interface SubmissionDetailPayload {
  submission: {
    id: string;
    game_id: string;
    version_id: string;
    creator_id: string;
    state: SubmissionState;
    voting_starts_at: string | null;
    voting_ends_at: string | null;
    validation_report: ValidationReport | Record<string, unknown>;
    vote_count: number;
    rights_confirmed: boolean;
    rejection_reason: string | null;
    submitted_at: string | null;
    created_at: string;
    updated_at: string;
  };
  game: {
    id: string;
    slug: string;
    title: string;
    short_description: string;
    description: string;
    rules: string;
    category: string;
    game_type: GameType;
    status: string;
    thumbnail_asset_id: string | null;
    preview_video_asset_id: string | null;
    rights_declaration: Record<string, unknown>;
  };
  version: {
    id: string;
    version_string: string;
    changelog: string;
    package_asset_id: string | null;
    entry_file: string;
    runtime_manifest: Record<string, unknown>;
    validation_status: string;
  };
  assets: Array<{
    id: string;
    asset_kind: string;
    file_name: string;
    r2_key: string;
    public_url: string | null;
    mime_type: string;
    byte_size: number;
    sha256_hash: string | null;
    created_at: string;
  }>;
  transitions: Array<{
    id: string;
    from_state: SubmissionState | null;
    to_state: SubmissionState;
    actor_role: UserRole | null;
    reason: string | null;
    created_at: string;
  }>;
}

function buildDefaultManifest(gameType: GameType): Record<string, unknown> {
  if (gameType === "ai_media") {
    return {
      schemaVersion: "1.0",
      gameType: "ai_media",
      runtime: {
        engine: "mogg-media-tree",
        version: "1.0.0",
        entry: "outcomes.json",
        viewport: { width: 1280, height: 720 },
      },
      capabilities: {
        audio: true,
        pointer: true,
        keyboard: false,
        gamepad: false,
      },
      limits: {
        maxBundleBytes: 10 * 1024 * 1024,
        maxMemoryMB: 128,
        maxSessionMinutes: 20,
      },
      assets: [],
      aiMediaGraph: {
        startNodeId: "intro",
        nodes: [
          {
            id: "intro",
            label: "Opening Scene",
            prompt: "Choose your first absurd move",
            videoUrl: "",
            choices: [],
            isEnding: true,
          },
        ],
      },
    };
  }

  return {
    schemaVersion: "1.0",
    gameType,
    runtime: {
      engine: "phaser",
      version: "3.80.1",
      entry: "index.js",
      viewport: { width: 960, height: 540 },
    },
    capabilities: {
      audio: true,
      pointer: true,
      keyboard: true,
      gamepad: false,
    },
    limits: {
      maxBundleBytes: 50 * 1024 * 1024,
      maxMemoryMB: 256,
      maxSessionMinutes: 20,
    },
    assets: [],
  };
}

export async function createGameDraft(
  creatorId: string,
  creatorRole: UserRole,
  rawInput: unknown
) {
  const input = createDraftSchema.parse(rawInput);
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured in .env.local.");
  }

  const baseSlug = slugifyGameTitle(input.title);
  const suffix = randomBytes(3).toString("hex");
  const slug = `${baseSlug}-${suffix}`;

  const { data: game, error: gameErr } = await supabase
    .from("games")
    .insert({
      slug,
      creator_id: creatorId,
      title: input.title,
      short_description: input.shortDescription,
      description: input.description,
      rules: input.rules,
      category: input.category,
      game_type: input.gameType,
      status: "draft",
      rights_declaration: {
        confirmed: input.rightsConfirmed,
        notes: input.rightsNotes,
        declaredAt: input.rightsConfirmed ? new Date().toISOString() : null,
      },
    })
    .select("id, slug")
    .single();

  if (gameErr || !game) {
    throw new Error(gameErr?.message ?? "Failed to create game draft.");
  }

  const defaultManifest = buildDefaultManifest(input.gameType);

  const { data: version, error: versionErr } = await supabase
    .from("game_versions")
    .insert({
      game_id: game.id,
      version_string: input.versionString,
      entry_file: input.gameType === "ai_media" ? "outcomes.json" : "index.js",
      runtime_manifest: defaultManifest,
      validation_status: "pending",
    })
    .select("id")
    .single();

  if (versionErr || !version) {
    throw new Error(versionErr?.message ?? "Failed to create initial game version.");
  }

  await supabase
    .from("games")
    .update({ active_version_id: version.id })
    .eq("id", game.id);

  const { data: submission, error: subErr } = await supabase
    .from("game_submissions")
    .insert({
      game_id: game.id,
      version_id: version.id,
      creator_id: creatorId,
      state: "DRAFT",
      rights_confirmed: input.rightsConfirmed,
    })
    .select("id")
    .single();

  if (subErr || !submission) {
    throw new Error(subErr?.message ?? "Failed to create submission record.");
  }

  await supabase.from("submission_state_transitions").insert({
    submission_id: submission.id,
    from_state: null,
    to_state: "DRAFT",
    actor_id: creatorId,
    actor_role: creatorRole,
    reason: "Creator initialized new game submission draft.",
  });

  return {
    submissionId: submission.id as string,
    gameId: game.id as string,
    versionId: version.id as string,
    slug: game.slug as string,
  };
}

export async function updateGameDraft(
  creatorId: string,
  submissionId: string,
  rawInput: unknown
) {
  const input = updateDraftSchema.parse(rawInput);
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const { data: sub, error: subErr } = await supabase
    .from("game_submissions")
    .select("id, game_id, version_id, creator_id, state")
    .eq("id", submissionId)
    .single();

  if (subErr || !sub) {
    throw new Error("Submission not found.");
  }
  if (sub.creator_id !== creatorId) {
    throw new Error("You do not have permission to edit this submission.");
  }
  if (sub.state !== "DRAFT") {
    throw new Error(
      `Submission is in state "${sub.state}" and cannot be edited unless reopened to DRAFT.`
    );
  }

  const gamePatch: Record<string, unknown> = {};
  if (input.title !== undefined) gamePatch.title = input.title;
  if (input.shortDescription !== undefined)
    gamePatch.short_description = input.shortDescription;
  if (input.description !== undefined) gamePatch.description = input.description;
  if (input.rules !== undefined) gamePatch.rules = input.rules;
  if (input.category !== undefined) gamePatch.category = input.category;
  if (input.gameType !== undefined) gamePatch.game_type = input.gameType;
  if (input.thumbnailAssetId !== undefined)
    gamePatch.thumbnail_asset_id = input.thumbnailAssetId;
  if (input.previewVideoAssetId !== undefined)
    gamePatch.preview_video_asset_id = input.previewVideoAssetId;
  if (input.rightsConfirmed !== undefined || input.rightsNotes !== undefined) {
    gamePatch.rights_declaration = {
      confirmed: Boolean(input.rightsConfirmed),
      notes: input.rightsNotes ?? "",
      declaredAt: input.rightsConfirmed ? new Date().toISOString() : null,
    };
  }

  if (Object.keys(gamePatch).length > 0) {
    const { error } = await supabase
      .from("games")
      .update(gamePatch)
      .eq("id", sub.game_id);
    if (error) throw new Error(error.message);
  }

  const versionPatch: Record<string, unknown> = {};
  if (input.versionString !== undefined)
    versionPatch.version_string = input.versionString;
  if (input.changelog !== undefined) versionPatch.changelog = input.changelog;
  if (input.packageAssetId !== undefined)
    versionPatch.package_asset_id = input.packageAssetId;
  if (input.runtimeManifest !== undefined)
    versionPatch.runtime_manifest = input.runtimeManifest;

  if (Object.keys(versionPatch).length > 0) {
    const { error } = await supabase
      .from("game_versions")
      .update(versionPatch)
      .eq("id", sub.version_id);
    if (error) throw new Error(error.message);
  }

  if (input.rightsConfirmed !== undefined) {
    const { error } = await supabase
      .from("game_submissions")
      .update({ rights_confirmed: input.rightsConfirmed })
      .eq("id", sub.id);
    if (error) throw new Error(error.message);
  }

  return { submissionId: sub.id as string, updated: true };
}

export async function registerUploadedAsset(
  uploaderId: string,
  rawInput: unknown
) {
  const input = registerAssetSchema.parse(rawInput);
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }

  const { data: asset, error: assetErr } = await supabase
    .from("game_assets")
    .insert({
      game_id: input.gameId,
      version_id: input.versionId ?? null,
      uploader_id: uploaderId,
      asset_kind: input.assetKind,
      file_name: input.fileName,
      r2_bucket: input.r2Bucket,
      r2_key: input.r2Key,
      public_url: input.publicUrl ?? null,
      mime_type: input.mimeType,
      byte_size: input.byteSize,
      sha256_hash: input.sha256Hash ?? null,
      rights_confirmed: input.rightsConfirmed,
    })
    .select("*")
    .single();

  if (assetErr || !asset) {
    throw new Error(assetErr?.message ?? "Failed to record uploaded asset.");
  }

  // Link primary asset pointers automatically
  if (input.assetKind === "thumbnail") {
    await supabase
      .from("games")
      .update({ thumbnail_asset_id: asset.id })
      .eq("id", input.gameId)
      .eq("creator_id", uploaderId);
  } else if (input.assetKind === "preview_video") {
    await supabase
      .from("games")
      .update({ preview_video_asset_id: asset.id })
      .eq("id", input.gameId)
      .eq("creator_id", uploaderId);
  } else if (input.assetKind === "game_package" && input.versionId) {
    await supabase
      .from("game_versions")
      .update({
        package_asset_id: asset.id,
        sha256_hash: input.sha256Hash ?? null,
      })
      .eq("id", input.versionId);
  }

  return asset;
}

async function recordStateStep(params: {
  submissionId: string;
  fromState: SubmissionState;
  toState: SubmissionState;
  actorId: string;
  actorRole: UserRole;
  reason: string;
  extraFields?: Record<string, unknown>;
}) {
  assertValidStateTransition(params.fromState, params.toState);
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Database client unavailable.");

  const { error: updErr } = await db
    .from("game_submissions")
    .update({
      state: params.toState,
      ...(params.extraFields ?? {}),
    })
    .eq("id", params.submissionId);

  if (updErr) {
    throw new Error(`State transition failed: ${updErr.message}`);
  }

  const { error: logErr } = await db
    .from("submission_state_transitions")
    .insert({
      submission_id: params.submissionId,
      from_state: params.fromState,
      to_state: params.toState,
      actor_id: params.actorId,
      actor_role: params.actorRole,
      reason: params.reason,
    });

  if (logErr) {
    throw new Error(`Failed to record transition audit: ${logErr.message}`);
  }
}

export async function submitDraftForValidation(
  creatorId: string,
  creatorRole: UserRole,
  submissionId: string
): Promise<{
  finalState: "PENDING" | "REJECTED";
  report: ValidationReport;
}> {
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase is not configured.");

  const { data: sub, error: subErr } = await db
    .from("game_submissions")
    .select(
      "*, game:games(*), version:game_versions(*, package_asset:game_assets!game_versions_package_asset_id_fkey(*))"
    )
    .eq("id", submissionId)
    .single();

  if (subErr || !sub) {
    throw new Error("Submission not found.");
  }
  if (sub.creator_id !== creatorId) {
    throw new Error("Only the submission owner can submit this draft.");
  }
  if (sub.state !== "DRAFT") {
    throw new Error(
      `Only DRAFT submissions can be submitted (current state: ${sub.state}).`
    );
  }
  if (!sub.rights_confirmed) {
    throw new Error(
      "You must confirm the Rights Declaration before submitting your game."
    );
  }

  const game = sub.game as Record<string, unknown>;
  const version = sub.version as Record<string, unknown>;
  const gameType = game.game_type as GameType;

  // Step 1: DRAFT -> SUBMITTED
  await recordStateStep({
    submissionId,
    fromState: "DRAFT",
    toState: "SUBMITTED",
    actorId: creatorId,
    actorRole: creatorRole,
    reason: "Creator submitted game for technical validation.",
    extraFields: { submitted_at: new Date().toISOString() },
  });

  // Step 2: SUBMITTED -> VALIDATING
  await recordStateStep({
    submissionId,
    fromState: "SUBMITTED",
    toState: "VALIDATING",
    actorId: creatorId,
    actorRole: creatorRole,
    reason: "Automated package, manifest, and security validation started.",
  });

  // Step 3: Run Automated Validation
  let report: ValidationReport;
  const manifestObj = (version.runtime_manifest ?? {}) as Record<
    string,
    unknown
  >;

  if (gameType === "ai_media") {
    report = validateAiMediaSubmission(manifestObj.aiMediaGraph);
  } else {
    const pkgAsset = version.package_asset as {
      r2_key?: string;
    } | null;

    if (!pkgAsset?.r2_key) {
      report = {
        passed: false,
        gameType,
        checks: [
          {
            code: "PACKAGE_REQUIRED",
            label: "Executable Game Package (.zip)",
            passed: false,
            detail:
              "Upload a .zip game bundle containing mogg.manifest.json and your Phaser entry script before submitting.",
          },
        ],
        errors: ["Missing uploaded .zip game package."],
        warnings: [],
        fileCount: 0,
        totalUncompressedBytes: 0,
        entryFile: null,
        manifest: null,
        scannedAt: new Date().toISOString(),
      };
    } else {
      const signedDownloadUrl = await createPresignedAssetDownload(
        pkgAsset.r2_key,
        180
      );
      const res = await fetch(signedDownloadUrl);
      if (!res.ok) {
        throw new Error(
          `Failed to download package from R2 for validation (HTTP ${res.status}).`
        );
      }
      const arrayBuf = await res.arrayBuffer();
      report = await validateGamePackageZip(arrayBuf, gameType);
    }
  }

  // Update version validation_status and verified manifest
  await db
    .from("game_versions")
    .update({
      validation_status: report.passed ? "passed" : "failed",
      ...(report.manifest
        ? {
            entry_file: report.manifest.runtime.entry,
            runtime_manifest: {
              ...manifestObj,
              ...report.manifest,
            },
          }
        : {}),
    })
    .eq("id", sub.version_id);

  if (report.passed) {
    // Load configurable voting period from platform_settings
    const { data: voteCfgRow } = await db
      .from("platform_settings")
      .select("value")
      .eq("key", "voting_configuration")
      .maybeSingle();

    const votingDays = Number(
      (voteCfgRow?.value as { default_voting_period_days?: number } | null)
        ?.default_voting_period_days ?? 14
    );

    const now = new Date();
    const votingEnds = new Date(
      now.getTime() + votingDays * 24 * 60 * 60 * 1000
    );

    await recordStateStep({
      submissionId,
      fromState: "VALIDATING",
      toState: "PENDING",
      actorId: creatorId,
      actorRole: creatorRole,
      reason:
        "Passed automated technical & security validation. Entered Waiting Room queue.",
      extraFields: {
        validation_report: report,
        voting_starts_at: now.toISOString(),
        voting_ends_at: votingEnds.toISOString(),
        rejection_reason: null,
      },
    });

    await db
      .from("games")
      .update({ status: "waiting_room" })
      .eq("id", sub.game_id);

    // Refresh creator total_submissions count
    const { count: subCount } = await db
      .from("game_submissions")
      .select("id", { count: "exact", head: true })
      .eq("creator_id", creatorId)
      .neq("state", "DRAFT");

    await db
      .from("creator_profiles")
      .update({ total_submissions: subCount ?? 1 })
      .eq("user_id", creatorId);

    await db.from("notifications").insert({
      user_id: creatorId,
      category: "submission_state",
      title: `"${String(game.title)}" Entered the Waiting Room!`,
      body: "Your submission passed automated security & manifest validation and is now live in the Waiting Room for community previews and votes.",
      action_url: `/studio/submissions/${submissionId}`,
    });

    return { finalState: "PENDING", report };
  }

  const rejectionSummary = report.errors.join(" | ");
  await recordStateStep({
    submissionId,
    fromState: "VALIDATING",
    toState: "REJECTED",
    actorId: creatorId,
    actorRole: creatorRole,
    reason: `Automated validation failed: ${rejectionSummary}`,
    extraFields: {
      validation_report: report,
      rejection_reason: rejectionSummary,
    },
  });

  await db.from("notifications").insert({
    user_id: creatorId,
    category: "submission_state",
    title: `Validation Issues on "${String(game.title)}"`,
    body: `Automated validation flagged ${report.errors.length} issue(s). Reopen your draft in Creator Studio to resolve and resubmit.`,
    action_url: `/studio/submissions/${submissionId}`,
  });

  return { finalState: "REJECTED", report };
}

export async function reopenRejectedSubmission(
  creatorId: string,
  creatorRole: UserRole,
  submissionId: string
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data: sub } = await supabase
    .from("game_submissions")
    .select("id, creator_id, state")
    .eq("id", submissionId)
    .single();

  if (!sub || sub.creator_id !== creatorId) {
    throw new Error("Submission not found.");
  }

  await recordStateStep({
    submissionId,
    fromState: sub.state as SubmissionState,
    toState: "DRAFT",
    actorId: creatorId,
    actorRole: creatorRole,
    reason: "Creator reopened rejected submission for revision.",
  });

  return { submissionId, state: "DRAFT" as const };
}

export async function listCreatorSubmissions(
  creatorId: string
): Promise<CreatorSubmissionListItem[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("game_submissions")
    .select(
      "id, game_id, version_id, state, vote_count, rights_confirmed, submitted_at, updated_at, game:games(slug, title, short_description, category, game_type, thumbnail:game_assets!fk_games_thumbnail_asset(public_url)), version:game_versions(version_string)"
    )
    .eq("creator_id", creatorId)
    .order("updated_at", { ascending: false });

  return (data ?? [])
    .filter((row: Record<string, unknown>) => Boolean(row.game))
    .map((row: Record<string, unknown>) => {
      const g = row.game as Record<string, unknown>;
      const v = row.version as { version_string?: string } | null;
      const thumb = g.thumbnail as { public_url?: string | null } | null;

      return {
        submissionId: String(row.id),
        gameId: String(row.game_id),
        versionId: String(row.version_id),
        slug: String(g.slug),
        title: String(g.title),
        shortDescription: String(g.short_description ?? ""),
        category: String(g.category ?? "arcade"),
        gameType: (g.game_type as GameType) ?? "coded",
        versionString: v?.version_string ?? "1.0.0",
        state: row.state as SubmissionState,
        voteCount: Number(row.vote_count ?? 0),
        rightsConfirmed: Boolean(row.rights_confirmed),
        thumbnailUrl: thumb?.public_url ?? null,
        submittedAt: (row.submitted_at as string | null) ?? null,
        updatedAt: String(row.updated_at),
      };
    });
}

export async function getCreatorSubmissionDetail(
  userId: string,
  submissionId: string,
  isStaff = false
): Promise<SubmissionDetailPayload | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: sub } = await supabase
    .from("game_submissions")
    .select("*")
    .eq("id", submissionId)
    .maybeSingle();

  if (!sub) return null;
  if (sub.creator_id !== userId && !isStaff) return null;

  const [{ data: game }, { data: version }, { data: assets }, { data: transitions }] =
    await Promise.all([
      supabase.from("games").select("*").eq("id", sub.game_id).single(),
      supabase
        .from("game_versions")
        .select("*")
        .eq("id", sub.version_id)
        .single(),
      supabase
        .from("game_assets")
        .select("*")
        .eq("game_id", sub.game_id)
        .order("created_at", { ascending: false }),
      supabase
        .from("submission_state_transitions")
        .select("id, from_state, to_state, actor_role, reason, created_at")
        .eq("submission_id", sub.id)
        .order("created_at", { ascending: false }),
    ]);

  if (!game || !version) return null;

  return {
    submission: sub as SubmissionDetailPayload["submission"],
    game: game as SubmissionDetailPayload["game"],
    version: version as SubmissionDetailPayload["version"],
    assets: (assets ?? []) as SubmissionDetailPayload["assets"],
    transitions: (transitions ?? []) as SubmissionDetailPayload["transitions"],
  };
}

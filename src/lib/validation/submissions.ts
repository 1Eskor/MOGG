import { z } from "zod";
import type { SubmissionState } from "@/types/database";

export const ALLOWED_SUBMISSION_TRANSITIONS: Record<
  SubmissionState,
  readonly SubmissionState[]
> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["VALIDATING", "REJECTED"],
  VALIDATING: ["PENDING", "REJECTED"],
  PENDING: ["APPROVED", "REJECTED", "SUSPENDED"],
  APPROVED: ["FEATURED", "ARCHIVED", "SUSPENDED", "REJECTED"],
  FEATURED: ["ARCHIVED", "SUSPENDED"],
  ARCHIVED: ["FEATURED"],
  REJECTED: ["DRAFT"],
  SUSPENDED: ["PENDING", "ARCHIVED"],
};

export function canTransitionSubmissionState(
  from: SubmissionState,
  to: SubmissionState
): boolean {
  return ALLOWED_SUBMISSION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertValidStateTransition(
  from: SubmissionState,
  to: SubmissionState
): void {
  if (!canTransitionSubmissionState(from, to)) {
    throw new Error(
      `Invalid submission state transition: ${from} -> ${to}. Permitted next states: ${ALLOWED_SUBMISSION_TRANSITIONS[from].join(", ") || "none"}.`
    );
  }
}

export const GAME_CATEGORIES = [
  "arcade",
  "physics",
  "racing",
  "absurd-ai",
  "puzzle",
  "survival",
  "strategy",
  "chaos-sim",
] as const;

export const aiMediaOutcomeNodeSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(80),
  prompt: z.string().min(1).max(200),
  videoUrl: z.string().url("Provide a valid video URL for each outcome node."),
  choices: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        nextNodeId: z.string().min(1).max(40),
        pointsDelta: z.number().int().min(-1000).max(1000).default(10),
      })
    )
    .max(4)
    .default([]),
  isEnding: z.boolean().default(false),
});

export const aiMediaGraphSchema = z.object({
  startNodeId: z.string().min(1),
  nodes: z.array(aiMediaOutcomeNodeSchema).min(1).max(25),
});

export type AiMediaOutcomeNode = z.infer<typeof aiMediaOutcomeNodeSchema>;
export type AiMediaGraph = z.infer<typeof aiMediaGraphSchema>;

export const createDraftSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Game title must be at least 2 characters.")
    .max(100, "Game title must be 100 characters or fewer."),
  shortDescription: z
    .string()
    .trim()
    .min(10, "Short description must be at least 10 characters.")
    .max(220, "Short description must be 220 characters or fewer."),
  description: z.string().trim().max(5000).default(""),
  rules: z.string().trim().max(4000).default(""),
  category: z.enum(GAME_CATEGORIES).default("arcade"),
  gameType: z.enum(["ai_media", "coded", "hybrid"]),
  versionString: z
    .string()
    .trim()
    .regex(
      /^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?$/,
      "Use semantic versioning (e.g., 1.0.0)."
    )
    .default("1.0.0"),
  rightsConfirmed: z.boolean().default(false),
  rightsNotes: z.string().trim().max(500).default(""),
});

export const updateDraftSchema = createDraftSchema.partial().extend({
  changelog: z.string().trim().max(1500).optional(),
  thumbnailAssetId: z.string().uuid().nullable().optional(),
  previewVideoAssetId: z.string().uuid().nullable().optional(),
  packageAssetId: z.string().uuid().nullable().optional(),
  runtimeManifest: z.record(z.unknown()).optional(),
});

export const registerAssetSchema = z.object({
  gameId: z.string().uuid(),
  versionId: z.string().uuid().optional(),
  assetKind: z.enum([
    "thumbnail",
    "preview_video",
    "demo_media",
    "game_package",
    "hybrid_asset",
    "licensed_collab",
  ]),
  fileName: z.string().min(1).max(160),
  r2Bucket: z.string().min(1),
  r2Key: z.string().min(1),
  publicUrl: z.string().url().nullable().optional(),
  mimeType: z.string().min(3),
  byteSize: z.number().int().positive(),
  sha256Hash: z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .optional(),
  rightsConfirmed: z.boolean().default(true),
});

export function slugifyGameTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base.length >= 2 ? base : "mogg-game";
}

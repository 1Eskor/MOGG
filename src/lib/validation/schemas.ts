import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters.")
  .max(30, "Username must be 30 characters or fewer.")
  .regex(
    /^[a-z0-9_]+$/,
    "Username may only contain lowercase letters, numbers, and underscores."
  );

export const creatorHandleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Handle must be at least 3 characters.")
  .max(30, "Handle must be 30 characters or fewer.")
  .regex(
    /^[a-z0-9_-]+$/,
    "Creator handle may only contain lowercase letters, numbers, underscores, and hyphens."
  );

export const signUpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be 72 characters or fewer."),
  username: usernameSchema,
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(60, "Display name must be 60 characters or fewer."),
});

export const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(60, "Display name must be 60 characters or fewer."),
  bio: z
    .string()
    .trim()
    .max(500, "Bio must be 500 characters or fewer.")
    .default(""),
  avatarUrl: z
    .string()
    .trim()
    .url("Avatar URL must be a valid https:// URL.")
    .optional()
    .or(z.literal("")),
  handle: creatorHandleSchema,
  headline: z
    .string()
    .trim()
    .max(140, "Headline must be 140 characters or fewer.")
    .default(""),
  studioBio: z
    .string()
    .trim()
    .max(2000, "Studio bio must be 2000 characters or fewer.")
    .default(""),
  websiteUrl: z
    .string()
    .trim()
    .url("Website URL must be a valid https:// URL.")
    .optional()
    .or(z.literal("")),
});

export const runtimeManifestSchema = z.object({
  schemaVersion: z.literal("1.0"),
  gameType: z.enum(["ai_media", "coded", "hybrid"]),
  runtime: z.object({
    engine: z.enum(["phaser", "mogg-media-tree"]),
    version: z.string().min(1),
    entry: z
      .string()
      .min(1)
      .refine(
        (val) => !val.includes("..") && !val.startsWith("/"),
        "Entry path must be a safe relative path inside the package."
      ),
    viewport: z.object({
      width: z.number().int().min(320).max(3840),
      height: z.number().int().min(240).max(2160),
    }),
  }),
  capabilities: z.object({
    audio: z.boolean(),
    pointer: z.boolean(),
    keyboard: z.boolean(),
    gamepad: z.boolean(),
  }),
  limits: z.object({
    maxBundleBytes: z
      .number()
      .int()
      .positive()
      .max(50 * 1024 * 1024),
    maxMemoryMB: z.number().int().min(32).max(512),
    maxSessionMinutes: z.number().int().min(1).max(60),
  }),
  assets: z.array(
    z.object({
      path: z
        .string()
        .min(1)
        .refine(
          (p) => !p.includes("..") && !p.startsWith("/"),
          "Asset path must be relative without '..' traversal."
        ),
      sha256: z
        .string()
        .regex(/^[a-f0-9]{64}$/i)
        .optional(),
      bytes: z.number().int().nonnegative().optional(),
    })
  ),
});

export const presignedUploadRequestSchema = z.object({
  assetKind: z.enum([
    "thumbnail",
    "preview_video",
    "demo_media",
    "game_package",
    "hybrid_asset",
    "licensed_collab",
  ]),
  gameId: z.string().uuid().optional(),
  fileName: z.string().min(1).max(160),
  mimeType: z.string().min(3).max(120),
  byteSize: z.number().int().positive(),
  sha256Hash: z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .optional(),
});

import { describe, expect, it, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  getEnvHealthStatus,
  isR2Configured,
  isSupabaseConfigured,
} from "@/lib/env";
import {
  profileUpdateSchema,
  runtimeManifestSchema,
  signUpSchema,
} from "@/lib/validation/schemas";
import {
  buildR2ObjectKey,
  sanitizeUploadFileName,
  validateUploadPolicy,
} from "@/services/storage.service";
import { resolveReputationTier } from "@/services/profiles.service";
import { isStaffRole } from "@/services/auth.service";

describe("Phase 1 — Environment & Placeholder Guardrails", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("treats unset or .env.example placeholder credentials as unconfigured", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "https://your-project-ref.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "your-supabase-anon-key";
    process.env.R2_ACCOUNT_ID = "your-cloudflare-account-id";

    expect(isSupabaseConfigured()).toBe(false);
    expect(isR2Configured()).toBe(false);

    const status = getEnvHealthStatus();
    expect(status.supabasePublicReady).toBe(false);
    expect(status.r2Ready).toBe(false);
    expect(status.missingVariables).toContain("NEXT_PUBLIC_SUPABASE_URL");
  });

  it("recognizes valid hosted Supabase and Cloudflare R2 environment variables", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abcdefghijklm.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real_anon_payload";
    process.env.SUPABASE_SERVICE_ROLE_KEY =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.real_service_payload";
    process.env.R2_ACCOUNT_ID = "9f8e7d6c5b4a32109f8e7d6c";
    process.env.R2_ACCESS_KEY_ID = "AKIA1234567890EXAMPLE";
    process.env.R2_SECRET_ACCESS_KEY = "secretAccessKeyExample1234567890";
    process.env.R2_BUCKET_NAME = "mogg-ai-prod";

    expect(isSupabaseConfigured()).toBe(true);
    expect(isR2Configured()).toBe(true);
    expect(getEnvHealthStatus().missingVariables).toHaveLength(0);
  });
});

describe("Phase 1 — Auth, Profile & Runtime Manifest Validation", () => {
  it("validates creator signup inputs and rejects invalid handles", () => {
    const valid = signUpSchema.safeParse({
      email: "Creator@Mogg.ai",
      password: "super-secure-password",
      username: "turtle_racer_99",
      displayName: "Turtle Racer",
    });
    expect(valid.success).toBe(true);

    const invalidHandle = signUpSchema.safeParse({
      email: "creator@mogg.ai",
      password: "super-secure-password",
      username: "bad handle!",
      displayName: "Turtle Racer",
    });
    expect(invalidHandle.success).toBe(false);
  });

  it("validates profile update payloads", () => {
    const res = profileUpdateSchema.safeParse({
      displayName: "EV1LGENERAL",
      bio: "Building absurd physics simulations.",
      avatarUrl: "",
      handle: "ev1l-general",
      headline: "Phaser & AI Chaos Architect",
      studioBio: "Procedural worlds and surreal race tracks.",
      websiteUrl: "https://mogg.ai",
    });
    expect(res.success).toBe(true);
  });

  it("enforces safe relative paths and resource caps in RuntimeManifest", () => {
    const validPhaserManifest = runtimeManifestSchema.safeParse({
      schemaVersion: "1.0",
      gameType: "coded",
      runtime: {
        engine: "phaser",
        version: "3.80.1",
        entry: "dist/index.js",
        viewport: { width: 1280, height: 720 },
      },
      capabilities: {
        audio: true,
        pointer: true,
        keyboard: true,
        gamepad: false,
      },
      limits: {
        maxBundleBytes: 15 * 1024 * 1024,
        maxMemoryMB: 256,
        maxSessionMinutes: 20,
      },
      assets: [{ path: "assets/turtle.png" }],
    });
    expect(validPhaserManifest.success).toBe(true);

    const traversalAttempt = runtimeManifestSchema.safeParse({
      schemaVersion: "1.0",
      gameType: "coded",
      runtime: {
        engine: "phaser",
        version: "3.80.1",
        entry: "../../etc/passwd",
        viewport: { width: 1280, height: 720 },
      },
      capabilities: {
        audio: false,
        pointer: true,
        keyboard: false,
        gamepad: false,
      },
      limits: {
        maxBundleBytes: 1024,
        maxMemoryMB: 128,
        maxSessionMinutes: 10,
      },
      assets: [],
    });
    expect(traversalAttempt.success).toBe(false);
  });
});

describe("Phase 1 — Cloudflare R2 Storage Policies & Key Isolation", () => {
  it("strips directory traversal and normalizes upload filenames", () => {
    expect(sanitizeUploadFileName("../../My Cool Thumbnail!!.PNG")).toBe(
      "my-cool-thumbnail-.png"
    );
  });

  it("routes executable game packages to non-public quarantine prefix and enforces MIME/size rules", () => {
    const policy = validateUploadPolicy({
      assetKind: "game_package",
      mimeType: "application/zip",
      byteSize: 5 * 1024 * 1024,
      fileName: "turtle-race-v1.zip",
    });
    expect(policy.isPublicReadable).toBe(false);

    const key = buildR2ObjectKey({
      assetKind: "game_package",
      uploaderId: "user-123",
      gameId: "game-456",
      fileName: "turtle-race-v1.zip",
      uniqueToken: "tok999",
    });
    expect(key).toBe(
      "packages/quarantine/user-123/game-456/tok999-turtle-race-v1.zip"
    );

    expect(() =>
      validateUploadPolicy({
        assetKind: "thumbnail",
        mimeType: "application/x-msdownload",
        byteSize: 1024,
        fileName: "payload.exe",
      })
    ).toThrow(/MIME type/);
  });
});

describe("Phase 1 — Reputation Tiers, Roles & Database Schema Integrity", () => {
  it("resolves creator reputation tiers accurately", () => {
    expect(resolveReputationTier(0).label).toBe("Arcade Rookie");
    expect(resolveReputationTier(250).label).toBe("Indie Challenger");
    expect(resolveReputationTier(1800).label).toBe("Featured Architect");
    expect(resolveReputationTier(9000).label).toBe("MOGG Hall of Fame");
  });

  it("restricts staff permissions to moderator and admin roles", () => {
    expect(isStaffRole("player")).toBe(false);
    expect(isStaffRole("creator")).toBe(false);
    expect(isStaffRole("influencer")).toBe(false);
    expect(isStaffRole("moderator")).toBe(true);
    expect(isStaffRole("admin")).toBe(true);
  });

  it("includes all 16+ required specification tables and RLS policies in SQL migrations", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/full_schema_bootstrap.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    const requiredTables = [
      "users",
      "creator_profiles",
      "games",
      "game_versions",
      "game_assets",
      "game_submissions",
      "submission_state_transitions",
      "game_reviews",
      "votes",
      "game_slots",
      "game_sessions",
      "influencer_profiles",
      "campaigns",
      "referrals",
      "creator_analytics",
      "notifications",
      "audit_logs",
      "platform_settings",
      "revenue_share_configs",
    ];

    for (const tbl of requiredTables) {
      expect(sql).toContain(`CREATE TABLE IF NOT EXISTS public.${tbl}`);
      expect(sql).toContain(
        `ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`
      );
    }
  });
});

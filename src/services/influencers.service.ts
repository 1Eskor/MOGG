import { randomBytes } from "crypto";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPlayableGameBySlug, type PlayableGameBundle } from "@/services/runtime.service";
import type { CollabStatus } from "@/types/database";

export const licensedAssetSchema = z.object({
  name: z.string().trim().min(1).max(100),
  owner: z.string().trim().min(1).max(100),
  licenseType: z.string().trim().min(1).max(80),
  expiresAt: z.string().optional().nullable(),
});

export const influencerProfileSchema = z.object({
  brandName: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens."),
  tagline: z.string().trim().max(160).default(""),
  bio: z.string().trim().max(2000).default(""),
  avatarUrl: z.string().url().optional().or(z.literal("")),
  bannerUrl: z.string().url().optional().or(z.literal("")),
  themeColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Theme color must be a 6-digit hex color.")
    .default("#8B5CF6"),
  socialLinks: z.record(z.string().url()).default({}),
});

export const createCampaignSchema = z.object({
  gameId: z.string().uuid(),
  title: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Campaign slug must contain lowercase letters, numbers, and hyphens."),
  description: z.string().trim().max(2000).default(""),
  customThumbnailAssetId: z.string().uuid().nullable().optional(),
  licensedAssets: z.array(licensedAssetSchema).default([]),
  exclusiveSlotRequested: z.boolean().default(false),
  referralCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{4,32}$/)
    .optional(),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
});

export interface CampaignMetricsSummary {
  clicksCount: number;
  uniqueVisitorsCount: number;
  signupsCount: number;
  playSessionsCount: number;
  clickToPlayRatePct: number;
  clickToSignupRatePct: number;
}

export function calculateCampaignConversionMetrics(raw: {
  clicksCount: number;
  uniqueVisitorsCount: number;
  signupsCount: number;
  playSessionsCount: number;
}): CampaignMetricsSummary {
  const clicks = Math.max(0, raw.clicksCount);
  const clickToPlayRatePct =
    clicks > 0 ? Number(((raw.playSessionsCount / clicks) * 100).toFixed(1)) : 0;
  const clickToSignupRatePct =
    clicks > 0 ? Number(((raw.signupsCount / clicks) * 100).toFixed(1)) : 0;

  return {
    clicksCount: clicks,
    uniqueVisitorsCount: Math.max(0, raw.uniqueVisitorsCount),
    signupsCount: Math.max(0, raw.signupsCount),
    playSessionsCount: Math.max(0, raw.playSessionsCount),
    clickToPlayRatePct,
    clickToSignupRatePct,
  };
}

export function generateReferralCode(prefix: string): string {
  const clean = prefix
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 8);
  const rand = randomBytes(3).toString("hex").toUpperCase();
  return `${clean || "MOGG"}-${rand}`;
}

export async function upsertInfluencerProfile(
  userId: string,
  rawInput: unknown
) {
  const input = influencerProfileSchema.parse(rawInput);
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase not configured.");

  const { data, error } = await supabase
    .from("influencer_profiles")
    .upsert(
      {
        user_id: userId,
        brand_name: input.brandName,
        slug: input.slug,
        tagline: input.tagline,
        bio: input.bio,
        avatar_url: input.avatarUrl || null,
        banner_url: input.bannerUrl || null,
        theme_color: input.themeColor,
        social_links: input.socialLinks,
        status: "active",
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save influencer profile.");
  }

  return data;
}

export async function createInfluencerCampaign(
  influencerUserId: string,
  actorId: string,
  rawInput: unknown
) {
  const input = createCampaignSchema.parse(rawInput);
  const admin = createSupabaseAdminClient();
  const db = admin ?? (await createSupabaseServerClient());
  if (!db) throw new Error("Supabase not configured.");

  const { data: campaign, error: campErr } = await db
    .from("campaigns")
    .insert({
      influencer_id: influencerUserId,
      game_id: input.gameId,
      slug: input.slug,
      title: input.title,
      description: input.description,
      custom_thumbnail_asset_id: input.customThumbnailAssetId ?? null,
      licensed_assets: input.licensedAssets,
      exclusive_slot_requested: input.exclusiveSlotRequested,
      status: "active",
      starts_at: input.startsAt ?? new Date().toISOString(),
      ends_at: input.endsAt ?? null,
      created_by: actorId,
    })
    .select("*")
    .single();

  if (campErr || !campaign) {
    throw new Error(campErr?.message ?? "Failed to create campaign.");
  }

  const code = input.referralCode ?? generateReferralCode(input.slug);
  const { data: referral, error: refErr } = await db
    .from("referrals")
    .insert({
      campaign_id: campaign.id,
      code,
    })
    .select("*")
    .single();

  if (refErr || !referral) {
    throw new Error(refErr?.message ?? "Failed to create referral link.");
  }

  return { campaign, referral };
}

export async function listActiveInfluencersAndCampaigns() {
  if (!isSupabaseConfigured()) {
    return { influencers: [], campaigns: [] };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { influencers: [], campaigns: [] };

  const [{ data: infRows }, { data: campRows }] = await Promise.all([
    supabase
      .from("influencer_profiles")
      .select("*")
      .eq("status", "active")
      .order("verified", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(24),
    supabase
      .from("campaigns")
      .select(
        `
        *,
        influencer:influencer_profiles(brand_name, slug, theme_color, verified),
        game:games(slug, title, short_description, total_plays, thumbnail:game_assets!fk_games_thumbnail_asset(public_url)),
        custom_thumbnail:game_assets!campaigns_custom_thumbnail_asset_id_fkey(public_url),
        referrals(id, code, clicks_count, unique_visitors_count, signups_count, play_sessions_count)
      `
      )
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(24),
  ]);

  return {
    influencers: (infRows ?? []).map((row: Record<string, unknown>) => ({
      userId: String(row.user_id),
      brandName: String(row.brand_name),
      slug: String(row.slug),
      tagline: String(row.tagline ?? ""),
      avatarUrl: (row.avatar_url as string | null) ?? null,
      themeColor: String(row.theme_color ?? "#8B5CF6"),
      verified: Boolean(row.verified),
      status: row.status as CollabStatus,
    })),
    campaigns: (campRows ?? []).map((row: Record<string, unknown>) => {
      const inf = row.influencer as {
        brand_name?: string;
        slug?: string;
        theme_color?: string;
        verified?: boolean;
      } | null;
      const g = row.game as {
        slug?: string;
        title?: string;
        short_description?: string;
        total_plays?: number;
        thumbnail?: { public_url?: string | null } | null;
      } | null;
      const customThumb = row.custom_thumbnail as {
        public_url?: string | null;
      } | null;
      const refs = Array.isArray(row.referrals) ? row.referrals : [];
      const primaryRef = refs[0] as
        | {
            id: string;
            code: string;
            clicks_count: number;
            unique_visitors_count: number;
            signups_count: number;
            play_sessions_count: number;
          }
        | undefined;

      return {
        id: String(row.id),
        slug: String(row.slug),
        title: String(row.title),
        description: String(row.description ?? ""),
        status: row.status as CollabStatus,
        exclusiveSlotRequested: Boolean(row.exclusive_slot_requested),
        thumbnailUrl:
          customThumb?.public_url ?? g?.thumbnail?.public_url ?? null,
        influencerBrandName: inf?.brand_name ?? "Collaborator",
        influencerSlug: inf?.slug ?? "",
        themeColor: inf?.theme_color ?? "#8B5CF6",
        verified: Boolean(inf?.verified),
        gameTitle: g?.title ?? "Collab Game",
        gameSlug: g?.slug ?? "",
        totalPlays: Number(g?.total_plays ?? 0),
        referralCode: primaryRef?.code ?? null,
        metrics: primaryRef
          ? calculateCampaignConversionMetrics({
              clicksCount: Number(primaryRef.clicks_count ?? 0),
              uniqueVisitorsCount: Number(primaryRef.unique_visitors_count ?? 0),
              signupsCount: Number(primaryRef.signups_count ?? 0),
              playSessionsCount: Number(primaryRef.play_sessions_count ?? 0),
            })
          : null,
      };
    }),
  };
}

export async function getBrandedCollabBySlug(slug: string): Promise<{
  campaign: {
    id: string;
    slug: string;
    title: string;
    description: string;
    status: CollabStatus;
    customThumbnailUrl: string | null;
    licensedAssets: Array<z.infer<typeof licensedAssetSchema>>;
    referralCode: string | null;
    referralId: string | null;
  };
  influencer: {
    brandName: string;
    slug: string;
    tagline: string;
    avatarUrl: string | null;
    themeColor: string;
    verified: boolean;
  };
  bundle: PlayableGameBundle;
} | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const { data: camp } = await supabase
    .from("campaigns")
    .select(
      `
      *,
      influencer:influencer_profiles(*),
      game:games(slug),
      custom_thumbnail:game_assets!campaigns_custom_thumbnail_asset_id_fkey(public_url),
      referrals(id, code)
    `
    )
    .eq("slug", slug)
    .maybeSingle();

  if (!camp || !camp.game) return null;

  const gameSlug = (camp.game as { slug?: string }).slug;
  if (!gameSlug) return null;

  const bundle = await getPlayableGameBySlug(gameSlug);
  if (!bundle) return null;

  const inf = camp.influencer as Record<string, unknown> | null;
  const customThumb = camp.custom_thumbnail as { public_url?: string | null } | null;
  const refs = Array.isArray(camp.referrals) ? camp.referrals : [];
  const firstRef = refs[0] as { id?: string; code?: string } | undefined;

  return {
    campaign: {
      id: String(camp.id),
      slug: String(camp.slug),
      title: String(camp.title),
      description: String(camp.description ?? ""),
      status: camp.status as CollabStatus,
      customThumbnailUrl: customThumb?.public_url ?? null,
      licensedAssets: Array.isArray(camp.licensed_assets)
        ? (camp.licensed_assets as Array<z.infer<typeof licensedAssetSchema>>)
        : [],
      referralCode: firstRef?.code ?? null,
      referralId: firstRef?.id ?? null,
    },
    influencer: {
      brandName: String(inf?.brand_name ?? "Influencer"),
      slug: String(inf?.slug ?? ""),
      tagline: String(inf?.tagline ?? ""),
      avatarUrl: (inf?.avatar_url as string | null) ?? null,
      themeColor: String(inf?.theme_color ?? "#8B5CF6"),
      verified: Boolean(inf?.verified),
    },
    bundle,
  };
}

export async function trackReferralClick(params: {
  code: string;
  visitorHash: string;
}): Promise<{
  referralId: string;
  campaignSlug: string;
} | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;

  const { data: ref } = await admin
    .from("referrals")
    .select(
      "id, clicks_count, unique_visitors_count, campaign:campaigns(slug)"
    )
    .eq("code", params.code)
    .maybeSingle();

  if (!ref || !ref.campaign) return null;

  const { count: priorClicks } = await admin
    .from("referral_events")
    .select("id", { count: "exact", head: true })
    .eq("referral_id", ref.id)
    .eq("event_type", "click")
    .eq("visitor_hash", params.visitorHash);

  const isUnique = (priorClicks ?? 0) === 0;

  await admin.from("referral_events").insert({
    referral_id: ref.id,
    event_type: "click",
    visitor_hash: params.visitorHash,
  });

  await admin
    .from("referrals")
    .update({
      clicks_count: Number(ref.clicks_count ?? 0) + 1,
      unique_visitors_count:
        Number(ref.unique_visitors_count ?? 0) + (isUnique ? 1 : 0),
    })
    .eq("id", ref.id);

  const campaignSlug = (ref.campaign as { slug?: string }).slug;
  if (!campaignSlug) return null;

  return {
    referralId: String(ref.id),
    campaignSlug,
  };
}

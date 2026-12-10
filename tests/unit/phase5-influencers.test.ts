import { describe, expect, it } from "vitest";
import {
  calculateCampaignConversionMetrics,
  createCampaignSchema,
  generateReferralCode,
  influencerProfileSchema,
} from "@/services/influencers.service";

describe("Phase 5 — Influencer Profiles, Campaigns & Referrals", () => {
  it("validates influencer brand profiles and enforces 6-digit hex theme colors", () => {
    const valid = influencerProfileSchema.safeParse({
      brandName: "NeonStream",
      slug: "neon-stream",
      tagline: "Chaos arcade challenges every Friday",
      themeColor: "#D946EF",
    });
    expect(valid.success).toBe(true);

    const invalidColor = influencerProfileSchema.safeParse({
      brandName: "NeonStream",
      slug: "neon-stream",
      themeColor: "magenta",
    });
    expect(invalidColor.success).toBe(false);
  });

  it("validates branded collaboration campaign payloads and licensed assets", () => {
    const res = createCampaignSchema.safeParse({
      gameId: "11111111-1111-4111-8111-111111111111",
      title: "NeonStream Chaos Cup",
      slug: "neonstream-chaos-cup",
      description: "Exclusive collab edition with custom skins.",
      licensedAssets: [
        {
          name: "NeonStream Mascot Pack",
          owner: "NeonStream Media LLC",
          licenseType: "Exclusive 30-day Arcade License",
        },
      ],
      exclusiveSlotRequested: true,
    });
    expect(res.success).toBe(true);
  });

  it("generates clean URL-safe referral codes", () => {
    const code = generateReferralCode("neonstream-chaos-cup");
    expect(code).toMatch(/^[A-Z0-9]+-[A-F0-9]{6}$/);
  });

  it("computes campaign click-to-play and click-to-signup conversion rates safely", () => {
    const metrics = calculateCampaignConversionMetrics({
      clicksCount: 250,
      uniqueVisitorsCount: 200,
      signupsCount: 25,
      playSessionsCount: 150,
    });
    expect(metrics.clickToPlayRatePct).toBe(60);
    expect(metrics.clickToSignupRatePct).toBe(10);

    const empty = calculateCampaignConversionMetrics({
      clicksCount: 0,
      uniqueVisitorsCount: 0,
      signupsCount: 0,
      playSessionsCount: 0,
    });
    expect(empty.clickToPlayRatePct).toBe(0);
    expect(empty.clickToSignupRatePct).toBe(0);
  });
});

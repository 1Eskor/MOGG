import { describe, expect, it } from "vitest";
import {
  calculateApprovalRate,
  calculateAverageSessionDuration,
} from "@/services/analytics.service";
import {
  creatorSuspensionSchema,
  disputeResolutionSchema,
  moderationReviewSchema,
  platformSettingsPatchSchema,
} from "@/services/admin.service";

describe("Phase 6 — Creator Analytics Math", () => {
  it("computes submission approval rate and handles zero submissions safely", () => {
    expect(calculateApprovalRate(3, 4)).toBe(75);
    expect(calculateApprovalRate(0, 0)).toBe(0);
    expect(calculateApprovalRate(10, 5)).toBe(100);
  });

  it("computes average session duration cleanly", () => {
    expect(calculateAverageSessionDuration(540, 3)).toBe(180);
    expect(calculateAverageSessionDuration(0, 0)).toBe(0);
  });
});

describe("Phase 6 — Admin Governance Schemas", () => {
  it("validates moderation review rubric scores (1..10) and decisions", () => {
    const ok = moderationReviewSchema.safeParse({
      submissionId: "11111111-1111-4111-8111-111111111111",
      securityPassed: true,
      functionalityPassed: true,
      originalityScore: 9,
      technicalScore: 8,
      editorialScore: 9,
      decision: "approve",
      isStaffPick: true,
      notes: "Hilarious physics and clean Phaser execution.",
    });
    expect(ok.success).toBe(true);

    const outOfRange = moderationReviewSchema.safeParse({
      submissionId: "11111111-1111-4111-8111-111111111111",
      securityPassed: true,
      functionalityPassed: true,
      originalityScore: 15,
      technicalScore: 8,
      editorialScore: 9,
      decision: "approve",
    });
    expect(outOfRange.success).toBe(false);
  });

  it("validates voting dispute resolutions, creator suspensions, and platform settings", () => {
    expect(
      disputeResolutionSchema.safeParse({
        voteId: "11111111-1111-4111-8111-111111111111",
        resolution: "voided",
        reason: "Coordinated bot burst from identical IP hash.",
      }).success
    ).toBe(true);

    expect(
      creatorSuspensionSchema.safeParse({
        targetUserId: "11111111-1111-4111-8111-111111111111",
        suspend: true,
        reason: "Uploaded prohibited network exfiltration bundle.",
      }).success
    ).toBe(true);

    expect(
      platformSettingsPatchSchema.safeParse({
        maxActiveSlots: 25,
        defaultVotingPeriodDays: 10,
      }).success
    ).toBe(true);
  });
});

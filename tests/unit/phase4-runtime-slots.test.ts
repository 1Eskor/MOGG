import { describe, expect, it } from "vitest";
import {
  DEFAULT_SLOT_CONFIG,
  identifySlotsForRotation,
  validateSlotAssignment,
  type SlotRotationCandidate,
} from "@/services/slots.service";

describe("Phase 4 — Limited Platform Slots Assignment Rules", () => {
  it("enforces configurable max_active_slots capacity bounds", () => {
    const outOfRange = validateSlotAssignment({
      slotNumber: 21,
      slotKind: "standard",
      activeSlots: [],
      config: DEFAULT_SLOT_CONFIG,
    });
    expect(outOfRange.ok).toBe(false);

    const inRange = validateSlotAssignment({
      slotNumber: 20,
      slotKind: "standard",
      activeSlots: [],
      config: DEFAULT_SLOT_CONFIG,
    });
    expect(inRange.ok).toBe(true);
  });

  it("enforces hero slot cap while allowing direct replacement of the hero slot itself", () => {
    const secondHeroBlocked = validateSlotAssignment({
      slotNumber: 2,
      slotKind: "featured_hero",
      activeSlots: [{ slot_number: 1, slot_kind: "featured_hero" }],
    });
    expect(secondHeroBlocked.ok).toBe(false);

    const replaceHeroAllowed = validateSlotAssignment({
      slotNumber: 1,
      slotKind: "featured_hero",
      activeSlots: [{ slot_number: 1, slot_kind: "featured_hero" }],
    });
    expect(replaceHeroAllowed.ok).toBe(true);
  });

  it("enforces max influencer_exclusive slot cap", () => {
    const blocked = validateSlotAssignment({
      slotNumber: 5,
      slotKind: "influencer_exclusive",
      activeSlots: [
        { slot_number: 2, slot_kind: "influencer_exclusive" },
        { slot_number: 3, slot_kind: "influencer_exclusive" },
        { slot_number: 4, slot_kind: "influencer_exclusive" },
      ],
    });
    expect(blocked.ok).toBe(false);
  });
});

describe("Phase 4 — Scheduled Rotation & Underperformance Archival", () => {
  const now = new Date("2026-12-10T12:00:00Z");

  function makeCandidate(
    overrides: Partial<SlotRotationCandidate>
  ): SlotRotationCandidate {
    return {
      id: "slot-1",
      slotNumber: 1,
      slotKind: "standard",
      gameId: "game-1",
      submissionId: "sub-1",
      startsAt: "2026-12-01T00:00:00Z", // > 48h grace period
      endsAt: null,
      isManualOverride: false,
      minDailyPlaysThreshold: 5,
      recentDailyPlays: 20,
      ...overrides,
    };
  }

  it("archives expired and underperforming slots while protecting grace-period and manual-override slots", () => {
    const candidates: SlotRotationCandidate[] = [
      makeCandidate({
        id: "expired",
        slotNumber: 1,
        endsAt: "2026-12-10T10:00:00Z",
      }),
      makeCandidate({
        id: "underperforming",
        slotNumber: 2,
        recentDailyPlays: 1,
      }),
      makeCandidate({
        id: "grace-period-new",
        slotNumber: 3,
        startsAt: "2026-12-10T00:00:00Z", // 12h old < 48h grace
        recentDailyPlays: 0,
      }),
      makeCandidate({
        id: "manual-override",
        slotNumber: 4,
        isManualOverride: true,
        recentDailyPlays: 0,
      }),
      makeCandidate({
        id: "healthy",
        slotNumber: 5,
        recentDailyPlays: 42,
      }),
    ];

    const results = identifySlotsForRotation(
      candidates,
      now,
      DEFAULT_SLOT_CONFIG
    );
    const ids = results.map((r) => r.slot.id);

    expect(ids).toEqual(["expired", "underperforming"]);
  });
});

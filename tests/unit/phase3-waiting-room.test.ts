import { describe, expect, it } from "vitest";
import {
  calculateCompositeSelectionScore,
  calculateMostPromisingScore,
  evaluateVoteRisk,
  sortWaitingRoomItems,
  type WaitingRoomSubmissionItem,
} from "@/services/voting.service";

function makeItem(
  overrides: Partial<WaitingRoomSubmissionItem>
): WaitingRoomSubmissionItem {
  return {
    submissionId: "sub-1",
    gameId: "game-1",
    versionId: "ver-1",
    slug: "test-game",
    title: "Test Game",
    shortDescription: "An absurd game.",
    category: "arcade",
    gameType: "coded",
    state: "PENDING",
    voteCount: 10,
    trending48hVotes: 5,
    compositeRankScore: 50,
    promisingScore: 20,
    totalPlays: 30,
    avgSessionSeconds: 120,
    isStaffPick: false,
    submittedAt: "2026-12-09T12:00:00Z",
    votingEndsAt: "2026-12-23T12:00:00Z",
    thumbnailUrl: null,
    previewVideoUrl: null,
    creatorId: "user-1",
    creatorHandle: "creator1",
    creatorDisplayName: "Creator 1",
    viewerHasVoted: false,
    isOwnSubmission: false,
    rank: 0,
    ...overrides,
  };
}

describe("Phase 3 — Waiting Room Ranking & Selection Math", () => {
  it("rewards fresh high-engagement games over stale submissions in Most Promising", () => {
    const freshGem = calculateMostPromisingScore({
      voteCount: 25,
      trending48hVotes: 25,
      totalPlays: 80,
      avgSessionSeconds: 240,
      ageHours: 6,
    });

    const staleOld = calculateMostPromisingScore({
      voteCount: 40,
      trending48hVotes: 2,
      totalPlays: 50,
      avgSessionSeconds: 90,
      ageHours: 240,
    });

    expect(freshGem).toBeGreaterThan(staleOld);
  });

  it("prevents raw vote brigading from outranking higher-quality submissions", () => {
    const voteBrigadedLowQuality = calculateCompositeSelectionScore({
      normalizedVotes: 100,
      normalizedEngagement: 15,
      technicalOriginalityScore: 20,
      editorialScore: 15,
    });

    const balancedHighQuality = calculateCompositeSelectionScore({
      normalizedVotes: 65,
      normalizedEngagement: 85,
      technicalOriginalityScore: 90,
      editorialScore: 85,
    });

    expect(balancedHighQuality).toBeGreaterThan(voteBrigadedLowQuality);
  });

  it("sorts Waiting Room tabs accurately and filters Staff Picks", () => {
    const a = makeItem({
      submissionId: "a",
      voteCount: 100,
      trending48hVotes: 4,
      promisingScore: 12,
      compositeRankScore: 60,
      isStaffPick: false,
      submittedAt: "2026-12-01T00:00:00Z",
    });
    const b = makeItem({
      submissionId: "b",
      voteCount: 45,
      trending48hVotes: 38,
      promisingScore: 88,
      compositeRankScore: 84,
      isStaffPick: true,
      submittedAt: "2026-12-09T00:00:00Z",
    });

    const ranked = sortWaitingRoomItems([a, b], "ranked");
    expect(ranked[0].submissionId).toBe("b");
    expect(ranked[0].rank).toBe(1);
    expect(ranked[1].rank).toBe(2);

    const trending = sortWaitingRoomItems([a, b], "trending");
    expect(trending[0].submissionId).toBe("b");

    const staff = sortWaitingRoomItems([a, b], "staff");
    expect(staff).toHaveLength(1);
    expect(staff[0].submissionId).toBe("b");

    const recent = sortWaitingRoomItems([a, b], "recent");
    expect(recent[0].submissionId).toBe("b");
  });
});

describe("Phase 3 — Anti-Manipulation Voting Controls", () => {
  it("blocks users and IPs exceeding hourly vote velocity limits", () => {
    const userLimited = evaluateVoteRisk({
      userVotesLastHour: 20,
      ipVotesLastHour: 5,
      sameIpVotesOnSubmission: 0,
      accountAgeHours: 100,
    });
    expect(userLimited.allowed).toBe(false);

    const ipLimited = evaluateVoteRisk({
      userVotesLastHour: 1,
      ipVotesLastHour: 35,
      sameIpVotesOnSubmission: 0,
      accountAgeHours: 100,
    });
    expect(ipLimited.allowed).toBe(false);
  });

  it("flags brand-new accounts voting from an IP that already upvoted the same submission", () => {
    const sybilAttempt = evaluateVoteRisk({
      userVotesLastHour: 0,
      ipVotesLastHour: 2,
      sameIpVotesOnSubmission: 1,
      accountAgeHours: 3,
    });
    expect(sybilAttempt.allowed).toBe(true);
    expect(sybilAttempt.status).toBe("flagged");
    expect(sybilAttempt.weight).toBe(0);
  });

  it("grants full weight to established accounts and dampened weight to fresh accounts on unique IPs", () => {
    const freshUnique = evaluateVoteRisk({
      userVotesLastHour: 0,
      ipVotesLastHour: 0,
      sameIpVotesOnSubmission: 0,
      accountAgeHours: 2,
    });
    expect(freshUnique.status).toBe("active");
    expect(freshUnique.weight).toBe(0.5);

    const established = evaluateVoteRisk({
      userVotesLastHour: 2,
      ipVotesLastHour: 2,
      sameIpVotesOnSubmission: 0,
      accountAgeHours: 72,
    });
    expect(established.status).toBe("active");
    expect(established.weight).toBe(1.0);
  });
});

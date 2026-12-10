"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  Flame,
  Loader2,
  Play,
  Radio,
  Sparkles,
  Star,
  ThumbsUp,
  TrendingUp,
  User,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatCompactNumber } from "@/lib/utils";
import type { AiMediaGraph } from "@/lib/validation/submissions";
import type {
  RisingCreatorItem,
  WaitingRoomSubmissionItem,
} from "@/services/voting.service";
import type { GameType } from "@/types/database";
import { StudioPreviewModal } from "@/components/runtime/StudioPreviewModal";

const GAME_TYPE_BADGES: Record<GameType, string> = {
  ai_media: "AI Media",
  coded: "Coded Phaser",
  hybrid: "Hybrid",
};

interface ActiveDemoState {
  title: string;
  gameType: GameType;
  aiMediaGraph?: AiMediaGraph;
  phaserEntryCode?: string;
}

export function WaitingRoomBoardClient({
  initialSubmissions,
  risingCreators,
  isSignedIn,
}: {
  initialSubmissions: WaitingRoomSubmissionItem[];
  risingCreators: RisingCreatorItem[];
  isSignedIn: boolean;
}) {
  const [items, setItems] =
    useState<WaitingRoomSubmissionItem[]>(initialSubmissions);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [loadingDemoId, setLoadingDemoId] = useState<string | null>(null);
  const [activeDemo, setActiveDemo] = useState<ActiveDemoState | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    setItems(initialSubmissions);
  }, [initialSubmissions]);

  // Live Supabase Realtime subscription for vote tallies
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel("waiting-room-votes-live")
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "game_submissions",
        },
        (payload) => {
          const updated = payload.new as {
            id?: string;
            vote_count?: number;
            trending_48h_votes?: number;
            composite_rank_score?: number;
          };
          if (!updated?.id) return;
          setItems((prev) =>
            prev.map((item) =>
              item.submissionId === updated.id
                ? {
                    ...item,
                    voteCount: Number(updated.vote_count ?? item.voteCount),
                    trending48hVotes: Number(
                      updated.trending_48h_votes ?? item.trending48hVotes
                    ),
                    compositeRankScore: Number(
                      updated.composite_rank_score ?? item.compositeRankScore
                    ),
                  }
                : item
            )
          );
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function handleUpvote(submissionId: string) {
    if (!isSignedIn) {
      setFeedback({
        type: "err",
        text: "Sign in to upvote submissions and earn +5 free Arcade Points.",
      });
      return;
    }

    setFeedback(null);
    setVotingId(submissionId);
    try {
      const res = await fetch("/api/waiting-room/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Upvote failed.");
      }

      setItems((prev) =>
        prev.map((item) =>
          item.submissionId === submissionId
            ? {
                ...item,
                voteCount: data.newVoteCount,
                viewerHasVoted: true,
              }
            : item
        )
      );
      setFeedback({ type: "ok", text: data.message });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not record upvote.",
      });
    } finally {
      setVotingId(null);
    }
  }

  async function handlePlayDemo(submissionId: string) {
    setFeedback(null);
    setLoadingDemoId(submissionId);
    try {
      const res = await fetch(`/api/waiting-room/demo/${submissionId}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Unable to load demo.");
      }
      setActiveDemo({
        title: data.title,
        gameType: data.gameType,
        aiMediaGraph: data.aiMediaGraph,
        phaserEntryCode: data.phaserEntryCode,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Demo unavailable.",
      });
    } finally {
      setLoadingDemoId(null);
    }
  }

  return (
    <div className="space-y-10">
      {/* Live Status & Feedback Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-950/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
          <Radio
            className={`h-3 w-3 ${realtimeLive ? "animate-pulse" : "opacity-40"}`}
          />
          {realtimeLive
            ? "Supabase Realtime Voting Live"
            : "Connecting Realtime Vote Stream..."}
        </span>

        <p className="text-[11px] text-arcade-muted">
          Selection blends community votes (30%), demo engagement (25%),
          technical originality (25%), and editorial review (20%).
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "ok"
              ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
              : "border-amber-500/40 bg-amber-950/40 text-amber-200"
          }`}
        >
          {feedback.type === "ok" ? (
            <Check className="h-4 w-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Submission Cards Grid */}
      {items.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <article
              key={item.submissionId}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface transition hover:-translate-y-0.5 hover:border-violet-500/60 hover:shadow-neon"
            >
              {/* Thumbnail / Preview Media */}
              <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-violet-950 via-arcade-elevated to-fuchsia-950">
                {item.previewVideoUrl ? (
                  <video
                    src={item.previewVideoUrl}
                    poster={item.thumbnailUrl ?? undefined}
                    muted
                    loop
                    playsInline
                    onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
                    onMouseLeave={(e) => {
                      e.currentTarget.pause();
                      e.currentTarget.currentTime = 0;
                    }}
                    className="h-full w-full object-cover"
                  />
                ) : item.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <Sparkles className="h-10 w-10 text-violet-400/50" />
                  </div>
                )}

                {/* Rank & Badges */}
                <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                  <span className="rounded-lg bg-black/75 px-2.5 py-1 font-mono text-xs font-black text-white backdrop-blur">
                    #{item.rank}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {item.isStaffPick && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/25 px-2 py-1 text-[10px] font-bold uppercase text-amber-200 ring-1 ring-amber-400/40 backdrop-blur">
                        <Star className="h-3 w-3 fill-current" />
                        Staff Pick
                      </span>
                    )}
                    <span className="rounded-lg border border-white/15 bg-black/70 px-2 py-1 text-[10px] font-bold uppercase text-violet-200 backdrop-blur">
                      {GAME_TYPE_BADGES[item.gameType]}
                    </span>
                  </div>
                </div>

                {item.trending48hVotes > 0 && (
                  <span className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 rounded-full bg-fuchsia-600/85 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                    <Flame className="h-3 w-3" />+{item.trending48hVotes} (48h)
                  </span>
                )}
              </div>

              {/* Body */}
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-1 text-base font-extrabold text-white">
                      {item.title}
                    </h2>
                    <span className="shrink-0 rounded bg-arcade-bg px-2 py-0.5 font-mono text-[10px] uppercase text-arcade-muted">
                      {item.category}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-xs">
                    <Link
                      href={`/creators/${item.creatorHandle}`}
                      className="font-semibold text-fuchsia-300 hover:underline"
                    >
                      by @{item.creatorHandle}
                    </Link>

                    {item.submittedAt && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-arcade-muted">
                        <Calendar className="h-3 w-3" />
                        {new Date(item.submittedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-arcade-muted">
                    {item.shortDescription}
                  </p>
                </div>

                {/* Action Footer: Upvote + Play Demo */}
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-arcade-border/70 pt-3.5">
                  <button
                    type="button"
                    disabled={
                      item.viewerHasVoted ||
                      item.isOwnSubmission ||
                      votingId === item.submissionId
                    }
                    onClick={() => handleUpvote(item.submissionId)}
                    title={
                      item.isOwnSubmission
                        ? "You cannot vote on your own submission"
                        : item.viewerHasVoted
                          ? "Already upvoted"
                          : "Upvote this game"
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      item.viewerHasVoted
                        ? "border border-emerald-500/40 bg-emerald-950/40 text-emerald-300"
                        : item.isOwnSubmission
                          ? "border border-arcade-border bg-arcade-bg text-arcade-muted opacity-60"
                          : "border border-fuchsia-500/40 bg-fuchsia-950/35 text-fuchsia-200 hover:bg-fuchsia-600 hover:text-white"
                    }`}
                  >
                    {votingId === item.submissionId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : item.viewerHasVoted ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <ThumbsUp className="h-3.5 w-3.5" />
                    )}
                    <span>{formatCompactNumber(item.voteCount)}</span>
                  </button>

                  <button
                    type="button"
                    disabled={loadingDemoId === item.submissionId}
                    onClick={() => handlePlayDemo(item.submissionId)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-arcade-cta px-4 py-2 text-xs font-extrabold text-white shadow-neon transition hover:opacity-95 disabled:opacity-60"
                  >
                    {loadingDemoId === item.submissionId ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    Play Demo
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-arcade-border bg-arcade-surface/50 p-12 text-center">
          <Flame className="mx-auto h-10 w-10 text-fuchsia-400/70" />
          <h2 className="mt-3 text-lg font-extrabold text-white">
            No Submissions Match This Filter Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-arcade-muted">
            Validated creator submissions in <code>PENDING</code> and{" "}
            <code>APPROVED</code> states appear here automatically for demo play
            and realtime community voting.
          </p>
          <Link
            href="/studio/new"
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon"
          >
            Submit First Game
          </Link>
        </div>
      )}

      {/* Rising Creators Section */}
      {risingCreators.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
              <TrendingUp className="h-5 w-5 text-cyan-400" />
              Rising Creators
            </h2>
            <p className="text-xs text-arcade-muted">
              Creators gaining the fastest Waiting Room traction right now
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {risingCreators.map((c) => (
              <Link
                key={c.userId}
                href={`/creators/${c.handle}`}
                className="flex items-center justify-between rounded-2xl border border-arcade-border bg-arcade-surface p-4 transition hover:border-violet-500/60"
              >
                <div className="flex items-center gap-3">
                  {c.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.avatarUrl}
                      alt={c.displayName}
                      className="h-10 w-10 rounded-xl object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/25 text-violet-200">
                      <User className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-bold text-white">
                      {c.displayName}
                    </p>
                    <p className="text-xs text-fuchsia-300">@{c.handle}</p>
                  </div>
                </div>

                <div className="text-right text-xs">
                  <p className="inline-flex items-center gap-1 font-mono font-bold text-cyan-300">
                    <Flame className="h-3.5 w-3.5 text-fuchsia-400" />+
                    {c.recentVotes48h}
                  </p>
                  <p className="inline-flex items-center gap-1 text-[10px] text-arcade-muted">
                    <Award className="h-3 w-3" /> {c.reputationScore} rep
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Isolated Playable Demo Modal */}
      <StudioPreviewModal
        open={activeDemo !== null}
        onClose={() => setActiveDemo(null)}
        title={activeDemo?.title ?? ""}
        gameType={activeDemo?.gameType ?? "coded"}
        aiMediaGraph={activeDemo?.aiMediaGraph}
        phaserEntryCode={activeDemo?.phaserEntryCode}
      />
    </div>
  );
}

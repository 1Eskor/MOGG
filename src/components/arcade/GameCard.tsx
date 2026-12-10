import Link from "next/link";
import { Play, Sparkles, ThumbsUp, Users } from "lucide-react";
import { formatCompactNumber } from "@/lib/utils";
import type { LobbyGameSummary } from "@/services/platform.service";

const GAME_TYPE_LABELS: Record<LobbyGameSummary["gameType"], string> = {
  ai_media: "AI Media",
  coded: "Coded Phaser",
  hybrid: "Hybrid",
};

export function GameCard({ game }: { game: LobbyGameSummary }) {
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface transition duration-200 hover:-translate-y-1 hover:border-violet-500/60 hover:shadow-neon">
      {/* Thumbnail Surface */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-violet-950 via-arcade-elevated to-fuchsia-950">
        {game.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={game.thumbnailUrl}
            alt={game.title}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Sparkles className="h-10 w-10 text-violet-400/50" />
          </div>
        )}

        {/* Top Overlay Badges */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
            <Users className="h-3 w-3 text-cyan-400" />
            {formatCompactNumber(game.totalPlays)}
          </span>

          <span className="rounded-full border border-white/15 bg-black/65 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-200 backdrop-blur-md">
            {GAME_TYPE_LABELS[game.gameType]}
          </span>
        </div>

        {game.slotNumber && (
          <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-violet-600/85 px-2 py-0.5 font-mono text-[10px] font-bold text-white backdrop-blur">
            SLOT #{game.slotNumber}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-base font-bold text-white group-hover:text-violet-200">
              {game.title}
            </h3>
            {game.isStaffPick && (
              <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                STAFF PICK
              </span>
            )}
          </div>

          <Link
            href={`/creators/${game.creatorHandle}`}
            className="mt-0.5 inline-block text-xs font-medium text-violet-300 hover:text-fuchsia-300"
          >
            by @{game.creatorHandle}
          </Link>

          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-arcade-muted">
            {game.shortDescription}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-arcade-border/70 pt-3">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-arcade-muted">
            <ThumbsUp className="h-3.5 w-3.5 text-fuchsia-400" />
            {formatCompactNumber(game.totalVotes)} votes
          </span>

          <Link
            href={`/games/${game.slug}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-arcade-cta px-3.5 py-1.5 text-xs font-bold text-white shadow-neon transition hover:opacity-95"
          >
            <Play className="h-3 w-3 fill-current" />
            Play
          </Link>
        </div>
      </div>
    </div>
  );
}

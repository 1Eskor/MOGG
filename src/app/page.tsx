import Link from "next/link";
import {
  ArrowRight,
  Crown,
  Flame,
  Play,
  PlusCircle,
  Radio,
  Sparkles,
  Star,
  ThumbsUp,
  Zap,
} from "lucide-react";
import { getLobbyOverview, type LobbyGameSummary } from "@/services/platform.service";
import { GameCard } from "@/components/arcade/GameCard";
import { formatCompactNumber } from "@/lib/utils";

function LobbyRailSection({
  title,
  subtitle,
  icon: Icon,
  games,
  emptyMessage,
  actionHref,
  actionLabel,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  games: LobbyGameSummary[];
  emptyMessage: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white md:text-xl">
            <Icon className="h-5 w-5 text-fuchsia-400" />
            {title}
          </h2>
          <p className="text-xs text-arcade-muted">{subtitle}</p>
        </div>

        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 text-xs font-bold text-violet-300 transition hover:text-fuchsia-300"
          >
            {actionLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {games.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {games.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/45 px-5 py-8 text-center">
          <p className="text-sm font-medium text-arcade-muted">{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}

export default async function MainArcadePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const overview = await getLobbyOverview(q);

  return (
    <div className="space-y-10">
      {/* 1. FEATURED HERO CARD */}
      <section className="relative overflow-hidden rounded-3xl border border-violet-500/30 bg-gradient-to-br from-[#1B103B] via-[#130C29] to-[#290F3C] p-6 shadow-neon md:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl" />

        {overview.featuredHero ? (
          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-red-300 ring-1 ring-red-500/40">
                  <Radio className="h-3.5 w-3.5 animate-pulse" />
                  Featured Slot #{overview.featuredHero.slotNumber ?? 1}
                </span>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-violet-200">
                  {overview.featuredHero.category}
                </span>
              </div>

              <h1 className="text-3xl font-black tracking-tight text-white md:text-5xl">
                {overview.featuredHero.title}
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-violet-100/80 md:text-base">
                {overview.featuredHero.shortDescription}
              </p>

              <div className="flex flex-wrap items-center gap-4 text-xs text-arcade-muted">
                <span>
                  Created by{" "}
                  <Link
                    href={`/creators/${overview.featuredHero.creatorHandle}`}
                    className="font-bold text-fuchsia-300 hover:underline"
                  >
                    @{overview.featuredHero.creatorHandle}
                  </Link>
                </span>
                <span>·</span>
                <span>
                  {formatCompactNumber(overview.featuredHero.totalPlays)} plays
                </span>
                <span>·</span>
                <span>
                  {formatCompactNumber(overview.featuredHero.totalVotes)}{" "}
                  community votes
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={`/games/${overview.featuredHero.slug}`}
                  className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-6 py-3 text-sm font-extrabold text-white shadow-neon transition hover:opacity-95"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play Now
                </Link>
                <Link
                  href="/waiting-room"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  Explore Waiting Room ({overview.waitingRoomCount})
                </Link>
              </div>
            </div>

            {overview.featuredHero.thumbnailUrl && (
              <div className="lg:col-span-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={overview.featuredHero.thumbnailUrl}
                  alt={overview.featuredHero.title}
                  className="aspect-video w-full rounded-2xl border border-white/15 object-cover shadow-2xl"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-fuchsia-200">
                <Crown className="h-3.5 w-3.5" />
                {overview.occupiedSlotsCount} / {overview.maxActiveSlots} Active
                Arcade Slots Claimed
              </div>
              <h1 className="text-3xl font-black tracking-tight text-white md:text-5xl">
                The Main Arcade Hero Slot Is Open.
              </h1>
              <p className="text-sm leading-relaxed text-violet-100/80 md:text-base">
                MOGG AI is a competitive free-to-play arcade where creators
                submit absurd AI-generated media games, Phaser simulations, and
                hybrid experiments. Earn community votes in the Waiting Room to
                claim one of {overview.maxActiveSlots} live slots.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/studio"
                  className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-6 py-3 text-sm font-extrabold text-white shadow-neon transition hover:opacity-95"
                >
                  <PlusCircle className="h-4 w-4" />
                  Submit First Game
                </Link>
                <Link
                  href="/waiting-room"
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  <Flame className="h-4 w-4 text-fuchsia-400" />
                  Visit Waiting Room ({overview.waitingRoomCount})
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:w-80">
              <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <p className="text-xs text-arcade-muted">Platform Capacity</p>
                <p className="mt-1 font-mono text-2xl font-black text-white">
                  {overview.maxActiveSlots}
                </p>
                <p className="mt-0.5 text-[11px] text-violet-300">
                  Curated active slots
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <p className="text-xs text-arcade-muted">Waiting Room</p>
                <p className="mt-1 font-mono text-2xl font-black text-fuchsia-300">
                  {overview.waitingRoomCount}
                </p>
                <p className="mt-0.5 text-[11px] text-violet-300">
                  Contenders in voting
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. TRENDING */}
      <LobbyRailSection
        title="Trending Arcade Games"
        subtitle="Highest active player sessions and vote momentum right now"
        icon={Flame}
        games={overview.trendingGames}
        emptyMessage="No active games occupy Trending slots yet. Promote an approved Waiting Room submission to populate this rail."
        actionHref="/waiting-room"
        actionLabel="See Waiting Room Contenders"
      />

      {/* 3. INFLUENCER EXCLUSIVES */}
      <LobbyRailSection
        title="Influencer Exclusives"
        subtitle="Limited-time branded collaborations and custom creator worlds"
        icon={Star}
        games={overview.influencerExclusives}
        emptyMessage="No influencer-exclusive slots are scheduled right now."
      />

      {/* 4. NEW ARRIVALS */}
      <LobbyRailSection
        title="New Arrivals"
        subtitle="Freshly promoted winners entering the Main Platform rotation"
        icon={Zap}
        games={overview.newArrivals}
        emptyMessage="Newly promoted games from the Waiting Room will appear here automatically."
      />

      {/* 5. COMMUNITY FAVOURITES */}
      <LobbyRailSection
        title="Community Favourites"
        subtitle="Top crowd-endorsed games earned through Waiting Room upvotes"
        icon={ThumbsUp}
        games={overview.communityFavourites}
        emptyMessage="Cast votes in the Waiting Room to crown the first Community Favourites."
        actionHref="/waiting-room"
        actionLabel="Vote in Waiting Room"
      />

      {/* 6. SUBMIT A GAME CALL-TO-ACTION */}
      <section className="rounded-3xl border border-fuchsia-500/30 bg-gradient-to-r from-violet-950/90 via-arcade-surface to-fuchsia-950/80 p-8 shadow-neon">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-fuchsia-300">
              <Sparkles className="h-4 w-4" />
              Creator Studio · Free &amp; Open Submissions
            </span>
            <h2 className="text-2xl font-black text-white md:text-3xl">
              Got an absurd game idea? Put it in the Waiting Room.
            </h2>
            <p className="text-sm text-arcade-muted">
              Upload pre-rendered AI outcome videos, build an isolated Phaser 3
              simulation, or combine AI assets with custom game logic. Earn
              reputation, badges, and a coveted Main Platform slot.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/studio"
              className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-6 py-3.5 text-sm font-extrabold text-white shadow-neon transition hover:opacity-95"
            >
              <PlusCircle className="h-4 w-4" />
              Launch Creator Studio
            </Link>
            <Link
              href="/creators"
              className="inline-flex items-center gap-2 rounded-2xl border border-arcade-border bg-arcade-bg/60 px-5 py-3.5 text-sm font-bold text-white transition hover:border-violet-500"
            >
              Browse Creators
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

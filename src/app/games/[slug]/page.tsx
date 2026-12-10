import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Cpu,
  Crown,
  ThumbsUp,
  User,
  Users,
} from "lucide-react";
import { formatCompactNumber } from "@/lib/utils";
import { getPlayableGameBySlug } from "@/services/runtime.service";
import { ArcadeGamePlayerClient } from "@/components/runtime/ArcadeGamePlayerClient";

export default async function GamePlayerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bundle = await getPlayableGameBySlug(slug);

  if (!bundle) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Main Arcade
        </Link>

        {bundle.slot && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-950/40 px-3 py-1 font-mono text-xs font-bold text-amber-200">
            <Crown className="h-3.5 w-3.5 text-amber-400" />
            ACTIVE SLOT #{bundle.slot.slotNumber} ·{" "}
            {bundle.slot.slotKind.replace("_", " ").toUpperCase()}
          </span>
        )}
      </div>

      {/* Isolated Theatre-Mode Player */}
      <ArcadeGamePlayerClient
        bundle={bundle}
        context={bundle.slot ? "main_platform" : "waiting_room_demo"}
      />

      {/* Game Attribution, Rules & Runtime Manifest */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-5 rounded-2xl border border-arcade-border bg-arcade-surface p-6 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-black text-white md:text-3xl">
                {bundle.game.title}
              </h1>
              <p className="mt-1 text-sm text-arcade-muted">
                {bundle.game.shortDescription}
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Users className="h-4 w-4" />
                {formatCompactNumber(bundle.game.totalPlays)} plays
              </span>
              <span className="inline-flex items-center gap-1 text-fuchsia-300">
                <ThumbsUp className="h-4 w-4" />
                {formatCompactNumber(bundle.game.totalVotes)} votes
              </span>
            </div>
          </div>

          {bundle.game.description && (
            <div className="border-t border-arcade-border/70 pt-4">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-violet-200">
                About This Experience
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-arcade-muted">
                {bundle.game.description}
              </p>
            </div>
          )}

          {bundle.game.rules && (
            <div className="border-t border-arcade-border/70 pt-4">
              <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-violet-200">
                <BookOpen className="h-4 w-4 text-fuchsia-400" />
                Rules &amp; Controls
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-arcade-muted">
                {bundle.game.rules}
              </p>
            </div>
          )}
        </div>

        {/* Right Sidebar: Creator Attribution & Runtime Manifest */}
        <div className="space-y-5">
          <Link
            href={`/creators/${bundle.creator.handle}`}
            className="flex items-center gap-3 rounded-2xl border border-arcade-border bg-arcade-surface p-5 transition hover:border-violet-500/60"
          >
            {bundle.creator.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bundle.creator.avatarUrl}
                alt={bundle.creator.displayName}
                className="h-12 w-12 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-600/25 text-violet-200">
                <User className="h-6 w-6" />
              </div>
            )}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-arcade-muted">
                Created By
              </p>
              <p className="text-base font-extrabold text-white">
                {bundle.creator.displayName}
              </p>
              <p className="text-xs text-fuchsia-300">
                @{bundle.creator.handle}
              </p>
            </div>
          </Link>

          <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5 text-xs">
            <h3 className="flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-violet-200">
              <Cpu className="h-4 w-4 text-cyan-400" />
              Approved Runtime Manifest
            </h3>
            <dl className="mt-3 space-y-2 text-arcade-muted">
              <div className="flex justify-between">
                <dt>Version</dt>
                <dd className="font-mono font-bold text-white">
                  v{bundle.version?.versionString ?? "1.0.0"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Game Type</dt>
                <dd className="font-mono uppercase text-white">
                  {bundle.game.gameType.replace("_", " ")}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Engine</dt>
                <dd className="font-mono text-white">
                  {bundle.version?.runtimeManifest?.runtime?.engine ?? "phaser"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Session Watchdog</dt>
                <dd className="font-mono text-white">
                  {bundle.version?.maxSessionMinutes ?? 20} min max
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>Network Access</dt>
                <dd className="font-mono text-emerald-300">BLOCKED (CSP)</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

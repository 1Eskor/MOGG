import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Award,
  Calendar,
  ExternalLink,
  Gamepad2,
  Globe,
  Layers,
  Shield,
  Sparkles,
  ThumbsUp,
  Trophy,
  User,
} from "lucide-react";
import { formatCompactNumber } from "@/lib/utils";
import { getCurrentSessionUser } from "@/services/auth.service";
import {
  getCreatorByHandle,
  resolveReputationTier,
} from "@/services/profiles.service";

export default async function CreatorProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  const [entry, session] = await Promise.all([
    getCreatorByHandle(handle),
    getCurrentSessionUser(),
  ]);

  if (!entry) {
    notFound();
  }

  const { user, profile, games, submissions } = entry;
  const tier = resolveReputationTier(profile.reputation_score);
  const isOwner = session?.user.id === user.id;

  return (
    <div className="space-y-8">
      {/* Creator Header Banner */}
      <section className="rounded-3xl border border-violet-500/30 bg-gradient-to-br from-[#1B113B] via-arcade-surface to-[#250F38] p-6 shadow-neon md:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="flex items-start gap-5">
            {user.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar_url}
                alt={user.display_name}
                className="h-20 w-20 rounded-2xl border border-white/15 object-cover shadow-lg"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-violet-600/30 text-violet-200">
                <User className="h-10 w-10" />
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black text-white md:text-3xl">
                  {user.display_name}
                </h1>
                <span
                  className={`rounded-full border px-3 py-0.5 text-xs font-bold ${tier.accentClass}`}
                >
                  {tier.label}
                </span>
                {(user.role === "admin" || user.role === "moderator") && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                    <Shield className="h-3 w-3" /> {user.role}
                  </span>
                )}
              </div>

              <p className="text-sm font-semibold text-fuchsia-300">
                @{profile.handle}
              </p>

              {profile.headline && (
                <p className="max-w-2xl text-sm text-violet-100/85">
                  {profile.headline}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-arcade-muted">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined{" "}
                  {new Date(user.created_at).toLocaleDateString("en-US", {
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                {profile.website_url && (
                  <a
                    href={profile.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-violet-300 hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Website
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {isOwner && (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/settings/profile"
                className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                Edit Profile
              </Link>
              <Link
                href="/studio"
                className="rounded-xl bg-arcade-cta px-4 py-2 text-xs font-extrabold text-white shadow-neon"
              >
                New Submission
              </Link>
            </div>
          )}
        </div>

        {/* Creator Economy KPI Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
            <p className="text-[11px] text-arcade-muted">Creator Reputation</p>
            <p className="mt-1 font-mono text-xl font-black text-fuchsia-300">
              {formatCompactNumber(profile.reputation_score)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
            <p className="text-[11px] text-arcade-muted">Total Submissions</p>
            <p className="mt-1 font-mono text-xl font-black text-white">
              {profile.total_submissions}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
            <p className="text-[11px] text-arcade-muted">Approved Games</p>
            <p className="mt-1 font-mono text-xl font-black text-emerald-300">
              {profile.approved_games}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
            <p className="text-[11px] text-arcade-muted">Featured Slots</p>
            <p className="mt-1 font-mono text-xl font-black text-amber-300">
              {profile.featured_placements}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
            <p className="text-[11px] text-arcade-muted">Total Plays</p>
            <p className="mt-1 font-mono text-xl font-black text-cyan-300">
              {formatCompactNumber(profile.total_plays)}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
            <p className="text-[11px] text-arcade-muted">Community Votes</p>
            <p className="mt-1 font-mono text-xl font-black text-violet-300">
              {formatCompactNumber(profile.total_votes_received)}
            </p>
          </div>
        </div>
      </section>

      {/* Bio & Badges Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-6 lg:col-span-2">
          <h2 className="text-base font-extrabold text-white">
            About @{profile.handle}
          </h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-arcade-muted">
            {profile.studio_bio ||
              user.bio ||
              "This creator hasn't published a studio story yet."}
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-6">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Award className="h-4 w-4 text-fuchsia-400" />
            Earned Badges
          </h2>
          {Array.isArray(profile.badges) && profile.badges.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {profile.badges.map((badge) => (
                <span
                  key={badge.id}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/40 px-3 py-1.5 text-xs font-bold text-fuchsia-200"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-400" />
                  {badge.label}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-arcade-muted">
              Submit games and earn community votes to unlock achievement
              badges.
            </p>
          )}
        </div>
      </div>

      {/* Published Games */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
          <Gamepad2 className="h-5 w-5 text-violet-400" />
          Games by @{profile.handle} ({games.length})
        </h2>

        {games.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {games.map((g) => (
              <div
                key={g.id}
                className="rounded-2xl border border-arcade-border bg-arcade-surface p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 font-bold uppercase text-violet-200">
                    {g.game_type.replace("_", " ")}
                  </span>
                  <span className="font-mono text-[11px] uppercase text-arcade-muted">
                    {g.status}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-bold text-white">
                  {g.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs text-arcade-muted">
                  {g.short_description}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-arcade-border/70 pt-3 text-xs text-arcade-muted">
                  <span>{formatCompactNumber(g.total_plays)} plays</span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="h-3.5 w-3.5 text-fuchsia-400" />
                    {formatCompactNumber(g.total_votes)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-8 text-center text-xs text-arcade-muted">
            No published games yet.
          </div>
        )}
      </section>

      {/* Submission History */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
          <Layers className="h-5 w-5 text-cyan-400" />
          Submission History ({submissions.length})
        </h2>

        {submissions.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-arcade-border bg-arcade-elevated/60 text-[11px] uppercase tracking-wider text-arcade-muted">
                <tr>
                  <th className="px-4 py-3">Game</th>
                  <th className="px-4 py-3">Lifecycle State</th>
                  <th className="px-4 py-3">Votes</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-arcade-border/60">
                {submissions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="px-4 py-3 font-semibold text-white">
                      {sub.game_title ?? "Untitled Submission"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full border border-violet-500/30 bg-violet-950/50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-violet-200">
                        {sub.state}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-white">
                      {sub.vote_count}
                    </td>
                    <td className="px-4 py-3 text-arcade-muted">
                      {new Date(
                        sub.submitted_at ?? sub.created_at
                      ).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-8 text-center text-xs text-arcade-muted">
            <Sparkles className="mx-auto mb-2 h-5 w-5 text-violet-400" />
            Submission records will appear here as games move through{" "}
            <code>DRAFT → VALIDATING → PENDING → APPROVED → FEATURED</code>.
          </div>
        )}
      </section>
    </div>
  );
}

import Link from "next/link";
import { Award, Gamepad2, ThumbsUp, Trophy, User, Users } from "lucide-react";
import { formatCompactNumber } from "@/lib/utils";
import {
  listCreatorsDirectory,
  resolveReputationTier,
} from "@/services/profiles.service";

export default async function CreatorsDirectoryPage() {
  const creators = await listCreatorsDirectory(36);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-400">
            Creator Economy
          </span>
          <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-black text-white">
            <Users className="h-7 w-7 text-violet-400" />
            MOGG AI Creators
          </h1>
          <p className="mt-1 text-sm text-arcade-muted">
            Ranked by non-monetary Creator Reputation, approved arcade
            placements, and community votes.
          </p>
        </div>

        <Link
          href="/register"
          className="rounded-2xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon"
        >
          Become a Creator
        </Link>
      </div>

      {creators.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {creators.map(({ profile, user }) => {
            const tier = resolveReputationTier(profile.reputation_score);
            return (
              <Link
                key={profile.user_id}
                href={`/creators/${profile.handle}`}
                className="group flex flex-col justify-between rounded-2xl border border-arcade-border bg-arcade-surface p-5 transition hover:-translate-y-0.5 hover:border-violet-500/60 hover:shadow-neon"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {user?.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.avatar_url}
                          alt={user.display_name}
                          className="h-12 w-12 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-600/25 text-violet-200">
                          <User className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <h2 className="font-extrabold text-white group-hover:text-violet-200">
                          {user?.display_name ?? profile.handle}
                        </h2>
                        <p className="text-xs text-fuchsia-300">
                          @{profile.handle}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${tier.accentClass}`}
                    >
                      {tier.label}
                    </span>
                  </div>

                  {profile.headline && (
                    <p className="mt-3 line-clamp-2 text-xs text-arcade-muted">
                      {profile.headline}
                    </p>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-3 gap-2 border-t border-arcade-border/70 pt-3 text-center text-xs">
                  <div>
                    <p className="font-mono font-bold text-white">
                      {formatCompactNumber(profile.reputation_score)}
                    </p>
                    <p className="flex items-center justify-center gap-1 text-[10px] text-arcade-muted">
                      <Award className="h-3 w-3 text-fuchsia-400" /> Rep
                    </p>
                  </div>
                  <div>
                    <p className="font-mono font-bold text-white">
                      {profile.approved_games}
                    </p>
                    <p className="flex items-center justify-center gap-1 text-[10px] text-arcade-muted">
                      <Gamepad2 className="h-3 w-3 text-cyan-400" /> Approved
                    </p>
                  </div>
                  <div>
                    <p className="font-mono font-bold text-white">
                      {formatCompactNumber(profile.total_votes_received)}
                    </p>
                    <p className="flex items-center justify-center gap-1 text-[10px] text-arcade-muted">
                      <ThumbsUp className="h-3 w-3 text-amber-400" /> Votes
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-arcade-border bg-arcade-surface/50 p-12 text-center">
          <Trophy className="mx-auto h-10 w-10 text-violet-400/60" />
          <h2 className="mt-3 text-lg font-extrabold text-white">
            No Creator Profiles Registered Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-arcade-muted">
            Sign up for the first account to automatically initialize your
            Creator Profile, earn the Arcade Pioneer badge, and appear in the
            directory.
          </p>
        </div>
      )}
    </div>
  );
}

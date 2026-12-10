import Link from "next/link";
import {
  BadgeCheck,
  ExternalLink,
  Link2,
  Megaphone,
  Play,
  Sparkles,
  Star,
} from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import { listActiveInfluencersAndCampaigns } from "@/services/influencers.service";
import { CollabSetupClient } from "@/components/influencers/CollabSetupClient";

export default async function CollaborationsHubPage() {
  const [session, { influencers, campaigns }] = await Promise.all([
    getCurrentSessionUser(),
    listActiveInfluencersAndCampaigns(),
  ]);

  let hasInfluencerProfile = false;
  let selectableGames: Array<{ id: string; title: string }> = [];

  if (session) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const [{ data: myInf }, { data: gamesRows }] = await Promise.all([
        supabase
          .from("influencer_profiles")
          .select("user_id")
          .eq("user_id", session.user.id)
          .maybeSingle(),
        supabase
          .from("games")
          .select("id, title")
          .in("status", ["waiting_room", "featured", "draft"])
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      hasInfluencerProfile = Boolean(myInf);
      selectableGames = (gamesRows ?? []).map((g: Record<string, unknown>) => ({
        id: String(g.id),
        title: String(g.title),
      }));
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-400">
          Influencer Collaborations &amp; Branded Experiences
        </span>
        <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-black text-white">
          <Star className="h-7 w-7 text-amber-400" />
          Influencer Exclusives &amp; Collabs
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-arcade-muted">
          Dedicated branded game pages, licensed collaborator asset packs,
          exclusive Main Platform slots, and real-time referral attribution.
        </p>
      </div>

      {session && (
        <CollabSetupClient
          games={selectableGames}
          hasInfluencerProfile={hasInfluencerProfile}
        />
      )}

      {/* Active Campaigns */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
          <Megaphone className="h-5 w-5 text-fuchsia-400" />
          Active Branded Campaigns ({campaigns.length})
        </h2>

        {campaigns.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface"
                style={{ borderTopColor: camp.themeColor, borderTopWidth: 3 }}
              >
                <div className="relative aspect-video bg-gradient-to-br from-violet-950 to-fuchsia-950">
                  {camp.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={camp.thumbnailUrl}
                      alt={camp.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Sparkles className="h-10 w-10 text-violet-400/50" />
                    </div>
                  )}
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-[11px] font-bold text-white backdrop-blur">
                    {camp.influencerBrandName}
                    {camp.verified && (
                      <BadgeCheck className="h-3.5 w-3.5 text-cyan-400" />
                    )}
                  </span>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="text-base font-extrabold text-white">
                      {camp.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-arcade-muted">
                      {camp.description || `Branded edition of ${camp.gameTitle}`}
                    </p>

                    {camp.referralCode && (
                      <div className="mt-3 flex items-center justify-between rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-mono text-cyan-300">
                          <Link2 className="h-3.5 w-3.5" />
                          /r/{camp.referralCode}
                        </span>
                        {camp.metrics && (
                          <span className="font-mono text-arcade-muted">
                            {camp.metrics.clicksCount} clicks ·{" "}
                            {camp.metrics.playSessionsCount} plays
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-arcade-border/70 pt-3">
                    <span className="text-xs text-arcade-muted">
                      {camp.totalPlays} plays
                    </span>
                    <Link
                      href={`/collabs/${camp.slug}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-arcade-cta px-4 py-1.5 text-xs font-extrabold text-white shadow-neon"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      Open Collab
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-arcade-border bg-arcade-surface/50 p-10 text-center text-xs text-arcade-muted">
            No active influencer campaigns yet. Activate your Influencer Brand
            Profile above to launch the first branded experience.
          </div>
        )}
      </section>

      {/* Active Collaborator Profiles */}
      {influencers.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-extrabold text-white">
            Featured Collaborators ({influencers.length})
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {influencers.map((inf) => (
              <div
                key={inf.userId}
                className="rounded-2xl border border-arcade-border bg-arcade-surface p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-white">
                    {inf.brandName}
                  </span>
                  {inf.verified && (
                    <BadgeCheck className="h-4 w-4 text-cyan-400" />
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-arcade-muted">
                  {inf.tagline || `@${inf.slug}`}
                </p>
                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: inf.themeColor }}
                  />
                  <span className="inline-flex items-center gap-1 text-violet-300">
                    Active Partner <ExternalLink className="h-3 w-3" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import Link from "next/link";
import {
  Clock,
  Flame,
  PlusCircle,
  Search,
  Sparkles,
  Star,
  TrendingUp,
} from "lucide-react";
import { getCurrentSessionUser } from "@/services/auth.service";
import {
  getWaitingRoomFeed,
  type WaitingRoomTab,
} from "@/services/voting.service";
import { WaitingRoomBoardClient } from "@/components/waiting-room/WaitingRoomBoardClient";

const TABS: Array<{
  key: WaitingRoomTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "ranked", label: "Top Ranked", icon: TrendingUp },
  { key: "trending", label: "Trending (48h)", icon: Flame },
  { key: "promising", label: "Most Promising", icon: Sparkles },
  { key: "staff", label: "Staff Picks", icon: Star },
  { key: "recent", label: "Recently Submitted", icon: Clock },
];

export default async function WaitingRoomPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string }>;
}) {
  const { tab: rawTab, q } = await searchParams;
  const activeTab: WaitingRoomTab = TABS.some((t) => t.key === rawTab)
    ? (rawTab as WaitingRoomTab)
    : "ranked";

  const session = await getCurrentSessionUser();
  const feed = await getWaitingRoomFeed({
    tab: activeTab,
    searchQuery: q,
    viewerUserId: session?.user.id ?? null,
  });

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-400">
            Competitive Game Marketplace
          </span>
          <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-black text-white">
            <Flame className="h-7 w-7 text-fuchsia-400" />
            The Waiting Room
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-arcade-muted">
            Play isolated demos, upvote standout submissions in real time, and
            help decide which games earn one of the limited Main Platform slots.
          </p>
        </div>

        <Link
          href="/studio/new"
          className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-5 py-3 text-xs font-extrabold text-white shadow-neon"
        >
          <PlusCircle className="h-4 w-4" />
          Submit to Waiting Room
        </Link>
      </div>

      {/* Discovery Filter Bar + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-arcade-border pb-4">
        <div className="flex flex-wrap gap-2">
          {TABS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            const query = q ? `&q=${encodeURIComponent(q)}` : "";
            return (
              <Link
                key={key}
                href={`/waiting-room?tab=${key}${query}`}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-arcade-cta text-white shadow-neon"
                    : "border border-arcade-border bg-arcade-surface text-arcade-muted hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Link>
            );
          })}
        </div>

        <form
          action="/waiting-room"
          method="GET"
          className="relative w-full sm:w-64"
        >
          <input type="hidden" name="tab" value={activeTab} />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-arcade-muted" />
          <input
            type="search"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Filter contenders..."
            className="w-full rounded-xl border border-arcade-border bg-arcade-surface py-2 pl-9 pr-3 text-xs text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none"
          />
        </form>
      </div>

      <WaitingRoomBoardClient
        initialSubmissions={feed.submissions}
        risingCreators={feed.risingCreators}
        isSignedIn={Boolean(session)}
      />
    </div>
  );
}

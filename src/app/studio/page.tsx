import Link from "next/link";
import {
  ArrowRight,
  Code2,
  Download,
  ExternalLink,
  Film,
  Layers,
  PlusCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getCurrentSessionUser } from "@/services/auth.service";
import { listCreatorSubmissions } from "@/services/submissions.service";

const SUBMISSION_TRACKS = [
  {
    type: "ai_media",
    title: "A. AI-Generated Media Games",
    icon: Film,
    accent: "text-fuchsia-400 border-fuchsia-500/30 bg-fuchsia-950/20",
    description:
      "Pre-rendered AI video clips mapped to interactive player decisions and absurd outcomes. Fast to produce, zero coding required.",
  },
  {
    type: "coded",
    title: "B. Coded Phaser Games",
    icon: Code2,
    accent: "text-cyan-400 border-cyan-500/30 bg-cyan-950/20",
    description:
      "Interactive JavaScript/TypeScript Phaser 3 simulations running inside MOGG AI's isolated browser sandbox with strict resource limits.",
  },
  {
    type: "hybrid",
    title: "C. Hybrid Games",
    icon: Layers,
    accent: "text-violet-400 border-violet-500/30 bg-violet-950/20",
    description:
      "Combine AI-generated characters, textures, audio, and cutscenes with conventional Phaser game physics and state logic.",
  },
] as const;

const PIPELINE_STATES = [
  "DRAFT",
  "SUBMITTED",
  "VALIDATING",
  "PENDING",
  "APPROVED",
  "FEATURED",
  "ARCHIVED",
];

export default async function CreatorStudioPage() {
  const session = await getCurrentSessionUser();
  const mySubmissions = session
    ? await listCreatorSubmissions(session.user.id)
    : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-fuchsia-400">
            MOGG AI Creator Studio
          </span>
          <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-black text-white">
            <Sparkles className="h-7 w-7 text-violet-400" />
            Build &amp; Submit Original Games
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-arcade-muted">
            Choose one of three supported creation tracks. Every package goes
            through automated manifest &amp; security validation before entering
            the Waiting Room.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/studio/starter-template"
            download="mogg-phaser-starter.zip"
            className="inline-flex items-center gap-2 rounded-2xl border border-arcade-border bg-arcade-surface px-4 py-3 text-xs font-bold text-violet-200 transition hover:border-violet-500"
          >
            <Download className="h-4 w-4" />
            Phaser Starter ZIP
          </a>

          {session ? (
            <Link
              href="/studio/new"
              className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-5 py-3 text-xs font-extrabold text-white shadow-neon transition hover:opacity-95"
            >
              <PlusCircle className="h-4 w-4" />
              New Game Submission
            </Link>
          ) : (
            <Link
              href="/login?next=/studio"
              className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-5 py-3 text-xs font-extrabold text-white shadow-neon"
            >
              Sign In to Create Draft
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>

      {/* Lifecycle Ribbon */}
      <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
        <p className="text-xs font-bold uppercase tracking-wider text-violet-200">
          Submission Lifecycle Pipeline
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {PIPELINE_STATES.map((st, idx) => (
            <div key={st} className="flex items-center gap-2">
              <span className="rounded-lg border border-violet-500/30 bg-arcade-bg px-2.5 py-1 font-mono text-[11px] font-bold text-violet-200">
                {st}
              </span>
              {idx < PIPELINE_STATES.length - 1 && (
                <span className="text-arcade-muted">→</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Three Creation Tracks */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {SUBMISSION_TRACKS.map((track) => {
          const Icon = track.icon;
          return (
            <Link
              key={track.type}
              href={
                session
                  ? `/studio/new?type=${track.type}`
                  : `/login?next=/studio/new?type=${track.type}`
              }
              className="group flex flex-col justify-between rounded-2xl border border-arcade-border bg-arcade-surface p-6 transition hover:-translate-y-0.5 hover:border-violet-500/60 hover:shadow-neon"
            >
              <div>
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${track.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-extrabold text-white group-hover:text-violet-200">
                  {track.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-arcade-muted">
                  {track.description}
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-arcade-border/70 pt-4 text-[11px] text-violet-300">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Sandboxed runtime
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-fuchsia-300 group-hover:translate-x-0.5 transition">
                  Start Draft
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Creator's Existing Drafts & Submissions */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-white">
          Your Studio Drafts &amp; Submissions ({mySubmissions.length})
        </h2>
        {mySubmissions.length > 0 ? (
          <div className="divide-y divide-arcade-border rounded-2xl border border-arcade-border bg-arcade-surface">
            {mySubmissions.map((sub) => (
              <Link
                key={sub.submissionId}
                href={`/studio/submissions/${sub.submissionId}`}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-xs transition hover:bg-arcade-elevated/60"
              >
                <div className="flex items-center gap-4">
                  {sub.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sub.thumbnailUrl}
                      alt={sub.title}
                      className="h-12 w-20 rounded-lg border border-arcade-border object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-20 items-center justify-center rounded-lg border border-arcade-border bg-arcade-bg text-violet-400/50">
                      <Sparkles className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-bold text-white">{sub.title}</p>
                    <p className="text-arcade-muted">
                      v{sub.versionString} · {sub.gameType.replace("_", " ")} ·
                      Updated {new Date(sub.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-arcade-muted">
                    {sub.voteCount} votes
                  </span>
                  <span className="rounded-full border border-violet-500/40 bg-violet-950/60 px-3 py-1 font-mono text-[10px] font-bold text-violet-200">
                    {sub.state}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-arcade-muted" />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-8 text-center text-xs text-arcade-muted">
            {session
              ? "You have no drafts yet. Click any track above or 'New Game Submission' to create your first draft."
              : "Sign in to create, preview, and submit your games to the Waiting Room."}
          </div>
        )}
      </section>
    </div>
  );
}

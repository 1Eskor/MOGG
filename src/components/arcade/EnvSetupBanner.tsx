import Link from "next/link";
import { AlertTriangle, CheckCircle2, Database, HardDrive } from "lucide-react";
import type { EnvHealthStatus } from "@/lib/env";

export function EnvSetupBanner({ health }: { health: EnvHealthStatus }) {
  if (health.supabasePublicReady && health.r2Ready) {
    return null;
  }

  return (
    <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-950/25 p-4 backdrop-blur-md">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <p className="text-sm font-semibold text-amber-200">
              Infrastructure Connection Required (.env.local)
            </p>
            <p className="mt-0.5 text-xs text-amber-200/80">
              MOGG AI runs exclusively against real Supabase &amp; Cloudflare R2
              backends (no hardcoded mock data). Copy{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-100">
                .env.example
              </code>{" "}
              to{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-100">
                .env.local
              </code>{" "}
              and run{" "}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-100">
                supabase/full_schema_bootstrap.sql
              </code>{" "}
              in your Supabase SQL Editor.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-2.5 py-1">
            <Database className="h-3.5 w-3.5 text-violet-400" />
            Supabase:{" "}
            {health.supabasePublicReady ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                <CheckCircle2 className="h-3 w-3" /> Connected
              </span>
            ) : (
              <span className="font-medium text-amber-300">Pending Keys</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/30 px-2.5 py-1">
            <HardDrive className="h-3.5 w-3.5 text-fuchsia-400" />
            R2 Storage:{" "}
            {health.r2Ready ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                <CheckCircle2 className="h-3 w-3" /> Ready
              </span>
            ) : (
              <span className="font-medium text-amber-300">Pending Keys</span>
            )}
          </span>
          <Link
            href="/api/health"
            className="rounded-full border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 font-medium text-violet-200 hover:bg-violet-500/25"
          >
            Inspect Health JSON
          </Link>
        </div>
      </div>
    </div>
  );
}

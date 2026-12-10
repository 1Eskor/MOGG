import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import { isR2Configured, isSupabaseConfigured } from "@/lib/env";
import { getCurrentSessionUser } from "@/services/auth.service";
import { SubmissionEditorClient } from "@/components/studio/SubmissionEditorClient";
import type { GameType } from "@/types/database";

export default async function NewSubmissionPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/studio");
  }

  const session = await getCurrentSessionUser();
  if (!session) {
    redirect("/login?next=/studio/new");
  }

  const { type } = await searchParams;
  const initialGameType: GameType =
    type === "ai_media" || type === "hybrid" || type === "coded"
      ? type
      : "coded";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Creator Studio
          </Link>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-black text-white">
            <Sparkles className="h-6 w-6 text-fuchsia-400" />
            Create New Game Submission
          </h1>
        </div>
      </div>

      <SubmissionEditorClient
        mode="create"
        initialGameType={initialGameType}
        r2Ready={isR2Configured()}
      />
    </div>
  );
}

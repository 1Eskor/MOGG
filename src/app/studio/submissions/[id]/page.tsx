import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isR2Configured, isSupabaseConfigured } from "@/lib/env";
import { getCurrentSessionUser, isStaffRole } from "@/services/auth.service";
import { getCreatorSubmissionDetail } from "@/services/submissions.service";
import { SubmissionEditorClient } from "@/components/studio/SubmissionEditorClient";

export default async function SubmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isSupabaseConfigured()) {
    redirect("/studio");
  }

  const session = await getCurrentSessionUser();
  if (!session) {
    redirect("/login?next=/studio");
  }

  const { id } = await params;
  const detail = await getCreatorSubmissionDetail(
    session.user.id,
    id,
    isStaffRole(session.user.role)
  );

  if (!detail) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/studio"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Creator Studio
        </Link>
        <h1 className="mt-2 text-2xl font-black text-white">
          {detail.game.title}
        </h1>
        <p className="text-xs text-arcade-muted">
          Submission ID: <code>{detail.submission.id}</code> · Slug:{" "}
          <code>{detail.game.slug}</code>
        </p>
      </div>

      <SubmissionEditorClient
        mode="edit"
        initialDetail={detail}
        r2Ready={isR2Configured()}
      />
    </div>
  );
}

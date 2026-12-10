import Link from "next/link";
import { redirect } from "next/navigation";
import { ExternalLink, UserCog } from "lucide-react";
import { isR2Configured, isSupabaseConfigured } from "@/lib/env";
import { getCurrentSessionUser } from "@/services/auth.service";
import { ProfileSettingsForm } from "@/components/profile/ProfileSettingsForm";

export default async function ProfileSettingsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-8 text-center">
        <h1 className="text-xl font-extrabold text-white">
          Connect Supabase to Edit Profiles
        </h1>
        <p className="mt-2 text-xs text-arcade-muted">
          Add your Supabase credentials to <code>.env.local</code> and sign in
          to customize your Creator Profile.
        </p>
      </div>
    );
  }

  const session = await getCurrentSessionUser();
  if (!session) {
    redirect("/login?next=/settings/profile");
  }

  const publicHandle = session.creatorProfile?.handle ?? session.user.username;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-white">
            <UserCog className="h-6 w-6 text-fuchsia-400" />
            Account &amp; Creator Profile
          </h1>
          <p className="mt-1 text-xs text-arcade-muted">
            Manage your public creator attribution, avatar, and biography.
          </p>
        </div>

        <Link
          href={`/creators/${publicHandle}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-border bg-arcade-surface px-3.5 py-2 text-xs font-bold text-violet-200 transition hover:border-violet-500"
        >
          View Public Profile
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>

      <ProfileSettingsForm
        user={session.user}
        creatorProfile={session.creatorProfile}
        r2Ready={isR2Configured()}
      />
    </div>
  );
}

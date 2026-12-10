"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Loader2, Save, Upload } from "lucide-react";
import {
  updateProfileAction,
  type ProfileActionState,
} from "@/app/actions/profile.actions";
import type { CreatorProfileRecord, UserRecord } from "@/types/database";

const initialState: ProfileActionState = {};

export function ProfileSettingsForm({
  user,
  creatorProfile,
  r2Ready,
}: {
  user: UserRecord;
  creatorProfile: CreatorProfileRecord | null;
  r2Ready: boolean;
}) {
  const [state, formAction, isPending] = useActionState(
    updateProfileAction,
    initialState
  );
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url ?? "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleAvatarFileSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingAvatar(true);

    try {
      const presignRes = await fetch("/api/storage/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetKind: "thumbnail",
          fileName: file.name,
          mimeType: file.type,
          byteSize: file.size,
        }),
      });

      const payload = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(payload.error ?? "Could not presign R2 upload.");
      }

      const uploadRes = await fetch(payload.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error(
          "Direct upload to Cloudflare R2 failed. Check R2 bucket CORS configuration."
        );
      }

      if (payload.publicUrl) {
        setAvatarUrl(payload.publicUrl);
      } else {
        throw new Error(
          "Uploaded to R2, but NEXT_PUBLIC_R2_PUBLIC_BASE_URL is not configured for public display."
        );
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Avatar upload failed."
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  return (
    <form action={formAction} className="space-y-6">
      {state.error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-200">
          {state.error}
        </div>
      )}

      {state.success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          {state.success}
        </div>
      )}

      {/* Account Identity */}
      <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-6">
        <h2 className="text-base font-extrabold text-white">
          Public Account Identity
        </h2>
        <p className="mt-0.5 text-xs text-arcade-muted">
          Displayed alongside your Waiting Room votes, comments, and arcade
          sessions.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="displayName"
              className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
            >
              Display Name
            </label>
            <input
              id="displayName"
              name="displayName"
              type="text"
              required
              defaultValue={user.display_name}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="handle"
              className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
            >
              Creator Studio Handle (@)
            </label>
            <input
              id="handle"
              name="handle"
              type="text"
              required
              defaultValue={creatorProfile?.handle ?? user.username}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="avatarUrl"
            className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
          >
            Avatar Image URL (or Direct R2 Upload)
          </label>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
            <input
              id="avatarUrl"
              name="avatarUrl"
              type="url"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none"
            />

            {r2Ready && (
              <label className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-violet-500/40 bg-violet-600/20 px-4 py-2.5 text-xs font-bold text-violet-200 transition hover:bg-violet-600/30">
                {uploadingAvatar ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Upload to R2
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarFileSelect}
                  disabled={uploadingAvatar}
                  className="hidden"
                />
              </label>
            )}
          </div>
          {uploadError && (
            <p className="mt-1.5 text-xs text-red-300">{uploadError}</p>
          )}
        </div>

        <div className="mt-4">
          <label
            htmlFor="bio"
            className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
          >
            Short Player Bio
          </label>
          <textarea
            id="bio"
            name="bio"
            rows={2}
            maxLength={500}
            defaultValue={user.bio}
            placeholder="Tell the community what kind of absurd games you love..."
            className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Creator Profile Details */}
      <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-6">
        <h2 className="text-base font-extrabold text-white">
          Creator Studio Showcase
        </h2>
        <p className="mt-0.5 text-xs text-arcade-muted">
          Featured on your public Creator page and attributed on every game card
          you publish.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="headline"
              className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
            >
              Creator Tagline
            </label>
            <input
              id="headline"
              name="headline"
              type="text"
              maxLength={140}
              defaultValue={creatorProfile?.headline ?? ""}
              placeholder="Chaos physics & surreal AI cinema"
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="websiteUrl"
              className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
            >
              Portfolio / Website URL
            </label>
            <input
              id="websiteUrl"
              name="websiteUrl"
              type="url"
              defaultValue={creatorProfile?.website_url ?? ""}
              placeholder="https://yourstudio.dev"
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="studioBio"
            className="block text-xs font-semibold uppercase tracking-wider text-violet-200"
          >
            Creator Story &amp; Tools
          </label>
          <textarea
            id="studioBio"
            name="studioBio"
            rows={4}
            maxLength={2000}
            defaultValue={creatorProfile?.studio_bio ?? ""}
            placeholder="Share your creative workflow, Phaser experiments, or AI pipelines..."
            className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white placeholder:text-arcade-muted focus:border-violet-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-6 py-3 text-sm font-extrabold text-white shadow-neon transition hover:opacity-95 disabled:opacity-60"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Save Profile Changes
            </>
          )}
        </button>
      </div>
    </form>
  );
}

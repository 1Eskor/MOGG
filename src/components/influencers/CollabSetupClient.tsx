"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Megaphone,
  Plus,
  Sparkles,
} from "lucide-react";

export function CollabSetupClient({
  games,
  hasInfluencerProfile,
}: {
  games: Array<{ id: string; title: string }>;
  hasInfluencerProfile: boolean;
}) {
  const router = useRouter();
  const [brandName, setBrandName] = useState("");
  const [brandSlug, setBrandSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [themeColor, setThemeColor] = useState("#D946EF");

  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const [campTitle, setCampTitle] = useState("");
  const [campSlug, setCampSlug] = useState("");
  const [campDesc, setCampDesc] = useState("");
  const [licenseName, setLicenseName] = useState("");
  const [licenseOwner, setLicenseOwner] = useState("");
  const [exclusiveRequested, setExclusiveRequested] = useState(true);

  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null
  );

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy("profile");
    try {
      const res = await fetch("/api/influencers/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName,
          slug: brandSlug,
          tagline,
          themeColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save profile.");
      setFeedback({
        ok: true,
        msg: `Influencer brand "${brandName}" activated! You can now launch branded campaigns.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Save failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy("campaign");
    try {
      const licensedAssets =
        licenseName.trim() && licenseOwner.trim()
          ? [
              {
                name: licenseName.trim(),
                owner: licenseOwner.trim(),
                licenseType: "Branded Collaboration License",
              },
            ]
          : [];

      const res = await fetch("/api/influencers/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId,
          title: campTitle,
          slug: campSlug,
          description: campDesc,
          licensedAssets,
          exclusiveSlotRequested: exclusiveRequested,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not create campaign.");
      setFeedback({
        ok: true,
        msg: `Campaign "${campTitle}" is live! Share referral link /r/${data.referral.code}`,
      });
      setCampTitle("");
      setCampSlug("");
      setCampDesc("");
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Creation failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.ok
              ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
              : "border-red-500/40 bg-red-950/40 text-red-200"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-red-400" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {!hasInfluencerProfile ? (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-fuchsia-500/35 bg-arcade-surface p-6 space-y-4"
        >
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Sparkles className="h-5 w-5 text-fuchsia-400" />
            Step 1: Register Your Influencer Brand Profile
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input
              type="text"
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="Brand Name (e.g., NeonStream)"
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-xs text-white"
            />
            <input
              type="text"
              required
              pattern="^[a-z0-9-]+$"
              value={brandSlug}
              onChange={(e) => setBrandSlug(e.target.value.toLowerCase())}
              placeholder="brand-slug"
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 font-mono text-xs text-white"
            />
            <div className="flex items-center gap-2 rounded-xl border border-arcade-border bg-arcade-bg px-3 py-1.5">
              <span className="text-xs text-arcade-muted">Accent:</span>
              <input
                type="color"
                value={themeColor}
                onChange={(e) => setThemeColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
              />
              <span className="font-mono text-xs text-white">{themeColor}</span>
            </div>
          </div>
          <input
            type="text"
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Short collaborator tagline..."
            className="w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon"
          >
            {busy === "profile" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Activate Influencer Profile
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleCreateCampaign}
          className="rounded-2xl border border-violet-500/35 bg-arcade-surface p-6 space-y-4"
        >
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Megaphone className="h-5 w-5 text-fuchsia-400" />
            Launch Branded Collaboration Campaign
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <select
              required
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2.5 text-xs text-white"
            >
              {games.length === 0 ? (
                <option value="">No games available yet</option>
              ) : (
                games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))
              )}
            </select>
            <input
              type="text"
              required
              value={campTitle}
              onChange={(e) => setCampTitle(e.target.value)}
              placeholder="Campaign Title"
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-xs text-white"
            />
            <input
              type="text"
              required
              pattern="^[a-z0-9-]+$"
              value={campSlug}
              onChange={(e) => setCampSlug(e.target.value.toLowerCase())}
              placeholder="campaign-url-slug"
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 font-mono text-xs text-white"
            />
          </div>

          <input
            type="text"
            value={campDesc}
            onChange={(e) => setCampDesc(e.target.value)}
            placeholder="Describe this branded collaboration event..."
            className="w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-xs text-white"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              value={licenseName}
              onChange={(e) => setLicenseName(e.target.value)}
              placeholder="Licensed Asset Pack Name (optional)"
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={licenseOwner}
              onChange={(e) => setLicenseOwner(e.target.value)}
              placeholder="Rights / License Holder (optional)"
              className="rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2 text-xs text-white"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-arcade-muted">
            <input
              type="checkbox"
              checked={exclusiveRequested}
              onChange={(e) => setExclusiveRequested(e.target.checked)}
              className="h-4 w-4 accent-fuchsia-500"
            />
            Request temporary Influencer-Exclusive Main Platform slot
          </label>

          <button
            type="submit"
            disabled={!gameId || busy !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon disabled:opacity-50"
          >
            {busy === "campaign" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Megaphone className="h-4 w-4" />
            )}
            Create Campaign &amp; Generate Referral Link
          </button>
        </form>
      )}
    </div>
  );
}

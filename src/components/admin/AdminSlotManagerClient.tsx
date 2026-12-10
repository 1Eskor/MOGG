"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Crown,
  ExternalLink,
  Loader2,
  RefreshCw,
  Rocket,
} from "lucide-react";
import type { SlotKind, SubmissionState } from "@/types/database";

interface ActiveSlotItem {
  id: string;
  slotNumber: number;
  slotKind: SlotKind;
  gameId: string;
  gameSlug: string;
  gameTitle: string;
  totalPlays: number;
  totalVotes: number;
  endsAt: string | null;
  isManualOverride: boolean;
}

interface EligibleSubmissionItem {
  submissionId: string;
  gameId: string;
  state: SubmissionState;
  voteCount: number;
  compositeRankScore: number;
  gameTitle: string;
  gameSlug: string;
  gameType: string;
  creatorHandle: string;
}

export function AdminSlotManagerClient({
  maxActiveSlots,
  activeSlots,
  eligibleSubmissions,
}: {
  maxActiveSlots: number;
  activeSlots: ActiveSlotItem[];
  eligibleSubmissions: EligibleSubmissionItem[];
}) {
  const router = useRouter();
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(
    eligibleSubmissions[0]?.submissionId ?? ""
  );
  const [slotNumber, setSlotNumber] = useState(1);
  const [slotKind, setSlotKind] = useState<SlotKind>("featured_hero");
  const [durationDays, setDurationDays] = useState<string>("14");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  async function handlePromote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSubmissionId) return;
    setFeedback(null);
    setBusy("promote");

    try {
      const res = await fetch("/api/admin/slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: selectedSubmissionId,
          slotNumber: Number(slotNumber),
          slotKind,
          durationDays: durationDays ? Number(durationDays) : null,
          isManualOverride: true,
          rotationNotes: notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Promotion failed.");
      setFeedback({
        ok: true,
        msg: `Promoted submission to Main Platform Slot #${slotNumber} (${slotKind}). Logged to audit_logs.`,
      });
      setNotes("");
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Failed to promote.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleArchive(slotId: string, num: number) {
    setFeedback(null);
    setBusy(`archive-${slotId}`);
    try {
      const res = await fetch("/api/admin/slots", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId,
          reason: `Manually archived from Slot #${num} by staff`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Archive failed.");
      setFeedback({
        ok: true,
        msg: `Slot #${num} archived and recorded in audit_logs.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Archive failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleRunRotationSweep() {
    setFeedback(null);
    setBusy("sweep");
    try {
      const res = await fetch("/api/admin/slots", { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Sweep failed.");
      setFeedback({
        ok: true,
        msg: `Rotation sweep evaluated ${data.evaluatedCount} active slot(s) and archived ${data.archivedCount}.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Sweep failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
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

      {/* Promote Waiting Room Game Form */}
      <form
        onSubmit={handlePromote}
        className="rounded-2xl border border-violet-500/35 bg-arcade-surface p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
              <Rocket className="h-5 w-5 text-fuchsia-400" />
              Promote Waiting Room Submission to Main Platform Slot
            </h2>
            <p className="text-xs text-arcade-muted">
              Allocating an occupied slot cleanly archives the displaced game
              and logs every transition.
            </p>
          </div>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleRunRotationSweep}
            className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2 text-xs font-bold text-violet-200 hover:border-violet-500"
          >
            {busy === "sweep" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Run Rotation Sweep
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-violet-200">
              Eligible Waiting Room Submission
            </label>
            <select
              required
              value={selectedSubmissionId}
              onChange={(e) => setSelectedSubmissionId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2.5 text-xs text-white"
            >
              {eligibleSubmissions.length === 0 ? (
                <option value="">No PENDING / APPROVED submissions yet</option>
              ) : (
                eligibleSubmissions.map((s) => (
                  <option key={s.submissionId} value={s.submissionId}>
                    {s.gameTitle} (@{s.creatorHandle}) — {s.voteCount} votes [
                    {s.state}]
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-violet-200">
              Slot Number (1–{maxActiveSlots})
            </label>
            <input
              type="number"
              min={1}
              max={maxActiveSlots}
              required
              value={slotNumber}
              onChange={(e) => setSlotNumber(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2.5 font-mono text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-violet-200">
              Slot Type
            </label>
            <select
              value={slotKind}
              onChange={(e) => setSlotKind(e.target.value as SlotKind)}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2.5 text-xs text-white"
            >
              <option value="featured_hero">Featured Hero (Slot #1)</option>
              <option value="standard">Standard Arcade Slot</option>
              <option value="influencer_exclusive">Influencer Exclusive</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-violet-200">
              Rotation Duration (Days, blank = open)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-violet-200">
              Editorial / Audit Note
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Selected for strong Waiting Room engagement & original mechanics"
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!selectedSubmissionId || busy !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon disabled:opacity-50"
          >
            {busy === "promote" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Crown className="h-4 w-4" />
            )}
            Promote to Slot #{slotNumber}
          </button>
        </div>
      </form>

      {/* Active Slots Table */}
      <div className="space-y-3">
        <h3 className="text-base font-extrabold text-white">
          Active Main Platform Slots ({activeSlots.length} / {maxActiveSlots})
        </h3>
        {activeSlots.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-arcade-border bg-arcade-elevated/60 uppercase text-arcade-muted">
                <tr>
                  <th className="px-4 py-3">Slot</th>
                  <th className="px-4 py-3">Game</th>
                  <th className="px-4 py-3">Kind</th>
                  <th className="px-4 py-3">Plays / Votes</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-arcade-border/60">
                {activeSlots.map((slot) => (
                  <tr key={slot.id}>
                    <td className="px-4 py-3 font-mono font-bold text-amber-300">
                      #{slot.slotNumber}
                    </td>
                    <td className="px-4 py-3 font-bold text-white">
                      <Link
                        href={`/games/${slot.gameSlug}`}
                        className="inline-flex items-center gap-1 hover:text-fuchsia-300"
                      >
                        {slot.gameTitle}
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] uppercase text-violet-200">
                      {slot.slotKind.replace("_", " ")}
                    </td>
                    <td className="px-4 py-3 font-mono text-arcade-muted">
                      {slot.totalPlays} plays · {slot.totalVotes} votes
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => handleArchive(slot.id, slot.slotNumber)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/30 px-2.5 py-1 text-[11px] font-bold text-red-200 hover:bg-red-900/40"
                      >
                        <Archive className="h-3 w-3" />
                        Archive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-6 text-center text-xs text-arcade-muted">
            No active slots occupied yet. Promote an eligible Waiting Room
            submission above to light up the Main Arcade.
          </div>
        )}
      </div>
    </div>
  );
}

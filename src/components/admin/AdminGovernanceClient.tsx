"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  Flag,
  Loader2,
  Settings,
  UserCheck,
  Users,
} from "lucide-react";

interface ModerationItem {
  submissionId: string;
  state: string;
  voteCount: number;
  gameSlug: string;
  gameTitle: string;
  gameType: string;
  isStaffPick: boolean;
  creatorHandle: string;
  validationPassed: boolean;
}

interface FlaggedVoteItem {
  voteId: string;
  status: string;
  disputeReason: string;
  accountAgeHours: number;
  voterUsername: string;
  gameTitle: string;
  createdAt: string;
}

interface CreatorAccountItem {
  id: string;
  username: string;
  displayName: string;
  role: string;
  isSuspended: boolean;
  suspendedReason: string | null;
}

export function AdminGovernanceClient({
  isAdmin,
  moderationQueue,
  flaggedVotes,
  creatorsList,
  currentMaxSlots,
  currentVotingDays,
}: {
  isAdmin: boolean;
  moderationQueue: ModerationItem[];
  flaggedVotes: FlaggedVoteItem[];
  creatorsList: CreatorAccountItem[];
  currentMaxSlots: number;
  currentVotingDays: number;
}) {
  const router = useRouter();
  const [selectedSubId, setSelectedSubId] = useState(
    moderationQueue[0]?.submissionId ?? ""
  );
  const [originalityScore, setOriginalityScore] = useState(8);
  const [technicalScore, setTechnicalScore] = useState(8);
  const [editorialScore, setEditorialScore] = useState(8);
  const [decision, setDecision] = useState<
    "approve" | "reject" | "request_changes" | "suspend"
  >("approve");
  const [isStaffPick, setIsStaffPick] = useState(false);
  const [reviewNotes, setReviewNotes] = useState("");

  const [maxSlotsInput, setMaxSlotsInput] = useState(currentMaxSlots);
  const [votingDaysInput, setVotingDaysInput] = useState(currentVotingDays);

  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null
  );

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSubId) return;
    setFeedback(null);
    setBusy("review");
    try {
      const res = await fetch("/api/admin/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId: selectedSubId,
          securityPassed: decision === "approve",
          functionalityPassed: decision === "approve",
          originalityScore: Number(originalityScore),
          technicalScore: Number(technicalScore),
          editorialScore: Number(editorialScore),
          decision,
          isStaffPick,
          notes: reviewNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Review failed.");
      setFeedback({
        ok: true,
        msg: `Moderation saved → ${data.nextState} (Composite Score: ${data.compositeScore}). Logged to audit_logs.`,
      });
      setReviewNotes("");
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Review failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleResolveDispute(
    voteId: string,
    resolution: "active" | "voided"
  ) {
    setFeedback(null);
    setBusy(`dispute-${voteId}`);
    try {
      const res = await fetch("/api/admin/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voteId,
          resolution,
          reason:
            resolution === "voided"
              ? "Voided as manipulated/sybil vote by staff."
              : "Verified legitimate by staff review.",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Dispute resolution failed.");
      setFeedback({
        ok: true,
        msg: `Vote ${voteId.slice(0, 8)} marked ${resolution}.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleSuspend(user: CreatorAccountItem) {
    setFeedback(null);
    setBusy(`user-${user.id}`);
    try {
      const res = await fetch("/api/admin/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: user.id,
          suspend: !user.isSuspended,
          reason: !user.isSuspended
            ? "Account suspended by platform moderation."
            : "Account reinstated by platform moderation.",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Account action failed.");
      setFeedback({
        ok: true,
        msg: `@${user.username} ${!user.isSuspended ? "suspended" : "reinstated"}. Logged to audit_logs.`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleUpdateSettings(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy("settings");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          maxActiveSlots: Number(maxSlotsInput),
          defaultVotingPeriodDays: Number(votingDaysInput),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Settings update failed.");
      setFeedback({
        ok: true,
        msg: `Platform settings updated (${maxSlotsInput} max slots, ${votingDaysInput}-day voting window).`,
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        msg: err instanceof Error ? err.message : "Failed.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-8">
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

      {/* 1. Submission Moderation Review Rubric */}
      <form
        onSubmit={handleSubmitReview}
        className="rounded-2xl border border-arcade-border bg-arcade-surface p-6 space-y-4"
      >
        <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
          <ClipboardCheck className="h-5 w-5 text-cyan-400" />
          Submission Moderation &amp; Editorial Scoring Rubric
        </h2>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-violet-200">
              Select Submission to Review
            </label>
            <select
              value={selectedSubId}
              onChange={(e) => setSelectedSubId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2.5 text-xs text-white"
            >
              {moderationQueue.length === 0 ? (
                <option value="">Moderation queue is empty</option>
              ) : (
                moderationQueue.map((m) => (
                  <option key={m.submissionId} value={m.submissionId}>
                    {m.gameTitle} (@{m.creatorHandle}) · {m.state} ·{" "}
                    {m.voteCount} votes
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-violet-200">
              Moderation Decision
            </label>
            <select
              value={decision}
              onChange={(e) =>
                setDecision(
                  e.target.value as
                    | "approve"
                    | "reject"
                    | "request_changes"
                    | "suspend"
                )
              }
              className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2.5 text-xs text-white"
            >
              <option value="approve">Approve for Promotion Pool</option>
              <option value="request_changes">Request Revision (Reject)</option>
              <option value="reject">Reject Submission</option>
              <option value="suspend">Emergency Suspend / Remove</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs text-arcade-muted">
              Originality (1–10):{" "}
              <strong className="text-white">{originalityScore}</strong>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={originalityScore}
              onChange={(e) => setOriginalityScore(Number(e.target.value))}
              className="mt-1 w-full accent-fuchsia-500"
            />
          </div>
          <div>
            <label className="block text-xs text-arcade-muted">
              Technical Quality (1–10):{" "}
              <strong className="text-white">{technicalScore}</strong>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={technicalScore}
              onChange={(e) => setTechnicalScore(Number(e.target.value))}
              className="mt-1 w-full accent-cyan-400"
            />
          </div>
          <div>
            <label className="block text-xs text-arcade-muted">
              Editorial Score (1–10):{" "}
              <strong className="text-white">{editorialScore}</strong>
            </label>
            <input
              type="range"
              min={1}
              max={10}
              value={editorialScore}
              onChange={(e) => setEditorialScore(Number(e.target.value))}
              className="mt-1 w-full accent-violet-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-xs text-amber-200">
            <input
              type="checkbox"
              checked={isStaffPick}
              onChange={(e) => setIsStaffPick(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            Award MOGG AI Staff Pick Badge
          </label>

          {selectedSubId && (
            <Link
              href={`/studio/submissions/${selectedSubId}`}
              className="inline-flex items-center gap-1 text-xs font-bold text-cyan-300 hover:underline"
            >
              Inspect Package &amp; Validation Report
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <input
          type="text"
          value={reviewNotes}
          onChange={(e) => setReviewNotes(e.target.value)}
          placeholder="Moderation notes sent to creator & logged to audit_logs..."
          className="w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2 text-xs text-white"
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!selectedSubId || busy !== null}
            className="inline-flex items-center gap-2 rounded-xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon disabled:opacity-50"
          >
            {busy === "review" && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Review Decision
          </button>
        </div>
      </form>

      {/* 2. Voting Disputes Queue */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
          <Flag className="h-5 w-5 text-amber-400" />
          Flagged &amp; Disputed Votes ({flaggedVotes.length})
        </h2>
        {flaggedVotes.length > 0 ? (
          <div className="divide-y divide-arcade-border rounded-2xl border border-arcade-border bg-arcade-surface">
            {flaggedVotes.map((v) => (
              <div
                key={v.voteId}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    @{v.voterUsername} → {v.gameTitle}
                  </p>
                  <p className="text-arcade-muted">
                    {v.disputeReason} · Account age: {v.accountAgeHours}h
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => handleResolveDispute(v.voteId, "active")}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 font-bold text-emerald-200 hover:bg-emerald-900/50"
                  >
                    Approve Vote
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => handleResolveDispute(v.voteId, "voided")}
                    className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-1.5 font-bold text-red-200 hover:bg-red-900/50"
                  >
                    Void Vote
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-6 text-center text-xs text-arcade-muted">
            No flagged or disputed votes in the queue.
          </div>
        )}
      </section>

      {/* 3. Creator Account Management */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
          <Users className="h-5 w-5 text-violet-400" />
          Creator Accounts ({creatorsList.length})
        </h2>
        <div className="overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-arcade-border bg-arcade-elevated/60 uppercase text-arcade-muted">
              <tr>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-arcade-border/60">
              {creatorsList.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-bold text-white">
                    {u.displayName}{" "}
                    <span className="font-normal text-fuchsia-300">
                      @{u.username}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono uppercase text-arcade-muted">
                    {u.role}
                  </td>
                  <td className="px-4 py-3">
                    {u.isSuspended ? (
                      <span className="rounded bg-red-500/20 px-2 py-0.5 font-bold text-red-300">
                        SUSPENDED
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300">
                        ACTIVE
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {u.role !== "admin" && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => handleToggleSuspend(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-arcade-border bg-arcade-bg px-2.5 py-1 text-[11px] font-bold text-white hover:border-violet-500"
                      >
                        {u.isSuspended ? (
                          <>
                            <UserCheck className="h-3 w-3 text-emerald-400" />
                            Reinstate
                          </>
                        ) : (
                          <>
                            <Ban className="h-3 w-3 text-red-400" />
                            Suspend
                          </>
                        )}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Configurable Platform Settings (Admin Only) */}
      {isAdmin && (
        <form
          onSubmit={handleUpdateSettings}
          className="rounded-2xl border border-arcade-border bg-arcade-surface p-6 space-y-4"
        >
          <h2 className="flex items-center gap-2 text-base font-extrabold text-white">
            <Settings className="h-5 w-5 text-violet-400" />
            Platform Slot &amp; Voting Window Settings
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-violet-200">
                Max Active Main Platform Slots
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={maxSlotsInput}
                onChange={(e) => setMaxSlotsInput(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-violet-200">
                Default Voting Period (Days)
              </label>
              <input
                type="number"
                min={1}
                max={90}
                value={votingDaysInput}
                onChange={(e) => setVotingDaysInput(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy !== null}
                className="w-full rounded-xl bg-arcade-cta px-4 py-2 text-xs font-extrabold text-white shadow-neon"
              >
                Save Platform Settings
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}

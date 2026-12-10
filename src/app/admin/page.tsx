import { redirect } from "next/navigation";
import {
  Activity,
  Flag,
  Gamepad2,
  Lock,
  ShieldCheck,
  ThumbsUp,
  Trophy,
  Users,
} from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdminGovernanceOverview } from "@/services/admin.service";
import { getCurrentSessionUser, isStaffRole } from "@/services/auth.service";
import { getAdminSlotBoard } from "@/services/slots.service";
import { AdminSlotManagerClient } from "@/components/admin/AdminSlotManagerClient";
import { AdminGovernanceClient } from "@/components/admin/AdminGovernanceClient";

export default async function AdminOverviewPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-8 text-center">
        <h1 className="text-xl font-extrabold text-white">
          Administration Panel Requires Supabase Connection
        </h1>
        <p className="mt-2 text-xs text-arcade-muted">
          Connect Supabase in <code>.env.local</code> and assign your user{" "}
          <code>role = &apos;admin&apos;</code> in <code>public.users</code>.
        </p>
      </div>
    );
  }

  const session = await getCurrentSessionUser();
  if (!session) {
    redirect("/login?next=/admin");
  }

  if (!isStaffRole(session.user.role)) {
    return (
      <div className="mx-auto my-12 max-w-lg rounded-3xl border border-red-500/30 bg-red-950/20 p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-red-400" />
        <h1 className="mt-3 text-xl font-black text-white">
          Restricted Staff Area
        </h1>
        <p className="mt-2 text-xs text-arcade-muted">
          Only accounts with <code>moderator</code> or <code>admin</code> roles
          may access submission moderation, slot management, and audit logs.
        </p>
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const [slotBoard, governance, { data: recentAudits }] = await Promise.all([
    getAdminSlotBoard(),
    getAdminGovernanceOverview(),
    supabase
      ? supabase
          .from("audit_logs")
          .select("id, action, target_type, target_id, reason, created_at")
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <div className="space-y-10">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
          Governance, Moderation &amp; Platform Analytics
        </span>
        <h1 className="mt-1 flex items-center gap-2.5 text-3xl font-black text-white">
          <ShieldCheck className="h-7 w-7 text-amber-400" />
          MOGG AI Administration
        </h1>
        <p className="mt-1 text-xs text-arcade-muted">
          Every administrative action is recorded in the append-only{" "}
          <code>public.audit_logs</code> table.
        </p>
      </div>

      {/* Platform-Wide Analytics Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-4">
          <div className="flex items-center justify-between text-[11px] text-arcade-muted">
            <span>Accounts</span>
            <Users className="h-3.5 w-3.5 text-violet-400" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-black text-white">
            {governance.platformStats.totalUsers}
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-4">
          <div className="flex items-center justify-between text-[11px] text-arcade-muted">
            <span>Games</span>
            <Gamepad2 className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-black text-white">
            {governance.platformStats.totalGames}
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-4">
          <div className="flex items-center justify-between text-[11px] text-arcade-muted">
            <span>Active Slots</span>
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-black text-amber-300">
            {slotBoard.activeSlots.length}/{slotBoard.config.max_active_slots}
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-4">
          <div className="flex items-center justify-between text-[11px] text-arcade-muted">
            <span>Play Sessions</span>
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-black text-emerald-300">
            {governance.platformStats.totalSessions}
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-4">
          <div className="flex items-center justify-between text-[11px] text-arcade-muted">
            <span>Active Votes</span>
            <ThumbsUp className="h-3.5 w-3.5 text-fuchsia-400" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-black text-white">
            {governance.platformStats.totalActiveVotes}
          </p>
        </div>

        <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-4">
          <div className="flex items-center justify-between text-[11px] text-arcade-muted">
            <span>Disputes</span>
            <Flag className="h-3.5 w-3.5 text-red-400" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-black text-red-300">
            {governance.platformStats.flaggedVotesCount}
          </p>
        </div>
      </div>

      {/* Slot Allocation & Rotation Board */}
      <AdminSlotManagerClient
        maxActiveSlots={slotBoard.config.max_active_slots}
        activeSlots={slotBoard.activeSlots}
        eligibleSubmissions={slotBoard.eligibleSubmissions}
      />

      {/* Full Governance: Moderation Rubric, Disputes, Creator Accounts & Settings */}
      <AdminGovernanceClient
        isAdmin={session.user.role === "admin"}
        moderationQueue={governance.moderationQueue}
        flaggedVotes={governance.flaggedVotes}
        creatorsList={governance.creatorsList}
        currentMaxSlots={slotBoard.config.max_active_slots}
        currentVotingDays={governance.defaultVotingDays}
      />

      {/* Immutable Audit Log Stream */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold text-white">
          Immutable Audit Log Stream
        </h2>
        {recentAudits && recentAudits.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-arcade-border bg-arcade-surface">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-arcade-border bg-arcade-elevated/60 uppercase text-arcade-muted">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-arcade-border/60">
                {recentAudits.map((log: Record<string, unknown>) => (
                  <tr key={String(log.id)}>
                    <td className="px-4 py-3 font-mono font-bold text-white">
                      {String(log.action)}
                    </td>
                    <td className="px-4 py-3 text-arcade-muted">
                      {String(log.target_type)}:
                      {String(log.target_id).slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 text-arcade-muted">
                      {String(log.reason ?? "—")}
                    </td>
                    <td className="px-4 py-3 text-arcade-muted">
                      {new Date(String(log.created_at)).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-8 text-center text-xs text-arcade-muted">
            No administrative mutations logged yet.
          </div>
        )}
      </section>
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, CheckCheck, ExternalLink, Loader2 } from "lucide-react";

interface NotificationRow {
  id: string;
  category: string;
  title: string;
  body: string;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}

export function NotificationsListClient({
  notifications,
}: {
  notifications: NotificationRow[];
}) {
  const router = useRouter();
  const [marking, setMarking] = useState(false);
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  async function handleMarkAllRead() {
    setMarking(true);
    try {
      await fetch("/api/notifications/read", { method: "POST" });
      router.refresh();
    } finally {
      setMarking(false);
    }
  }

  return (
    <section id="notifications" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
          <Bell className="h-5 w-5 text-violet-400" />
          Notifications ({unreadCount} unread)
        </h2>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={marking}
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-border bg-arcade-surface px-3 py-1.5 text-xs font-bold text-violet-200 hover:border-violet-500"
          >
            {marking ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
            )}
            Mark All Read
          </button>
        )}
      </div>

      {notifications.length > 0 ? (
        <div className="divide-y divide-arcade-border rounded-2xl border border-arcade-border bg-arcade-surface">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`px-5 py-4 ${!n.read_at ? "bg-violet-950/20" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!n.read_at && (
                    <span className="h-2 w-2 rounded-full bg-fuchsia-400" />
                  )}
                  <p className="text-sm font-bold text-white">{n.title}</p>
                </div>
                <span className="text-[11px] text-arcade-muted">
                  {new Date(n.created_at).toLocaleDateString()}
                </span>
              </div>
              <p className="mt-1 text-xs text-arcade-muted">{n.body}</p>
              {n.action_url && (
                <Link
                  href={n.action_url}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-fuchsia-300 hover:underline"
                >
                  Open Details <ExternalLink className="h-3 w-3" />
                </Link>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-arcade-border bg-arcade-surface/40 p-8 text-center text-xs text-arcade-muted">
          No notifications yet. You will receive real-time alerts here when your
          submissions pass validation, receive moderation reviews, or earn a
          Main Platform slot.
        </div>
      )}
    </section>
  );
}

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { CreatorProfileRecord, UserRecord } from "@/types/database";

export interface AuthenticatedSession {
  email: string | null;
  user: UserRecord;
  creatorProfile: CreatorProfileRecord | null;
  unreadNotifications: number;
}

export async function getCurrentSessionUser(): Promise<AuthenticatedSession | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return null;
  }

  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const [
    { data: userRecord },
    { data: creatorRecord },
    { count: unreadCount },
  ] = await Promise.all([
    supabase.from("users").select("*").eq("id", authUser.id).maybeSingle(),
    supabase
      .from("creator_profiles")
      .select("*")
      .eq("user_id", authUser.id)
      .maybeSingle(),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", authUser.id)
      .is("read_at", null),
  ]);

  if (!userRecord) {
    return null;
  }

  return {
    email: authUser.email ?? null,
    user: userRecord as UserRecord,
    creatorProfile: (creatorRecord as CreatorProfileRecord | null) ?? null,
    unreadNotifications: unreadCount ?? 0,
  };
}

export function isStaffRole(role: UserRecord["role"]): boolean {
  return role === "moderator" || role === "admin";
}

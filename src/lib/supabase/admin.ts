import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getServiceSupabaseConfig, isSupabaseAdminConfigured } from "@/lib/env";

export function createSupabaseAdminClient() {
  if (!isSupabaseAdminConfigured()) {
    return null;
  }
  const { url, serviceRoleKey } = getServiceSupabaseConfig();
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

import { z } from "zod";

const PLACEHOLDER_PATTERNS = [
  "your-project-ref.supabase.co",
  "your-supabase-anon-key",
  "your-supabase-service-role-key",
  "your-cloudflare-account-id",
  "your-r2-access-key-id",
  "your-r2-secret-access-key",
];

function isRealValue(val: string | undefined): val is string {
  if (!val || val.trim().length === 0) return false;
  return !PLACEHOLDER_PATTERNS.some((placeholder) => val.includes(placeholder));
}

const publicSupabaseSchema = z.object({
  url: z.string().url(),
  anonKey: z.string().min(20),
});

const r2ConfigSchema = z.object({
  accountId: z.string().min(8),
  accessKeyId: z.string().min(8),
  secretAccessKey: z.string().min(12),
  bucketName: z.string().min(2),
  publicBaseUrl: z.string().url().optional(),
});

export interface EnvHealthStatus {
  supabasePublicReady: boolean;
  supabaseServiceReady: boolean;
  r2Ready: boolean;
  posthogReady: boolean;
  missingVariables: string[];
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!isRealValue(url) || !isRealValue(anonKey)) return false;
  return publicSupabaseSchema.safeParse({ url, anonKey }).success;
}

export function isSupabaseAdminConfigured(): boolean {
  return (
    isSupabaseConfigured() &&
    isRealValue(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

export function isR2Configured(): boolean {
  const raw = {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucketName: process.env.R2_BUCKET_NAME,
    publicBaseUrl: isRealValue(process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL)
      ? process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL
      : undefined,
  };
  if (
    !isRealValue(raw.accountId) ||
    !isRealValue(raw.accessKeyId) ||
    !isRealValue(raw.secretAccessKey) ||
    !isRealValue(raw.bucketName)
  ) {
    return false;
  }
  return r2ConfigSchema.safeParse(raw).success;
}

export function getPublicSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!isRealValue(url) || !isRealValue(anonKey)) {
    throw new Error(
      "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured in .env.local."
    );
  }
  return publicSupabaseSchema.parse({ url, anonKey });
}

export function getServiceSupabaseConfig() {
  const pub = getPublicSupabaseConfig();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!isRealValue(serviceRoleKey)) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is missing in .env.local."
    );
  }
  return { ...pub, serviceRoleKey };
}

export function getR2Config() {
  const raw = {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucketName: process.env.R2_BUCKET_NAME,
    publicBaseUrl: isRealValue(process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL)
      ? process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL?.replace(/\/+$/, "")
      : undefined,
  };
  if (
    !isRealValue(raw.accountId) ||
    !isRealValue(raw.accessKeyId) ||
    !isRealValue(raw.secretAccessKey) ||
    !isRealValue(raw.bucketName)
  ) {
    throw new Error(
      "Cloudflare R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME) are not configured in .env.local."
    );
  }
  return r2ConfigSchema.parse(raw);
}

export function getEnvHealthStatus(): EnvHealthStatus {
  const requiredChecks: Array<[string, string | undefined]> = [
    ["NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL],
    ["NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY],
    ["SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY],
    ["R2_ACCOUNT_ID", process.env.R2_ACCOUNT_ID],
    ["R2_ACCESS_KEY_ID", process.env.R2_ACCESS_KEY_ID],
    ["R2_SECRET_ACCESS_KEY", process.env.R2_SECRET_ACCESS_KEY],
    ["R2_BUCKET_NAME", process.env.R2_BUCKET_NAME],
  ];

  const missingVariables = requiredChecks
    .filter(([, value]) => !isRealValue(value))
    .map(([name]) => name);

  return {
    supabasePublicReady: isSupabaseConfigured(),
    supabaseServiceReady: isSupabaseAdminConfigured(),
    r2Ready: isR2Configured(),
    posthogReady: isRealValue(process.env.NEXT_PUBLIC_POSTHOG_KEY),
    missingVariables,
  };
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

export const VOICE_CLIPS_BUCKET = "voice-clips";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) return adminClient;

  const rawUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!rawUrl || !serviceRoleKey) {
    throw new Error(
      "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.",
    );
  }

  let url: string;
  try {
    url = new URL(rawUrl.trim()).origin;
  } catch {
    throw new Error(`Invalid SUPABASE_URL: ${rawUrl}`);
  }

  adminClient = createClient(url, serviceRoleKey.trim(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return adminClient;
}

export function getClipPublicUrl(audioPath: string): string {
  const cleanPath = audioPath.replace(/^\/+/, "");
  const supabase = getSupabaseAdmin();
  const { data } = supabase.storage
    .from(VOICE_CLIPS_BUCKET)
    .getPublicUrl(cleanPath);
  return data.publicUrl;
}

import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";

let client: SupabaseClient | null | undefined;

/** Service-role client (server only). null when Supabase isn't configured → callers fall back. */
export function db(): SupabaseClient | null {
  if (client !== undefined) return client;
  client = env.supabaseUrl && env.supabaseServiceKey && !env.disableExternal
    ? createClient(env.supabaseUrl, env.supabaseServiceKey, { auth: { persistSession: false } })
    : null;
  return client;
}

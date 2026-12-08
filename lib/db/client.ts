import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let anon: SupabaseClient | undefined;
/** Read-only client (anon key, RLS: select only). Safe in the browser. */
export function anonDb(): SupabaseClient {
  const env = publicEnv();
  anon ??= createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
  });
  return anon;
}

let service: SupabaseClient | undefined;
/** Server-only client with the service role key (worker, API routes, scripts). */
export function serviceDb(): SupabaseClient {
  const env = serverEnv();
  service ??= createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return service;
}

/** Unwraps a Supabase response, throwing a readable error. */
export function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  if (res.data === null) throw new Error(`${what}: no data`);
  return res.data;
}

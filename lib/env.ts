import { z } from "zod";

/**
 * Environment validation. Public vars are referenced literally so Next.js can
 * inline them into client bundles; server vars must never be read in client code.
 */

const publicSchema = z.object({
  NEXT_PUBLIC_RPC_URL: z.string().url(),
  NEXT_PUBLIC_PMAMM_PROGRAM_ID: z.string().min(32),
  NEXT_PUBLIC_USDC_MINT: z.string().min(32),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const serverSchema = publicSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  RESOLVER_SECRET_KEY: z.string().startsWith("["),
  ADMIN_SECRET: z.string().min(8),
  WORKER_REGION: z.string().min(1).default("lagos-local"),
  WORKER_INTERVAL_MS: z.coerce.number().int().min(5_000).default(60_000),
  PMAMM_FAUCET_URL: z.string().url(),
  /** Required header value for POST /api/cron/tick. Optional locally; without it the route refuses every call. */
  CRON_SECRET: z.string().min(16).optional(),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function parseOrThrow<T extends z.ZodTypeAny>(schema: T, input: unknown, scope: string): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  fail(
    scope,
    result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`),
  );
}

// Literal references so Next.js inlines them into client bundles.
function rawPublic() {
  return {
    NEXT_PUBLIC_RPC_URL: process.env.NEXT_PUBLIC_RPC_URL,
    NEXT_PUBLIC_PMAMM_PROGRAM_ID: process.env.NEXT_PUBLIC_PMAMM_PROGRAM_ID,
    NEXT_PUBLIC_USDC_MINT: process.env.NEXT_PUBLIC_USDC_MINT,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

let publicCache: PublicEnv | undefined;
export function publicEnv(): PublicEnv {
  publicCache ??= parseOrThrow(publicSchema, rawPublic(), "public");
  return publicCache;
}

function fail(scope: string, lines: string[]): never {
  throw new Error(
    `[beckora] Invalid or missing ${scope} environment variables:\n${lines.join("\n")}\n` +
      `Fill them in .env.local (see .env.example).`,
  );
}

/** Validates only `keys` against `shape` (for code paths that don't need the full env). */
function pickVars(
  shape: z.ZodRawShape,
  raw: Record<string, unknown>,
  keys: string[],
  scope: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const issues: string[] = [];
  for (const k of keys) {
    const r = shape[k].safeParse(raw[k]);
    if (r.success) out[k] = r.data;
    else issues.push(`  - ${k}: ${r.error.issues[0]?.message ?? "invalid"}`);
  }
  if (issues.length) fail(scope, issues);
  return out;
}

/** Validates just the named public vars. */
export function publicVars<K extends keyof PublicEnv>(...keys: K[]): Pick<PublicEnv, K> {
  return pickVars(publicSchema.shape, rawPublic(), keys, "public") as Pick<PublicEnv, K>;
}

/** Server-only: validates just the named server vars (for scripts that run before full setup). */
export function serverVars<K extends keyof ServerEnv>(...keys: K[]): Pick<ServerEnv, K> {
  if (typeof window !== "undefined") throw new Error("serverVars() called in the browser");
  return pickVars(serverSchema.shape, process.env, keys, "server") as Pick<ServerEnv, K>;
}

let serverCache: ServerEnv | undefined;
/** Server-only. Throws in the browser so secrets can't leak through a mistaken import. */
export function serverEnv(): ServerEnv {
  if (typeof window !== "undefined") throw new Error("serverEnv() called in the browser");
  serverCache ??= parseOrThrow(serverSchema, process.env, "server");
  return serverCache;
}

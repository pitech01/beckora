/**
 * Server-only. A mutual-exclusion lock stored as one app_state row.
 * Acquire = insert the row (the primary key makes only one insert succeed).
 * Release = delete it, but only if it still carries our token.
 * A lock older than `staleMs` (its holder died) is removed by token and retried once.
 */
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

interface LockValue {
  token: string;
  at: string;
  holder: string;
}

const UNIQUE_VIOLATION = "23505";

async function tryInsert(db: SupabaseClient, key: string, value: LockValue): Promise<boolean> {
  const { error } = await db.from("app_state").insert({ key, value });
  if (!error) return true;
  if (error.code === UNIQUE_VIOLATION) return false;
  throw new Error(`acquire ${key}: ${error.message}`);
}

/** Tries to take the lock; returns its token, or null if someone else holds a fresh one. */
export async function acquireLock(db: SupabaseClient, name: string, holder: string, staleMs: number): Promise<string | null> {
  const key = `lock:${name}`;
  const value: LockValue = { token: randomUUID(), at: new Date().toISOString(), holder };
  if (await tryInsert(db, key, value)) return value.token;

  const { data, error } = await db.from("app_state").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(`read ${key}: ${error.message}`);
  const held = data?.value as LockValue | undefined;
  if (held && Date.now() - Date.parse(held.at) < staleMs) return null;

  // Stale (or vanished): delete only that exact lock, then race for it once.
  if (held) {
    const del = await db.from("app_state").delete().eq("key", key).eq("value->>token", held.token);
    if (del.error) throw new Error(`clear stale ${key}: ${del.error.message}`);
    console.warn(`[lock] cleared stale ${key} held by ${held.holder} since ${held.at}`);
  }
  return (await tryInsert(db, key, value)) ? value.token : null;
}

export async function releaseLock(db: SupabaseClient, name: string, token: string): Promise<void> {
  const { error } = await db.from("app_state").delete().eq("key", `lock:${name}`).eq("value->>token", token);
  if (error) console.error(`[lock] release lock:${name}: ${error.message}`);
}

/** Runs `fn` while holding the lock. Returns `{ acquired: false }` without running it if the lock is busy. */
export async function withLock<T>(
  db: SupabaseClient,
  name: string,
  holder: string,
  staleMs: number,
  fn: () => Promise<T>,
): Promise<{ acquired: true; value: T } | { acquired: false }> {
  const token = await acquireLock(db, name, holder, staleMs);
  if (!token) return { acquired: false };
  try {
    return { acquired: true, value: await fn() };
  } finally {
    await releaseLock(db, name, token);
  }
}

"use client";

import { useSyncExternalStore } from "react";

/** Admin secret for this browser tab only (PRD §12.6: sessionStorage). */
const KEY = "beckora:admin-secret";
const listeners = new Set<() => void>();
let inMemory: string | null = null;

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? inMemory;
  } catch {
    return inMemory;
  }
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function setAdminSecret(secret: string | null): void {
  inMemory = secret;
  try {
    if (secret) sessionStorage.setItem(KEY, secret);
    else sessionStorage.removeItem(KEY);
  } catch {
    // storage blocked: kept in memory until reload
  }
  listeners.forEach((l) => l());
}

export function useAdminSecret(): string | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Wall clock that re-renders subscribers every 15 s (render stays pure). */
const clockListeners = new Set<() => void>();
let clockNow = Date.now();
let clockTimer: ReturnType<typeof setInterval> | null = null;

function subscribeClock(onChange: () => void): () => void {
  clockListeners.add(onChange);
  if (!clockTimer) {
    const tick = () => {
      clockNow = Date.now();
      clockListeners.forEach((l) => l());
    };
    queueMicrotask(tick); // fresh value as soon as the first component mounts
    clockTimer = setInterval(tick, 15_000);
  }
  return () => {
    clockListeners.delete(onChange);
    if (clockListeners.size === 0 && clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  };
}

export function useNow(): number {
  return useSyncExternalStore(
    subscribeClock,
    () => clockNow,
    () => 0,
  );
}

export class AdminError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** POST to an admin route with the x-admin-secret header. A 401 locks the page again. */
export async function adminPost<T>(path: string, secret: string, body: unknown = {}): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-secret": secret },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (res.status === 401) {
    setAdminSecret(null);
    throw new AdminError("The admin secret was rejected. Enter it again.", 401);
  }
  if (!res.ok) throw new AdminError(data.error ?? `Request failed (HTTP ${res.status})`, res.status);
  return data;
}

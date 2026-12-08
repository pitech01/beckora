"use client";

import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type State =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "done"; computed: string; match: boolean }
  | { kind: "error"; message: string };

async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Downloads the evidence file, hashes its exact bytes in this browser and
 * compares the result with the hash written on-chain at resolution.
 */
export function VerifyHash({ evidenceUrl, expectedHash }: { evidenceUrl: string; expectedHash: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function verify() {
    if (!globalThis.crypto?.subtle) {
      setState({ kind: "error", message: "This browser can't hash here. Open the page over https or on localhost." });
      return;
    }
    setState({ kind: "checking" });
    try {
      const res = await fetch(evidenceUrl, { cache: "no-store" });
      if (!res.ok) throw new Error(`The evidence file returned HTTP ${res.status}.`);
      const computed = await sha256Hex(await res.arrayBuffer());
      setState({ kind: "done", computed, match: computed === expectedHash });
    } catch (err) {
      setState({ kind: "error", message: err instanceof Error ? err.message : "Couldn't download the evidence file." });
    }
  }

  return (
    <div className="mt-4">
      <Button type="button" variant="outline" onClick={() => void verify()} disabled={state.kind === "checking"}>
        {state.kind === "checking" ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {state.kind === "checking" ? "Hashing the evidence…" : state.kind === "done" ? "Verify again" : "Verify in your browser"}
      </Button>
      <div aria-live="polite" className="mt-3 text-sm">
        {state.kind === "done" &&
          (state.match ? (
            <p className="flex items-start gap-2 text-up">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Match. The evidence file hashes to the same value written on-chain, so it hasn&rsquo;t changed since
                resolution.
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-2 text-down">
              <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>No match. The evidence file doesn&rsquo;t hash to the on-chain value. Don&rsquo;t trust this resolution.</span>
            </p>
          ))}
        {state.kind === "done" && (
          <p className="mt-1 text-xs text-muted-foreground">
            Computed: <span className="tabular font-mono break-all">{state.computed}</span>
          </p>
        )}
        {state.kind === "error" && <p className="text-down">{state.message}</p>}
      </div>
    </div>
  );
}

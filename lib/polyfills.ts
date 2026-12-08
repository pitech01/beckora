import { Buffer } from "buffer";

// Must run before any Solana module evaluates: import this file first.
if (typeof window !== "undefined") {
  (window as unknown as { Buffer?: typeof Buffer }).Buffer ??= Buffer;
}

import { createMemoInstruction } from "@solana/spl-memo";
import { Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { getConnection } from "./connection";
import { resolverKeypair } from "./resolver";

/** Memo text written at resolution: beckora:v1:{marketPda}:{outcome}:{evidenceHash} */
export function evidenceMemo(marketPda: string, outcome: "YES" | "NO", evidenceHash: string): string {
  return `beckora:v1:${marketPda}:${outcome}:${evidenceHash}`;
}

/** Writes an SPL Memo signed by the resolver wallet. Returns the signature. */
export async function writeMemo(text: string): Promise<string> {
  const kp = resolverKeypair();
  const tx = new Transaction().add(createMemoInstruction(text, [kp.publicKey]));
  return sendAndConfirmTransaction(getConnection(), tx, [kp], { commitment: "confirmed" });
}

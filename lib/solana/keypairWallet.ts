import { Keypair, Transaction, VersionedTransaction } from "@solana/web3.js";
import type { AnchorWallet } from "./pmamm";

/** Anchor wallet backed by a local keypair: signs without popups (burner wallet, resolver). */
export function keypairWallet(kp: Keypair): AnchorWallet & { payer: Keypair } {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([kp]);
    else tx.partialSign(kp);
    return tx;
  };
  return {
    publicKey: kp.publicKey,
    payer: kp,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => sign(tx),
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => txs.map(sign),
  };
}

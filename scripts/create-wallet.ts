/** Generates the devnet resolver keypair. Prints the secret for RESOLVER_SECRET_KEY. */
import { Keypair } from "@solana/web3.js";

if (process.env.RESOLVER_SECRET_KEY?.startsWith("[")) {
  console.error(
    "RESOLVER_SECRET_KEY is already set in .env.local. Refusing to print a new one so the funded wallet isn't replaced by accident.\n" +
      "Clear the variable first if you really want a new resolver wallet.",
  );
  process.exit(1);
}

const kp = Keypair.generate();
console.log("Resolver public key:", kp.publicKey.toBase58());
console.log("\nPaste this line into .env.local (devnet only, never commit it):\n");
console.log(`RESOLVER_SECRET_KEY=${JSON.stringify(Array.from(kp.secretKey))}`);
console.log("\nThen run: npm run wallet:fund");

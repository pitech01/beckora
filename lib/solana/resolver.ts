/**
 * Server-only. The resolver wallet creates every market (on pm-AMM only the
 * market authority can resolve), so markets are never created from user wallets.
 */
import { PublicKey, Keypair } from "@solana/web3.js";
import type { PmAmmClient, Side } from "@pm-amm/sdk";
import { must, serviceDb } from "@/lib/db/client";
import type { Market, Service } from "@/lib/db/types";
import { serverVars } from "@/lib/env";
import type { OutageRule } from "@/lib/resolution/rules";
import { getConnection } from "./connection";
import { MIN_MARKET_DURATION_SECS } from "./constants";
import { keypairWallet } from "./keypairWallet";
import { readOnlyClient, signingClient } from "./pmamm";

let keypair: Keypair | undefined;
export function resolverKeypair(): Keypair {
  if (keypair) return keypair;
  const raw = JSON.parse(serverVars("RESOLVER_SECRET_KEY").RESOLVER_SECRET_KEY) as number[];
  keypair = Keypair.fromSecretKey(Uint8Array.from(raw));
  return keypair;
}

let client: PmAmmClient | undefined;
export function resolverClient(): PmAmmClient {
  client ??= signingClient(keypairWallet(resolverKeypair()), getConnection());
  return client;
}

/** Compact UTC stamp for on-chain names: 2026-12-08T00:00Z → 20261208T0000 */
function stamp(d: Date): string {
  return d.toISOString().slice(0, 16).replace(/[-:]/g, "");
}

/** On-chain market name that encodes the terms (pm-AMM limit: 1–64 bytes). */
export function onChainMarketName(slug: string, start: Date, end: Date): string {
  const name = `Beckora ${slug} down ${stamp(start)}-${stamp(end)}Z`;
  if (new TextEncoder().encode(name).length > 64) throw new Error(`Market name too long: ${name}`);
  return name;
}

export interface CreateOutageMarketInput {
  service: Service;
  question: string;
  windowStart: Date;
  windowEnd: Date;
  rule: OutageRule;
  /** YES seed probability in basis points, 100..9900. */
  seedBps: number;
  /** Initial liquidity in human mUSDC. */
  liquidityUsdc: number;
}

/** Creates the market on pm-AMM with the resolver wallet, then inserts the DB row. */
export async function createOutageMarket(input: CreateOutageMarketInput): Promise<Market> {
  const { service, windowStart, windowEnd, seedBps, liquidityUsdc } = input;
  if (seedBps < 100 || seedBps > 9900) throw new Error("Seed must be between 1% and 99%");
  if (windowEnd <= windowStart) throw new Error("Window end must be after window start");
  const durationSecs = Math.floor((windowEnd.getTime() - Date.now()) / 1000);
  if (durationSecs < MIN_MARKET_DURATION_SECS) {
    throw new Error(`Window must end at least ${MIN_MARKET_DURATION_SECS / 60} minutes from now`);
  }

  const pm = resolverClient();
  const { marketPda, signature } = await pm.send.createMarket({
    name: onChainMarketName(service.slug, windowStart, windowEnd),
    durationSecs,
    initialPriceBps: seedBps,
    depositUsdc: liquidityUsdc,
  });

  // Store the on-chain end time so DB and chain agree to the second.
  const account = await pm.fetchMarket(new PublicKey(marketPda));
  const endTs = account ? new Date(account.endTs.toNumber() * 1000) : windowEnd;

  const res = await serviceDb()
    .from("markets")
    .insert({
      market_pda: marketPda,
      service_id: service.id,
      question: input.question,
      rule: input.rule,
      window_start: windowStart.toISOString(),
      window_end: endTs.toISOString(),
      created_tx: signature,
    })
    .select()
    .single();
  return must(res, "insert market") as Market;
}

/** Resolves a market on-chain (authority-only, after endTs). Returns the signature. */
export async function resolveOnChain(marketPda: string, side: Side): Promise<string> {
  return resolverClient().send.resolveMarket(new PublicKey(marketPda), side);
}

/** True if the market account is already resolved on-chain (idempotent retries). */
export async function onChainWinner(marketPda: string): Promise<Side | null> {
  const m = await readOnlyClient().fetchMarket(new PublicKey(marketPda));
  if (!m || !m.resolved) return null;
  return m.winningSide === 1 ? "yes" : m.winningSide === 2 ? "no" : null;
}

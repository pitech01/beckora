import { describe, expect, it } from "vitest";
import { assertDevnetRpc } from "./connection";

describe("devnet-only connection guard", () => {
  it("allows devnet endpoints", () => {
    expect(() => assertDevnetRpc("https://api.devnet.solana.com")).not.toThrow();
    expect(() => assertDevnetRpc("https://devnet.helius-rpc.com/?api-key=x")).not.toThrow();
  });

  it("blocks mainnet and other endpoints", () => {
    expect(() => assertDevnetRpc("https://api.mainnet-beta.solana.com")).toThrow(/devnet-only/);
    expect(() => assertDevnetRpc("https://mainnet.helius-rpc.com/?api-key=x")).toThrow(/devnet-only/);
    expect(() => assertDevnetRpc("https://api.testnet.solana.com")).toThrow(/devnet-only/);
  });

  it("ignores 'devnet' outside the hostname", () => {
    expect(() => assertDevnetRpc("https://mainnet.helius-rpc.com/?api-key=devnet")).toThrow(/devnet-only/);
    expect(() => assertDevnetRpc("https://api.mainnet-beta.solana.com/devnet")).toThrow(/devnet-only/);
    expect(() => assertDevnetRpc("https://notdevnet.example.com")).toThrow(/devnet-only/);
  });
});

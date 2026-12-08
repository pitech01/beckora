/**
 * Server-only. The 1200x630 preview card for a market link (WhatsApp, X, Telegram):
 * the question, live YES/NO odds, the service's current status and Beckora branding.
 * Flat colours only, matching the app.
 */
import { PublicKey } from "@solana/web3.js";
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { getMarket, latestChecks } from "@/lib/db/queries";
import { formatUtc, marketPhase } from "@/lib/markets";
import { liveStatus, type LiveStatus } from "@/lib/monitoring/health";
import { readOnlyClient } from "@/lib/solana/pmamm";
import { marketState } from "@/lib/solana/quote";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "Beckora outage market: the question, live odds and the service's current status";

const C = {
  bg: "#070a12",
  panel: "#0d1220",
  line: "#1c2538",
  ink: "#e7ecf6",
  muted: "#8b94ab",
  yes: "#9b6bff",
  no: "#3cc8e8",
  up: "#34d399",
  degraded: "#f5b03a",
  down: "#f25c6e",
};

const STATUS: Record<LiveStatus, { color: string; word: string }> = {
  up: { color: C.up, word: "is up right now" },
  down: { color: C.down, word: "is failing checks right now" },
  stale: { color: C.degraded, word: "has no recent checks" },
  unknown: { color: C.muted, word: "has no checks yet" },
};

async function livePrice(pda: string | null): Promise<number | null> {
  if (!pda) return null;
  try {
    const account = await readOnlyClient().fetchMarket(new PublicKey(pda));
    return account ? marketState(account).price : null;
  } catch {
    return null; // RPC down: the card still renders, without odds
  }
}

export async function renderMarketImage(id: string): Promise<ImageResponse> {
  await connection(); // live odds and status at request time
  const market = await getMarket(id);
  if (!market) return card(<Centered text="This market doesn't exist" />);

  const phase = marketPhase(market);
  const [yes, latest] = await Promise.all([livePrice(market.market_pda), latestChecks().catch(() => [])]);
  const status = STATUS[liveStatus(latest.filter((c) => c.service_id === market.service_id))];
  const resolved = phase === "resolved_yes" || phase === "resolved_no";
  const question = market.question.length > 110 ? `${market.question.slice(0, 107)}…` : market.question;

  return card(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "56px 64px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Brand />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 20px",
            border: `2px solid ${C.line}`,
            borderRadius: 0,
            background: C.panel,
            fontSize: 24,
            color: C.ink,
          }}
        >
          <div style={{ width: 14, height: 14, borderRadius: 999, background: status.color }} />
          {`${market.service.name} ${status.word}`}
        </div>
      </div>

      <div style={{ display: "flex", marginTop: 52, fontSize: 56, lineHeight: 1.15, color: C.ink, letterSpacing: -1 }}>{question}</div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
        {resolved ? (
          <div style={{ display: "flex", fontSize: 72, color: phase === "resolved_yes" ? C.yes : C.no }}>
            {phase === "resolved_yes" ? "Resolved YES: it went down" : "Resolved NO: it stayed up"}
          </div>
        ) : yes !== null ? (
          <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", width: "100%" }}>
              <Odds label="YES, it goes down" value={yes} color={C.yes} />
              <Odds label="NO, it stays up" value={1 - yes} color={C.no} align="flex-end" />
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 20, height: 18, width: "100%" }}>
              <div style={{ display: "flex", width: `${Math.max(2, Math.min(98, yes * 100))}%`, background: C.yes, borderRadius: 0 }} />
              <div style={{ display: "flex", flexGrow: 1, background: C.no, borderRadius: 0 }} />
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 36, color: C.muted }}>Live odds on Beckora</div>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 28, fontSize: 24, color: C.muted }}>
          <div style={{ display: "flex" }}>{resolved ? `Window ended ${formatUtc(market.window_end)}` : `Closes ${formatUtc(market.window_end)}`}</div>
          <div style={{ display: "flex" }}>Settled on Solana devnet with public evidence</div>
        </div>
      </div>
    </div>,
  );
}

function card(content: React.ReactElement): ImageResponse {
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: C.bg, color: C.ink, fontFamily: "Geist" }}>{content}</div>,
    { ...OG_SIZE, headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
  );
}

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, color: C.ink }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 56,
          height: 56,
          border: `2px solid ${C.line}`,
          borderRadius: 0,
          background: C.panel,
        }}
      >
        <svg width="34" height="34" viewBox="0 0 24 24">
          <path d="M2 13h5l2-5 3 10 2-6h2" fill="none" stroke={C.up} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 12h4" fill="none" stroke={C.down} strokeWidth="2" strokeLinecap="round" strokeDasharray="1.5 2.5" />
        </svg>
      </div>
      Beckora
    </div>
  );
}

function Odds({ label, value, color, align = "flex-start" }: { label: string; value: number; color: string; align?: "flex-start" | "flex-end" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align }}>
      <div style={{ display: "flex", fontSize: 26, color: C.muted }}>{label}</div>
      <div style={{ display: "flex", fontSize: 104, lineHeight: 1, color, letterSpacing: -3 }}>{`${Math.round(value * 100)}%`}</div>
    </div>
  );
}

function Centered({ text }: { text: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", width: "100%", gap: 28 }}>
      <Brand />
      <div style={{ display: "flex", fontSize: 40, color: C.muted }}>{text}</div>
    </div>
  );
}

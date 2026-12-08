import type { OutageRule } from "@/lib/resolution/rules";

export type ServiceCategory = "cdn" | "devtools" | "hosting" | "payments" | "chain" | "ai" | "cloud" | "demo";

export interface Service {
  id: number;
  slug: string;
  name: string;
  category: ServiceCategory | null;
  probe_url: string;
  probe_method: "GET" | "POST";
  probe_body: unknown | null;
  statuspage_url: string | null;
  statuspage_component: string | null;
  is_demo: boolean;
  created_at: string;
}

export interface Check {
  id: number;
  service_id: number;
  region: string;
  ok: boolean;
  status_code: number | null;
  latency_ms: number | null;
  error: string | null;
  checked_at: string;
}

export type Impact = "none" | "minor" | "major" | "critical";

export interface Incident {
  id: string;
  service_id: number;
  name: string | null;
  impact: Impact | null;
  status: string | null;
  started_at: string | null;
  resolved_at: string | null;
  url: string | null;
  raw: unknown;
  fetched_at: string;
}

export type MarketStatus = "open" | "resolving" | "resolved_yes" | "resolved_no" | "failed";

export interface Market {
  id: string;
  market_pda: string | null;
  service_id: number;
  question: string;
  rule: OutageRule;
  window_start: string;
  window_end: string;
  status: MarketStatus;
  created_tx: string | null;
  resolved_outcome: "YES" | "NO" | null;
  evidence: unknown | null;
  evidence_hash: string | null;
  resolve_tx: string | null;
  memo_tx: string | null;
  resolve_attempts: number;
  last_error: string | null;
  resolved_at: string | null;
  created_at: string;
}

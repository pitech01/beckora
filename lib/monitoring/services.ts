import type { Service } from "@/lib/db/types";

export type ServiceSeed = Omit<Service, "id" | "created_at" | "statuspage_component"> & {
  statuspage_component?: string | null;
};

/**
 * Monitored services. Status pages verified on 2026-12-04 to serve Atlassian
 * Statuspage JSON at /api/v2/summary.json and /api/v2/incidents.json.
 * Paystack's status page is not Statuspage-compatible, so it is probes-only.
 * Added 2026-12-06: OpenAI, Atlassian (Statuspage JSON verified) and AWS (probes-only).
 * Checked and dropped: Stripe and Slack (no Statuspage-compatible JSON).
 */
export function serviceSeeds(appUrl: string): ServiceSeed[] {
  return [
    {
      slug: "cloudflare",
      name: "Cloudflare",
      category: "cdn",
      probe_url: "https://www.cloudflare.com/cdn-cgi/trace",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: "https://www.cloudflarestatus.com",
      is_demo: false,
    },
    {
      slug: "github",
      name: "GitHub",
      category: "devtools",
      probe_url: "https://api.github.com/zen",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: "https://www.githubstatus.com",
      is_demo: false,
    },
    {
      slug: "vercel",
      name: "Vercel",
      category: "hosting",
      probe_url: "https://vercel.com",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: "https://www.vercel-status.com",
      is_demo: false,
    },
    {
      slug: "discord",
      name: "Discord",
      category: "devtools",
      probe_url: "https://discord.com/api/v10/gateway",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: "https://discordstatus.com",
      is_demo: false,
    },
    {
      slug: "solana-devnet",
      name: "Solana Devnet RPC",
      category: "chain",
      probe_url: "https://api.devnet.solana.com",
      probe_method: "POST",
      probe_body: { jsonrpc: "2.0", id: 1, method: "getHealth" },
      statuspage_url: "https://status.solana.com",
      is_demo: false,
    },
    {
      slug: "paystack",
      name: "Paystack",
      category: "payments",
      probe_url: "https://api.paystack.co/",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: null,
      is_demo: false,
    },
    {
      slug: "flutterwave",
      name: "Flutterwave",
      category: "payments",
      probe_url: "https://api.flutterwave.com/",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: "https://status.flutterwave.com",
      is_demo: false,
    },
    {
      slug: "openai",
      name: "OpenAI",
      category: "ai",
      // Unauthenticated API call: 401 means the API answered (counts as up).
      probe_url: "https://api.openai.com/v1/models",
      probe_method: "GET",
      probe_body: null,
      // incident.io page serving Statuspage-compatible JSON (verified 2026-12-06).
      statuspage_url: "https://status.openai.com",
      is_demo: false,
    },
    {
      slug: "atlassian",
      name: "Atlassian",
      category: "devtools",
      // Real API endpoint that answers 401 directly (the bare host redirects to a marketing site).
      probe_url: "https://api.atlassian.com/me",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: "https://status.atlassian.com",
      is_demo: false,
    },
    {
      slug: "aws",
      name: "AWS (us-east-1)",
      category: "cloud",
      // DynamoDB's regional health endpoint answers "healthy: …" with 200. AWS has no
      // Statuspage-compatible JSON, so AWS is probes-only.
      probe_url: "https://dynamodb.us-east-1.amazonaws.com/",
      probe_method: "GET",
      probe_body: null,
      statuspage_url: null,
      is_demo: false,
    },
    {
      slug: "beckora-demo",
      name: "Beckora Demo API",
      category: "demo",
      probe_url: `${appUrl.replace(/\/$/, "")}/api/demo-service/health`,
      probe_method: "GET",
      probe_body: null,
      statuspage_url: null,
      is_demo: true,
    },
  ];
}

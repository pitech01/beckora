import { z } from "zod";

export const outageRuleSchema = z.object({
  statusPage: z.object({ minImpact: z.enum(["minor", "major", "critical"]) }).optional(),
  probes: z
    .object({
      consecutiveFailures: z.number().int().min(1).max(60),
      minRegions: z.number().int().min(1).max(10),
    })
    .optional(),
  mode: z.literal("any"), // YES if ANY condition is met inside the window
});

export type OutageRule = z.infer<typeof outageRuleSchema>;

export const DEFAULT_RULE: OutageRule = {
  statusPage: { minImpact: "major" },
  probes: { consecutiveFailures: 5, minRegions: 2 },
  mode: "any",
};

/** Demo service: probes only, so a single toggle drives the outcome. */
export const DEMO_RULE: OutageRule = {
  probes: { consecutiveFailures: 3, minRegions: 1 },
  mode: "any",
};

import { describe, expect, it } from "vitest";
import { bucketChecks, cellState, liveStatus, toCells, uptimePct } from "./health";

describe("bucketChecks", () => {
  const from = Date.parse("2026-12-04T08:00:00Z");
  const to = Date.parse("2026-12-04T08:30:00Z");
  const check = (min: number, ok: boolean, region = "lagos", latency_ms: number | null = 100) => ({
    region,
    ok,
    latency_ms,
    checked_at: new Date(from + min * 60_000).toISOString(),
  });

  it("buckets a fixed window per region and ignores checks outside it", () => {
    const rows = bucketChecks(
      [check(-1, false), check(0.5, true), check(0.9, false), check(29.9, true, "lagos", 300), check(31, false), check(5, true, "eu")],
      from,
      to,
      30,
    );
    const lagos0 = rows.find((r) => r.region === "lagos" && r.bucket === 0);
    expect(lagos0).toMatchObject({ total: 2, failed: 1, avg_latency: 100 });
    expect(rows.find((r) => r.region === "lagos" && r.bucket === 29)).toMatchObject({ total: 1, avg_latency: 300 });
    expect(rows.find((r) => r.region === "eu")?.bucket).toBe(5);
    expect(rows.reduce((s, r) => s + r.total, 0)).toBe(4);
  });

  it("puts a check exactly at the window end in the last bucket", () => {
    expect(bucketChecks([check(30, true)], from, to, 30)[0].bucket).toBe(29);
  });

  it("round-trips through toCells anchored at the window end", () => {
    const cells = toCells(bucketChecks([check(10.5, false)], from, to, 30), 30, 0.5, to);
    expect(cells[10]).toMatchObject({ state: "down", from: "2026-12-04T08:10:00.000Z" });
    expect(cells[0].from).toBe("2026-12-04T08:00:00.000Z");
  });
});

describe("cellState", () => {
  it("classifies buckets", () => {
    expect(cellState(0, 0)).toBe("empty");
    expect(cellState(10, 0)).toBe("up");
    expect(cellState(10, 1)).toBe("degraded");
    expect(cellState(10, 5)).toBe("down");
  });
});

describe("toCells", () => {
  it("fills missing buckets as empty, oldest first", () => {
    const now = Date.parse("2026-12-04T12:00:00Z");
    const cells = toCells([{ service_id: 1, region: "all", bucket: 89, total: 4, failed: 0, avg_latency: 120 }], 90, 24, now);
    expect(cells).toHaveLength(90);
    expect(cells[0].state).toBe("empty");
    expect(cells[0].from).toBe("2026-12-03T12:00:00.000Z");
    expect(cells[89]).toMatchObject({ state: "up", latency: 120 });
  });
});

describe("uptimePct", () => {
  it("returns null without data and the success share otherwise", () => {
    expect(uptimePct([])).toBeNull();
    expect(uptimePct([{ total: 3, failed: 1 }, { total: 1, failed: 0 }])).toBe(0.75);
  });
});

describe("liveStatus", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  it("is down if any fresh region failed", () => {
    expect(
      liveStatus(
        [
          { ok: true, checked_at: "2026-12-04T11:59:00Z" },
          { ok: false, checked_at: "2026-12-04T11:59:30Z" },
        ],
        300_000,
        now,
      ),
    ).toBe("down");
  });
  it("is stale when no region reported recently", () => {
    expect(liveStatus([{ ok: true, checked_at: "2026-12-04T11:00:00Z" }], 300_000, now)).toBe("stale");
    expect(liveStatus([], 300_000, now)).toBe("unknown");
  });
});

import { describe, expect, it } from "vitest";

import { fuseRrf } from "../lib/retrieval/rrf";

describe("RRF 融合", () => {
  it("两路都命中的排在只命中一路的前面", () => {
    const fused = fuseRrf(["a", "b"], ["b", "c"], {
      k: 60,
    });

    expect(fused.map((item) => item.id)).toEqual([
      "b",
      "a",
      "c",
    ]);
  });

  it("得分符合 1/(k+rank) 公式", () => {
    const fused = fuseRrf(["a"], [], { k: 60 });

    expect(fused[0]?.score).toBeCloseTo(1 / 61, 10);
    expect(fused[0]?.vectorRank).toBe(1);
    expect(fused[0]?.keywordRank).toBeNull();
  });

  it("某块在两路都是第 1 时得分是两倍", () => {
    const fused = fuseRrf(["a"], ["a"], { k: 60 });

    expect(fused[0]?.score).toBeCloseTo(2 / 61, 10);
    expect(fused[0]?.vectorRank).toBe(1);
    expect(fused[0]?.keywordRank).toBe(1);
  });

  it("limit 生效", () => {
    const fused = fuseRrf(
      ["a", "b", "c", "d"],
      [],
      { limit: 2 },
    );

    expect(fused).toHaveLength(2);
  });

  it("空输入返回空数组", () => {
    expect(fuseRrf([], [])).toEqual([]);
  });
});
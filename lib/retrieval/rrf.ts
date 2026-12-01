/**
 * Reciprocal Rank Fusion
 *
 * score = Σ 1/(k + rank)
 *
 * 只用排名，不用分数，所以两路量纲不同也能融合。
 * k 越大，排名差异被压得越平（默认 60，来自原论文）。
 */

export interface FusedRank {
  id: string;
  score: number;
  vectorRank: number | null;
  keywordRank: number | null;
}

export interface RrfOptions {
  k?: number;
  limit?: number;
}

export function fuseRrf(
  vectorIds: string[],
  keywordIds: string[],
  options: RrfOptions = {},
): FusedRank[] {
  const k = options.k ?? 60;
  const limit = options.limit ?? 10;

  if (!Number.isFinite(k) || k <= 0) {
    throw new Error("k 必须是正数");
  }

  const fused = new Map<string, FusedRank>();

  const add = (
    id: string,
    rank: number,
    channel: "vector" | "keyword",
  ) => {
    const existing = fused.get(id);

    if (existing) {
      existing.score += 1 / (k + rank);

      if (channel === "vector") {
        existing.vectorRank = rank;
      } else {
        existing.keywordRank = rank;
      }

      return;
    }

    fused.set(id, {
      id,
      score: 1 / (k + rank),
      vectorRank: channel === "vector" ? rank : null,
      keywordRank: channel === "keyword" ? rank : null,
    });
  };

  vectorIds.forEach((id, index) => add(id, index + 1, "vector"));
  keywordIds.forEach((id, index) => add(id, index + 1, "keyword"));

  return [...fused.values()]
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}
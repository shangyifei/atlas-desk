export interface QuotaStatus {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
  usedPercent: number;
}

/**
 * 判断本月用量是否超出配额。
 *
 * 「先检查后使用」存在最后一笔超额的窗口：
 * 已用 99,000 / 100,000 时，一个 5,000 token 的请求仍会放行。
 * 这是有意的取舍——不能因为配额中断正在回答的问题。
 */
export function evaluateQuota(
  used: number,
  limit: number,
): QuotaStatus {
  return {
    allowed: used < limit,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    usedPercent:
      limit > 0 ? Math.min(100, (used / limit) * 100) : 0,
  };
}
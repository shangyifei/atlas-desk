# Atlas Desk 学习地图

> 项目从 M0 到 M6 需要的全部知识点，按层组织。
> 每条都有「项目位置」和「自测问题」——**答不出自测问题，就是没掌握**。
>
> 用法：把 `[ ]` 改成 `[x]` 表示已掌握。定期回看，统计 ✅ 的比例。

## 图例

| 标记 | 含义 |
| --- | --- |
| ✅ | 已掌握：能讲清楚 + 踩过坑 |
| 🟡 | 半懂：知道是什么，没深入 |
| ⬜ | 未学：还没碰 |

## 当前进度

```text
已掌握  ✅  39 项  （58%）
半懂    🟡  19 项
未学    ⬜   9 项
总计         67 项
```

**最短的三块板：评估（R9/R10）、CI/CD（O3）、部署（O4）。**

---

# 一、数据库层（14）

## [x] D1 关系模型基础 ✅

```text
表 / 列 / 类型 / 主键 / 外键 / NOT NULL / UNIQUE / CHECK / 默认值
```

- **位置**：`db/schema.ts`
- **自测**：`ON DELETE CASCADE` / `SET NULL` / `RESTRICT` 各用于什么场景？

## [x] D2 索引体系 ✅

```text
B-tree / 唯一索引 / 复合索引 / 最左前缀 / 部分索引 / 表达式索引
```

- **位置**：`organizations_slug_unique`、迁移 0012
- **自测**：为什么复合外键要求父表先有对应的复合唯一索引？

## [x] D3 事务 ✅

```text
ACID / 隔离级别 / 事务边界 / 隐式提交 / savepoint
```

- **位置**：`db/tenant.ts` 的 `withTenantTransaction`
- **自测**：为什么调 LLM 不能放在事务里？

## [ ] D4 连接池 🟡

```text
最大连接数 / 池化模式：session / transaction / statement
PgBouncer 三种模式 / prepared statement 的限制
```

- **位置**：`db/client.ts`
- **自测**：为什么云数据库把连接数限制在几十？

## [x] D5 迁移 ✅

```text
版本化 / 顺序依赖 / 幂等 / 回滚 / DDL vs DML 迁移
journal / snapshot / __drizzle_migrations 表
```

- **位置**：`db/migrations/` 14 个文件
- **自测**：空库上跑 migrate 是初始化还是升级？`schema.ts` 为什么描述不了 RLS？

## [x] D6 行级安全（RLS）✅

```text
ENABLE / FORCE ROW LEVEL SECURITY
USING（读旧行）vs WITH CHECK（写新行）
默认拒绝 / 超级用户与 BYPASSRLS 绕过
set_config(..., true) 的事务级作用域
```

- **位置**：迁移 0002/0004/0006/0011
- **自测**：`FORCE` 挡得住超级用户吗？为什么测试必须用 `atlas_app` 角色？

## [x] D7 多租户模型 ✅

```text
共享库+租户列 / 独立库 / 独立 schema
冗余 org_id 的收益与代价 / 复合外键防跨对象错配
```

- **位置**：10 张表全部冗余 `org_id`
- **自测**：冗余 `org_id` 的代价是什么？复合外键多防了什么？

## [ ] D8 pgvector 🟡

```text
vector(n) / halfvec(n) / 维度限制
距离函数 <=> <-> <#>
HNSW（m / ef_construction / ef_search）/ IVFFlat（lists / probes）
ANN 近似 / 后过滤陷阱
```

- **位置**：`chunks.embedding halfvec(2048)`、迁移 0007/0008
- **自测**：vector 能到 16000 维，为什么 HNSW 只能 2000？`ef_search` 调大意味着什么？

## [x] D9 全文检索 ✅

```text
tsvector / tsquery / 分词器 / GIN / ts_rank
中文默认分词问题 / bigram 方案 / 生成列
```

- **位置**：迁移 0009（`atlas_bigrams` / `atlas_tsquery` / `content_tsv`）
- **自测**：为什么中文必须自己切？bigram 把 `10,000` 切成什么？

## [ ] D10 BM25 vs ts_rank 🟡

```text
TF-IDF 的缺陷 / BM25 的 k1 与 b / 词频饱和 / 长度归一化 / IDF
Postgres ts_rank 缺什么 / 真 BM25 需要扩展
```

- **位置**：`searchChunksByKeyword` 用 `ts_rank`
- **自测**：你用的是 BM25 吗？（陷阱题，答案是「不是」）

## [x] D11 聚合与窗口函数 ✅

```text
GROUP BY / HAVING / FILTER (WHERE ...) / count(*) filter
percentile_cont / percentile_disc / row_number
LEFT JOIN + COUNT 保留空值
```

- **位置**：`lib/usage.ts`、dashboard
- **自测**：`count(*) filter (where ...)` 和 `sum(case when ...)` 的区别？

## [ ] D12 JSONB 🟡

```text
jsonb vs json / -> / ->> / @> / GIN（jsonb_path_ops）
```

- **位置**：`messages.citations`、`chunks.metadata`
- **自测**：为什么引用快照要存 `content`？

## [x] D13 数据建模细节 ✅

```text
软删除与所有读路径 / 状态机 / 幂等键
timestamptz vs timestamp / UTC vs 本地
```

- **位置**：`documents.deleted_at`、`status`、`idempotency_key`
- **自测**：软删除漏读一个路径会怎样？

## [ ] D14 数据库性能 🟡

```text
EXPLAIN / EXPLAIN ANALYZE / 索引命中 / 全表扫描
N+1 查询 / 连接数打满
```

- **位置**：迁移 0012 为聚合查询补索引
- **自测**：怎么判断一个查询走没走索引？

---

# 二、后端架构（11）

## [x] B1 Next.js App Router ✅

```text
Server Component vs Client Component
page / layout / loading / error / not-found / route
路由组 (group) / 动态段 [slug] / 并行路由 @modal
Suspense 流式渲染 / cacheComponents
```

- **位置**：`app/` 全部
- **自测**：路由组为什么不影响 URL？`Suspense` 和 `connection()` 的区别？

## [x] B2 Route Handler ✅

```text
GET/POST 导出 / NextRequest / ResponseInit
流式响应（ReadableStream / toTextStreamResponse）
自定义响应头 / 状态码语义
runtime 段配置的限制
```

- **位置**：`app/api/chat/route.ts`
- **自测**：401 / 402 / 403 / 429 各什么时候用？为什么引用不放响应体？

## [x] B3 Server Action ✅

```text
"use server" / FormData / revalidatePath / redirect
throw vs return 的取舍
```

- **位置**：`lib/actions/documents.ts`
- **自测**：Server Action 和 Route Handler 各自适合什么？

## [x] B4 认证 ✅

```text
Auth.js v5 / Credentials Provider / authorize
JWT Session vs 数据库 Session / token.sub
session callback / 模块类型扩展
bcrypt cost
```

- **位置**：`auth.ts`、`types/next-auth.d.ts`
- **自测**：JWT 为什么不带角色？类型扩展文件为什么必须含 `import` 或 `export {}`？

## [x] B5 授权 ✅

```text
RBAC / ACL / ABAC
三层防护：UI 隐藏 / 服务端检查 / 数据库兜底
权限用「资源:动作」表达
```

- **位置**：`lib/auth/rbac.ts`
- **自测**：为什么 UI 隐藏不构成安全？

## [x] B6 输入校验 ✅

```text
zod / safeParse / 结构化错误
UUID 校验 / 文件大小与 MIME 校验
外部输入一律不可信
```

- **位置**：`chatRequestSchema`、`UUID_PATTERN`
- **自测**：为什么用 `safeParse` 而不是 `parse`？

## [ ] B7 错误处理 🟡

```text
error.tsx / not-found.tsx / 统一错误结构
fail-open vs fail-closed
用户可见错误 vs 内部错误
```

- **自测**：哪种错误该重试、哪种必须立刻报错？

## [x] B8 限流 ✅

```text
固定窗口 / 滑动窗口 / 令牌桶
INCR + EXPIRE / 原子性 / 边界双倍问题
fail-open / Retry-After / 按 userId 还是 IP
```

- **位置**：`lib/rate-limit.ts`
- **自测**：固定窗口的边界缺陷怎么描述？怎么改进？

## [x] B9 队列 ✅

```text
生产者-消费者 / 任务状态机 / 重试与指数退避
并发控制 / 幂等 / stalled 检测
BullMQ 用 Redis 的哪些数据结构
```

- **位置**：`lib/queue/`、`scripts/worker.ts`、`lib/ingestion/pipeline.ts`
- **自测**：为什么队列只传 ID？为什么 `maxRetriesPerRequest: null`？

## [ ] B10 缓存 ⬜

```text
缓存键设计 / TTL / 穿透 / 雪崩 / 一致性
prompt caching（前缀缓存）
```

- **自测**：什么数据能进 Redis？（丢了可重建的）

## [ ] B11 可观测性 🟡

```text
结构化日志 / 日志级别 / 分段计时 / TTFT
指标：QPS / 延迟分位 / 错误率 / token
trace（Langfuse / OpenTelemetry）
```

- **位置**：`route.ts` 的 timing、`lib/usage.ts`
- **自测**：为什么「首字延迟」比「总耗时」更重要？

---

# 三、RAG 检索（10）

## [x] R1 切块 ✅

```text
固定长度 / 段落优先 / 标题感知 / 表格与代码块保护
重叠的收益与代价 / 确定性
token 估算 vs 字符数
```

- **位置**：`lib/ingestion/markdown.ts`
- **自测**：为什么需要重叠？表格被切断会怎样？

## [x] R2 Embedding ✅

```text
模型选择 / 维度 / 批量 / 重试与退避
归一化 / 多语言差异
```

- **位置**：`lib/ai/embedding.ts`
- **自测**：为什么维度不能随便改？

## [ ] R3 向量检索 🟡

```text
余弦 vs 距离 / Top-K / 相似度阈值
ANN 近似 / 后过滤陷阱
```

- **位置**：`searchChunksByVector`
- **自测**：**你现在没有阈值，「无资料」分支是死代码**。阈值该加在哪一层？

## [x] R4 关键词检索 ✅

```text
分词 / 倒排索引 / 词频 / IDF
tsvector / tsquery / GIN / ts_rank
中文分词的特殊处理
```

- **位置**：`searchChunksByKeyword`
- **自测**：ts_rank 缺了 BM25 的哪两个东西？

## [x] R5 混合检索与 RRF ✅

```text
RRF: score = Σ 1/(k + rank)
为什么只用排名 / k=60 的来历
candidateLimit 与 limit / 领域权重
```

- **位置**：`lib/retrieval/rrf.ts`
- **自测**：RRF 和加权求和的区别，为什么前者更鲁棒？

## [ ] R6 Rerank ⬜

```text
cross-encoder vs bi-encoder
为什么能提升精确率 / 代价
什么时候值得做
```

- **位置**：未实现（TD-006 供应商不支持）
- **自测**：rerank 和向量检索的本质区别？

## [x] R7 查询改写 ✅

```text
指代消解 / HyDE / 多查询扩展
什么时候值得 / 代价
```

- **位置**：`lib/chat/rewrite.ts`
- **自测**：改写结果用在哪几路？存库用哪个？

## [ ] R8 MMR 与去重 ⬜

```text
MMR（相关性 + 多样性）/ 相邻块去重 / 同文档多块限制
```

- **自测**：什么时候该限制「同一文档只取 2 块」？

## [ ] R9 评估指标 ⬜ ← 最大缺口

```text
Recall@K / Precision@K / MRR / NDCG
Context Recall / Context Precision
Faithfulness / Answer Relevancy
拒答准确率 / RAGAS 原理
```

- **位置**：未实现（M4）
- **自测**：每个指标衡量的是「检索」还是「生成」？

## [ ] R10 评估工程 ⬜

```text
金标准集构造 / 单变量对照实验
指标对比 / 评估报告结构
```

- **自测**：怎么构造一条「好的」金标准问答对？

---

# 四、生成层（9）

## [x] G1 LLM API 基础 ✅

```text
chat/completions / messages 结构 / system+user+assistant
temperature / top_p / max_tokens / stop
上下文窗口 / 输入输出分别计价
```

- **位置**：`resolveChatModel()`
- **自测**：temperature 为什么设 0.2 而不是 0？

## [ ] G2 流式协议 🟡

```text
SSE / chunk 类型（start / text-delta / reasoning-delta / finish）
TTFT / 背压 / TextDecoder(stream: true)
```

- **位置**：`route.ts` 的 `onChunk`、`chat-panel` 的 reader
- **自测**：`textStream` 和 `fullStream` 的区别？为什么 `start` 不能算 TTFT？

## [x] G3 Prompt 工程 ✅

```text
结构化（标签分隔）/ 约束（必须/只/不得）
格式约定 / few-shot / 近因偏好
```

- **位置**：`lib/chat/prompt.ts`
- **自测**：六条规则各修了什么问题？

## [ ] G4 上下文管理 🟡

```text
预算分配 / 滑动窗口 / 摘要压缩
lost in the middle / 按条数 vs 按 token 截断
```

- **位置**：`loadHistory(limit: 12)`、`maxCharsPerSource`
- **自测**：800 vs 1200 那个截断 bug 的根因？

## [x] G5 引用机制 ✅

```text
结构化引用 [n] / 引用快照 / 引用校验
引用编号与检索排名的关系
```

- **位置**：`chat-message.tsx`、`citation-panel.tsx`
- **自测**：为什么引用要存 content 快照？

## [x] G6 拒答与幻觉 ✅

```text
固定拒答句式（可统计）/ 阈值与拒答的关系
边界条件识别 / 忠实度
```

- **位置**：`REFUSAL_MARKER`、`isRefusal`
- **自测**：为什么拒答要用固定句式？

## [ ] G7 推理模型 🟡

```text
reasoning tokens / reasoning-delta / 关闭思考
思考对质量的影响
```

- **位置**：`onChunk` 的 reasoning 计时
- **自测**：你实测思考占多少？是瓶颈吗？

## [x] G8 成本控制 ✅

```text
token 计费 / 输入 vs 输出单价
prompt caching / 配额 / 限流
```

- **位置**：`lib/quota.ts`、`lib/usage.ts`
- **自测**：为什么「减少输出」不如「减少输入」省得多？

## [x] G9 提示词注入 ✅

```text
攻击面（用户输入 / 文档内容 / 改写器）
结构注入 vs 语义注入
转义标签 / 固定话术 / 输出长度限制
```

- **位置**：`neutralize()`、`maxOutputTokens`、规则第 4 条
- **自测**：你实测两类注入的结果？为什么仍然要做防护？

---

# 五、前端（9）

## [x] F1 React 基础 ✅

```text
useState / useEffect / useRef / useMemo
状态提升 / 受控组件 / key 重置状态
重渲染触发条件
```

- **位置**：`chat-panel.tsx`
- **自测**：切换会话为什么要加 key？

## [x] F2 Next.js 客户端 API ✅

```text
useRouter / usePathname / useSearchParams
router.refresh / router.replace / history.replaceState
```

- **位置**：`app-sidebar.tsx`、`chat-panel.tsx`
- **自测**：`refresh()` 为什么不是局部刷新？

## [x] F3 流式渲染 ✅

```text
fetch + getReader / TextDecoder(stream: true)
增量 setState / AbortController
```

- **位置**：`chat-panel.tsx` 的 `send()`
- **自测**：`atob` 为什么会出 Latin-1 乱码？

## [x] F4 乐观更新 ✅

```text
先更新 UI 再发请求 / 失败回滚 / 幽灵状态
```

- **位置**：`send()` 的占位气泡
- **自测**：请求失败时该怎么处理占位气泡？

## [x] F5 URL 作为状态 ✅

```text
?c=<id> / 刷新恢复 / 可分享
URL 参数不可信
```

- **位置**：`chat/page.tsx` 的 `searchParams.c`
- **自测**：为什么服务端要校验 `?c=` 的归属？

## [ ] F6 UI 组件库 🟡

```text
shadcn/ui / Radix 原语 / Tailwind 4 / cva 变体
响应式断点
```

- **位置**：`components/ui/`
- **自测**：`size="sm"` 这类变体是怎么定义的？

## [ ] F7 移动端适配 🟡

```text
svh / dvh / lvh / visualViewport
safe-area-inset / Sheet vs Dialog / 16px 防缩放
```

- **位置**：引用面板 Sheet、`h-[calc(100svh-3.5rem)]`
- **自测**：`svh` 解决什么、不解决什么？（TD-003）

## [x] F8 数据展示 ✅

```text
toLocaleString / Intl.DateTimeFormat（服务端做）
空状态 / 加载态 / 错误态
```

- **位置**：`dashboard/page.tsx`
- **自测**：为什么时间格式化要放服务端？

## [ ] F9 可访问性基础 🟡

```text
aria-label / sr-only / 键盘导航 / 语义化标签
```

- **位置**：Sheet 的 `sr-only` 标题
- **自测**：Dialog 为什么必须有标题？

---

# 六、工程实践（8）

## [x] E1 TypeScript ✅

```text
strict / 联合类型 / 字面量类型 / 类型收窄
泛型 / 类型守卫 / 模块扩展
```

- **位置**：全项目（**0 个 any**）
- **自测**：对象字面量为什么不能自引用？收窄为什么跨不了函数边界？

## [ ] E2 测试 🟡

```text
单元 / 集成 / E2E / 测试金字塔
假绿 / 脆弱测试 / fixture / 隔离
```

- **位置**：`tests/`（9 文件 48 用例）
- **自测**：权限测试为什么不能 mock 数据库？为什么不该断言「数量」？

## [x] E3 Git ✅

```text
提交粒度 / Conventional Commits / 分支
rebase / revert / .gitignore 与密钥
```

- **位置**：17 个提交
- **自测**：一次提交应该包含多少改动？

## [ ] E4 代码质量工具 🟡

```text
ESLint / Prettier / tsconfig 严格项
lint-staged / husky
```

- **自测**：`noUncheckedIndexedAccess` 打开后会多出什么错误？

## [x] E5 文档 ✅

```text
README / ADR / 技术债清单 / 架构图 / API 文档
```

- **位置**：`docs/adr/`（4 份）、`docs/tech-debt.md`（19 条）
- **自测**：ADR 的六段结构？

## [ ] E6 安全基础 🟡

```text
OWASP Top 10 / 密钥管理 / 最小权限
CORS / CSRF / XSS
```

- **位置**：`.env` 忽略、RLS、RBAC、注入防护
- **自测**：CSRF 在 JWT + 自定义 header 的场景下还存在吗？

## [x] E7 性能思维 ✅

```text
N+1 / 索引 / 缓存 / 分页
测量优先，未测量不优化
```

- **位置**：分段计时、TTFT 实验
- **自测**：你的四次「假设 → 测量 → 修正」分别推翻了什么？

## [ ] E8 依赖管理 🟡

```text
锁文件 / 语义化版本 / peer dependency
原生模块与构建脚本
```

- **位置**：`pnpm-workspace.yaml` 的 allowBuilds
- **自测**：为什么 `msgpackr-extract` 要设成 false？

---

# 七、运维与部署（6）

## [ ] O1 Docker 🟡

```text
镜像 / 容器 / 层缓存 / 多阶段构建
volume / network / 端口映射 / healthcheck
```

- **位置**：`docker-compose.yaml`
- **自测**：多阶段构建为什么要「先拷 package.json 再 install」？

## [x] O2 环境配置 ✅

```text
.env / 环境变量优先级 / 构建时注入 vs 运行时读取
密钥不进镜像
```

- **自测**：改 `.env` 为什么要重启 dev server？

## [ ] O3 CI/CD ⬜

```text
GitHub Actions：workflow / job / step / service container
缓存依赖 / 并行 job
构建 + 类型检查 + 测试 + 部署
```

- **自测**：怎么在 CI 里起一个带 pgvector 的 Postgres？

## [ ] O4 部署形态 ⬜

```text
VPS + Docker Compose + Caddy/Nginx
vs Vercel（长连接、后台任务的限制）
长任务必须独立部署
```

- **自测**：为什么队列 worker 不能部署在 Vercel？

## [ ] O5 监控与告警 ⬜

```text
日志聚合 / 指标上报 / 错误追踪（Sentry）/ 健康检查
```

- **自测**：线上出问题时，你第一个看哪里？

## [ ] O6 数据备份 ⬜

```text
pg_dump / 定时备份 / 恢复演练
```

- **自测**：备份没做过恢复演练，算不算有备份？

---

# 八、三条学习路线

## 路线 A：补最大缺口（M4，1–2 周）

```text
① R9  评估指标        ← 最高优先
② R10 评估工程
③ R3  相似度阈值
④ G4  上下文预算
```

**目标：能回答「你的系统效果如何」。**

## 路线 B：能交付（M5，约 1 周）

```text
① O1 Docker 多阶段构建
② O3 CI/CD
③ O4 部署
④ O5 基础监控
⑤ E2 测试补关键路径
```

**目标：别人能打开链接试。**

## 路线 C：深水区（M6 之后）

```text
① R6 Rerank
② R8 MMR
③ D8 HNSW 参数调优
④ O6 备份恢复
⑤ D4 连接池与 PgBouncer
```

---

# 九、面试高频 20 题

```text
[  ] 1.  为什么用 RLS 而不是独立库？
[  ] 2.  RLS 的 FORCE 挡得住超级用户吗？
[  ] 3.  为什么测试必须用普通角色？
[  ] 4.  复合外键比单列外键多防了什么？
[  ] 5.  为什么冗余 org_id？代价是什么？
[  ] 6.  vector 能到 16000 维，为什么 HNSW 只能 2000？
[  ] 7.  halfvec 相比 vector 的取舍？
[  ] 8.  中文为什么必须自己切词？
[  ] 9.  bigram 方案的缺陷？
[  ] 10. RRF 为什么只用排名不用分数？
[  ] 11. 你用的是 BM25 吗？（陷阱题）
[  ] 12. 相似度阈值该怎么定？
[  ] 13. 混合检索两路结果怎么融合？
[  ] 14. 查询改写解决什么问题？代价？
[  ] 15. 「首字延迟」和「总耗时」的区别？
[  ] 16. 上下文超了怎么办？
[  ] 17. 怎么防提示词注入？
[  ] 18. 为什么关键约束要在 prompt 末尾重复？
[  ] 19. 异步队列怎么保证不重复处理？
[  ] 20. 你怎么知道你的系统效果好？（最狠的一题）
```

**第 11 题和第 20 题最容易翻车。**

---

# 十、怎么用这份清单

```text
每周一次：
  ① 挑一个 🟡 的条目，做一次实践，改成 ✅
  ② 挑一个 ⬜ 的条目，读文档 + 写最小 demo
  ③ 从「面试 20 题」里随机抽 3 题，闭卷口述

每月一次：
  ④ 统计 ✅ 比例
  ⑤ 更新「当前进度」
```

**判断「掌握」的标准：能闭卷讲 3 分钟，且能说出自己踩过的坑。**

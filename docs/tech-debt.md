# 技术债清单

记录「已知但暂不处理」的问题。每条包含：现象、影响、触发条件、计划处理阶段。

---

## TD-001 引用通过响应头传输（应改为 NDJSON）

**现状**
引用数据 base64 后放在 `X-Atlas-Citations` 响应头里。

**影响**
HTTP 头有大小上限（常见 8KB，Node 默认 16KB）。
5 条引用 × 1200 字符中文 ≈ 18KB UTF-8 → base64 后 ≈ 24KB，
文档变长后会返回 `431 Request Header Fields Too Large` 或连接重置。

**触发条件**
单条 chunk 超过约 400 字符，或引用条数 > 5。

**计划**
M3（生产化）阶段改为 NDJSON 流：第一行发 `{type:"citations"}`，
后续发 `{type:"delta", text}`，服务端 `ReadableStream` + 客户端按行解析。

**备注**
客户端的 Latin-1 乱码问题已用 `TextDecoder` 修复（2026-12-01）。

---

## TD-002 引用面板的「相关度」显示会误导

**现状**
显示「相关度 0.033」。

**影响**
这个值是 RRF 分数（`1/(k+rank)` 之和），绝对值没有意义。
用户会误读成「3% 相关」，反而更困惑。

**计划**
三选一：
1. 改为展示向量余弦相似度（更直观，0–1）
2. 改为定性标签（高 / 中 / 低，按排名分档）
3. 直接隐藏分数，只保留文档名和章节

---

## TD-003 移动端键盘弹出会遮挡输入框

**现状**
聊天页容器用 `h-[calc(100svh-3.5rem)]`。

**影响**
`svh` 只解决「浏览器地址栏收起/展开」导致的视口变化，
不解决「软键盘弹出」。iOS 上键盘约占屏幕一半，
输入框可能被完全遮挡，用户看不见自己在打什么。

**触发条件**
iPhone Safari / 微信内置浏览器，点击输入框弹出键盘。

**计划**
用 `visualViewport` API 监听视口高度变化，动态收缩容器：

    const vv = window.visualViewport;
    vv?.addEventListener("resize", () => {
      document.documentElement.style.setProperty(
        "--app-height", `${vv.height}px`,
      );
    });

容器改用 `h-[var(--app-height)]`。
优先级中，M5 做移动端演示前必须解决。

---

## TD-004 点击「停止生成」时回答不入库

**现状**
只在 `streamText` 的 `onEnd` 回调里保存 assistant 消息。

**影响**
用户主动中断时触发的是 `onAbort`，事件里只有已完成的 `steps`，
拿不到部分文本。结果：用户看到了一半回答，刷新后消失。

**触发条件**
生成过程中点击「停止」。

**计划**
两种方案：
1. 服务端用 `onChunk` 累积文本，`onAbort` 时保存累积结果
2. 客户端把已渲染的文本回传给一个 `/api/chat/abort` 接口保存

方案 1 更干净。M3 处理。

---

## TD-005 查询改写缺少效果验证

**现状**
已实现，`ENABLE_QUERY_REWRITE` 开关控制，默认 `true`。

**影响**
当前知识库只有 3 份文档、每份 1–2 个 chunk，
指代场景下「历史消息」已经能兜住答案，看不出改写与不改写的差异。
每轮多一次 LLM 调用，+300~800ms、+50~200 tokens，
无法确认这笔成本是否值得。

**触发条件**
知识库文档数量增加、单文档 chunk 数增加后才会显现。

**计划**
M4 建评估集后跑两组对比（开关 on / off），
看拒答率、Context Recall、平均延迟三项指标。

---

## TD-006 rerank 不可用（供应商限制）

**现状**
智谱 OpenAI 兼容端点无 `/rerank`，请求返回 `404 page not found`。
当前检索只做「向量 + 关键词 + RRF 融合」，没有重排步骤。

**影响**
Top-5 里仍可能混入弱相关内容；
无法通过 cross-encoder 提升精确率。

**触发条件**
用户问题较模糊、召回结果主题混杂时。

**计划**
1. 换硅基流动（`BAAI/bge-reranker-v2-m3`），需新增 `RERANK_API_KEY`
2. 自建 rerank 服务（cross-encoder），私有部署可行但重
3. 继续依赖 RRF（当前选择）

M4 用评估集判断 rerank 能否带来 Recall 提升，再决定是否引入第二供应商。

---

## TD-007 聊天页布局与工作区布局强耦合

**现状**
`app/w/[orgSlug]/layout.tsx` 给内容包了 `p-4 md:p-6`；
`components/chat/chat-panel.tsx` 用 `-m-4 md:-m-6` 抵消它，
并用 `h-[calc(100svh-3.5rem)]` 硬编码了 header 的 `h-14`。

**影响**
改布局的 padding 或 header 高度，聊天页会错位；
两处必须同步修改，且没有任何机制保证一致。

**触发条件**
调整工作区布局、加二级导航、改 header 高度。

**计划**
布局层去掉 padding，各页面自己加；
header 高度改用 CSS 变量 `--workspace-header-height`，
聊天页用 `h-[calc(100svh-var(--workspace-header-height))]`。

---

## TD-008 测试库与开发库未分离

**现状**
`pnpm test:db` 直接跑在开发库（`atlas`）上，测试依赖 `pnpm db:seed` 的固定数据。

**影响**
1. 手工操作会污染测试：曾因软删除拾果文档导致 `document-rls` 测试从 8 变 10
2. 会出现「假绿」：数据被删后，隔离测试虽然通过但什么都没验证
3. 无法在 CI 里复现，也无法并行运行

**触发条件**
任何手工改数据（删文档、改角色、加测试数据）。

**计划**
M3 做 CI 时：
1. 单独的测试数据库（`atlas_test`）
2. 测试前 `migrate + seed`
3. 每个测试自建 fixture，测完清理
4. GitHub Actions 里用 service container 起 Postgres + pgvector
# ADR-001：共享数据库 + `org_id` + Postgres RLS

- 状态：已接受
- 日期：2026-11-25
- 关联实现：`db/schema.ts`、`db/tenant.ts`、`db/migrations/0002_enable_rls.sql`

## 背景

Atlas Desk 面向 B2B SaaS 客服团队。一个应用实例需要服务多个组织，并且同一个用户可能同时属于多个组织。文档、知识空间、会话和后续的向量数据都不能跨组织泄露。

只在应用代码中写 `WHERE org_id = ?` 不够可靠：一次遗漏、原生 SQL 或错误参数都可能造成跨租户读取。

## 候选方案

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| 每租户独立数据库 | 隔离和备份边界最清晰 | 成本、迁移与运维复杂度高 |
| 每租户独立 schema | 隔离较强 | schema 数量多，迁移和连接管理复杂 |
| 共享表，仅应用层过滤 | 实现简单 | 任意查询遗漏条件都可能泄露数据 |
| 共享表 + `org_id` + RLS | 成本可控，数据库提供兜底 | 需要正确管理数据库角色和事务上下文 |

## 决策

采用**共享数据库、共享表、`org_id` 和 PostgreSQL Row Level Security**。

关键设计：

- `organizations`、`memberships`、`knowledge_spaces` 等租户数据都包含组织边界。
- 业务请求使用普通角色 `atlas_app`；迁移和 seed 使用管理角色 `atlas`。
- 租户表启用 `ENABLE ROW LEVEL SECURITY` 和 `FORCE ROW LEVEL SECURITY`。
- 每个业务事务通过 `set_config(..., true)` 设置事务级 `app.current_org_id` 和 `app.current_user_id`。
- `withTenantTransaction` 在执行业务查询前验证用户与组织之间的 `memberships` 关系。
- 认证查询通过受限的 `app.current_auth_email` 读取匹配邮箱的用户，而不是开放整张 `users` 表。

## 理由

1. 对当前阶段的个人项目和小型 SaaS，共享数据库的运维成本最低。
2. 业务数据与 pgvector 可以留在同一个 PostgreSQL 中，减少基础设施数量。
3. RLS 为应用层权限检查增加数据库级防线。
4. 事务级上下文适合连接池，避免请求之间串租户。
5. 组织、成员关系和知识空间形成可验证的权限链，后续文档和向量切块可以继续沿用。

## 后果

正面影响：

- 新业务表必须显式设计租户字段和 RLS 策略。
- 跨组织隔离可以通过数据库测试证明。
- 应用角色无法因为一条遗漏条件的查询读取其他组织的数据。

代价与风险：

- RLS 策略、角色权限和连接池上下文都需要持续维护。
- 超级用户或 `BYPASSRLS` 角色会绕过策略，不能用于普通业务请求。
- 后台任务没有用户 Session 时，仍需显式设置租户上下文。
- 用户表没有单一 `org_id`，需要单独的本人、同组织成员和认证邮箱策略。

## 验证

当前自动化测试覆盖：

- Acme 用户只能看到 Acme 的两个知识空间。
- Beta 用户只能看到 Beta 的企业版 FAQ。
- 未设置组织上下文时返回空结果。
- 跨组织写入被 RLS 拒绝。
- 同一用户在不同组织获得不同角色。
- 非成员尝试进入其他组织时抛出 `TenantAccessError`。

相关测试：`tests/rls.test.ts`、`tests/tenant.test.ts`。

## 重新评估条件

出现以下情况时重新考虑租户模型：

- 客户要求每租户独立备份、恢复或加密密钥。
- 合规要求物理或数据库级隔离。
- 单租户数据量或负载导致明显的 noisy-neighbor 问题。
- 租户数量和数据规模使共享表迁移与索引维护成本不可接受。


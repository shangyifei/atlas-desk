# ADR-002：Auth.js Credentials + JWT Session

- 状态：已接受
- 日期：2026-11-25
- 关联实现：`auth.ts`、`app/login/page.tsx`、`db/seed.ts`

## 背景

Atlas Desk 需要先完成一个可本地运行、可直接验证多租户权限的认证闭环，同时为后续企业 SSO 保留替换空间。

当前数据库已有固定测试用户、组织成员关系和角色。项目还没有邮件服务，也不希望认证阶段被 OAuth 客户端配置和外部账号绑定阻塞。

## 候选方案

| 方案 | 优点 | 缺点 |
| --- | --- | --- |
| Credentials + bcrypt | 可直接使用现有测试用户，本地可复现 | 需要密码管理、限流和重置流程 |
| GitHub OAuth | 不存储用户密码 | 与 B2B 企业客户账号体系不完全匹配 |
| Email Magic Link | 无密码体验较好 | 需要邮件服务、验证 Token 和额外数据表 |
| 企业 SSO / OIDC | 最符合企业客户 | 当前阶段配置和联调成本较高 |

| 会话方案 | 优点 | 缺点 |
| --- | --- | --- |
| JWT Session | 无需 Session 表，读取简单，适合无状态部署 | 即时撤销和角色刷新较弱 |
| 数据库 Session | 可立即撤销，服务端状态明确 | 每次读取需要数据库查询 |

## 决策

当前阶段采用：

- Auth.js `5.0.0-beta.32`
- Credentials Provider
- bcrypt 密码哈希
- 8 小时 JWT Session
- HTTP-only Auth.js Session Cookie

用户通过邮箱和密码登录。`authorize` 在受限事务中设置 `app.current_auth_email`，从 `users` 表读取最小用户信息，然后使用 bcrypt 验证密码。

`users.id` 写入 JWT 的 `sub`，Session callback 再映射为 `session.user.id`。当前组织 ID 保存为 `activeOrgId`，但角色和授权不能只依赖 JWT。

## 理由

1. 可以直接使用 seed 用户进行多租户测试。
2. 不依赖邮件服务或第三方 OAuth 配置。
3. JWT Session 不需要额外的 Session 表，适合先完成认证链路。
4. 当前组织最终会通过成员关系再次校验，Token 中的 `activeOrgId` 不是授权依据。
5. 后续可以在不改业务数据模型的情况下接入 OIDC、Magic Link 或 SSO。

## 安全约束

- 明文密码永不写入数据库，只保存 bcrypt 哈希。
- 邮箱不存在和密码错误统一返回登录失败，避免泄露账号是否存在。
- `AUTH_SECRET` 只保存在服务端环境变量中。
- 登录查询只能在匹配 `app.current_auth_email` 的 RLS 策略下读取用户。
- 密码哈希不进入 Session，也不传给客户端。
- 当前组织必须通过 `withTenantTransaction` 查询真实成员关系。
- JWT 中不保存密码、密钥、角色或其他不必要敏感信息。

## 后果

正面影响：

- 认证链路完全本地可运行。
- 不需要维护 Auth.js Session 表。
- 组织权限仍由数据库成员关系控制。

代价与风险：

- 需要自行实现登录限流、密码重置和账号锁定。
- 用户被移出组织后，旧 JWT 不会立即失效。
- 角色变更不会直接修改已有 JWT。
- Auth.js v5 当前仍使用 beta 版本，需要关注升级说明。
- 用户主动退出只能清除当前浏览器 Cookie，已泄露的 Token 在过期前仍可能有效。

## 验证

当前验收包括：

- 正确密码可以创建 Session。
- 错误密码不能登录。
- `/api/auth/session` 返回用户 ID、邮箱和当前组织 ID。
- Session 用户 ID 与数据库 `users.id` 一致。
- 未登录访问受保护工作空间时跳转登录页。
- 切换组织前重新验证成员关系。

## 后续演进

进入生产化阶段后优先补充：

1. 登录限流和审计。
2. 密码重置与首次登录强制改密。
3. 企业 SSO / OIDC。
4. Session 版本号或数据库 Session，用于即时撤销权限。
5. 敏感操作要求重新认证。


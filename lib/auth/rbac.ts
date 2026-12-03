export type Role = "org_admin" | "knowledge_admin" | "support_agent";

export type Permission =
  | "document:read"
  | "document:write"
  | "document:delete"
  | "chat:use"
  | "usage:read"
  | "member:manage"
  | "quota:manage"
  | "audit:read";

/**
 * 角色 → 权限映射。
 *
 * 所有权限判断都必须走 can()，不要在业务代码里写
 * `if (role === "org_admin")` —— 新增角色时会漏改。
 */
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  org_admin: [
    "document:read",
    "document:write",
    "document:delete",
    "chat:use",
    "usage:read",
    "member:manage",
    "quota:manage",
    "audit:read",
  ],
  knowledge_admin: [
    "document:read",
    "document:write",
    "document:delete",
    "chat:use",
    "usage:read",
  ],
  support_agent: ["document:read", "chat:use"],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** 无法通过时抛出，用于 Server Action 的兜底 */
export function assertCan(
  role: Role,
  permission: Permission,
): void {
  if (!can(role, permission)) {
    throw new Error(`权限不足：需要 ${permission}`);
  }
}
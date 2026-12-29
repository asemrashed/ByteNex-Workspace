import { Role } from "@prisma/client";

export type Permission =
  | "user:manage"
  | "user:invite"
  | "project:create"
  | "project:edit_any"
  | "project:delete"
  | "task:create"
  | "task:assign"
  | "ticket:create"
  | "note:create"
  | "audit:read";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    "user:manage",
    "user:invite",
    "project:create",
    "project:edit_any",
    "project:delete",
    "task:create",
    "task:assign",
    "ticket:create",
    "note:create",
    "audit:read",
  ],
  CO_FOUNDER: [
    "user:invite",
    "project:create",
    "project:edit_any",
    "task:create",
    "task:assign",
    "ticket:create",
    "note:create",
    "audit:read",
  ],
  MEMBER: [
    "task:create",
    "task:assign",
    "ticket:create",
    "note:create",
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

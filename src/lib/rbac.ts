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
  | "audit:read"
  | "finance:manage";

const STANDARD_MEMBER_PERMISSIONS: Permission[] = [
  "task:create",
  "task:assign",
  "ticket:create",
  "note:create",
];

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
    "finance:manage",
  ],
  ADMIN: [
    "user:invite",
    "project:create",
    "project:edit_any",
    "task:create",
    "task:assign",
    "ticket:create",
    "note:create",
    "audit:read",
    "finance:manage",
  ],
  DEVELOPER: STANDARD_MEMBER_PERMISSIONS,
  SEO_STRATEGIST: STANDARD_MEMBER_PERMISSIONS,
  SALES_MARKETING: STANDARD_MEMBER_PERMISSIONS,
  CREATIVE: STANDARD_MEMBER_PERMISSIONS,
  PRODUCT_SPECIALIST: STANDARD_MEMBER_PERMISSIONS,
  MEMBER: STANDARD_MEMBER_PERMISSIONS,
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

import type { Role } from "@prisma/client";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  DEVELOPER: "Developer",
  SEO_STRATEGIST: "SEO Strategist",
  SALES_MARKETING: "Sales & Marketing",
  CREATIVE: "Creative",
  PRODUCT_SPECIALIST: "Product Specialist",
  MEMBER: "Member",
};

export const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: "ADMIN", label: "Admin" },
  { value: "DEVELOPER", label: "Developer" },
  { value: "SEO_STRATEGIST", label: "SEO Strategist" },
  { value: "SALES_MARKETING", label: "Sales & Marketing" },
  { value: "CREATIVE", label: "Creative" },
  { value: "PRODUCT_SPECIALIST", label: "Product Specialist" },
  { value: "MEMBER", label: "Member" },
];

export function isCompanyAdminRole(role: string | undefined | null): boolean {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}

export function getRoleLabel(role: string): string {
  return ROLE_LABELS[role as Role] ?? role.replace(/_/g, " ");
}

export function getRoleBadgeClass(role: string): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "bg-rose-50 text-rose-700";
    case "ADMIN":
      return "bg-amber-50 text-amber-700";
    case "DEVELOPER":
      return "bg-blue-50 text-blue-700";
    case "SEO_STRATEGIST":
      return "bg-cyan-50 text-cyan-700";
    case "SALES_MARKETING":
      return "bg-emerald-50 text-emerald-700";
    case "CREATIVE":
      return "bg-violet-50 text-violet-700";
    case "PRODUCT_SPECIALIST":
      return "bg-indigo-50 text-indigo-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

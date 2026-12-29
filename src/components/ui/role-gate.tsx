import { cn } from "@/lib/utils";

type Role = "SUPER_ADMIN" | "CO_FOUNDER" | "MEMBER";

export function RoleGate({
  roles,
  children,
  fallback = null,
}: {
  roles: Role | Role[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  // NOTE: server components must pass a plain boolean `allowed`.
  // This client wrapper is intentionally replaced by `RoleGateServer` below.
  throw new Error(
    "Use RoleGateServer (server component) instead of RoleGate."
  );
}

export function RoleGateServer({
  allowed,
  children,
  fallback = null,
}: {
  allowed: boolean;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  return allowed ? <>{children}</> : <>{fallback}</>;
}

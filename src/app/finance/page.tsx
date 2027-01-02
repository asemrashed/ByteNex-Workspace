import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getSessionUserWithRole } from "@/lib/project-access";
import { hasPermission } from "@/lib/rbac";
import { prisma } from "@/lib/db";
import { FinanceClient } from "./finance-client";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const actor = await getSessionUserWithRole();
  if (!actor) redirect("/login");

  const canManage = hasPermission(actor.role, "finance:manage");
  if (!canManage) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-semibold text-foreground">Access Restricted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Investments &amp; Expenses are managed by Super Admins and Admins only.
        </p>
      </div>
    );
  }

  const [investments, expenses] = await Promise.all([
    prisma.investment.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { createdBy: { select: { name: true, email: true } } },
    }),
    prisma.expense.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: { createdBy: { select: { name: true, email: true } } },
    }),
  ]);

  return (
    <FinanceClient
      initialInvestments={investments.map((i) => ({
        id: i.id,
        investorName: i.investorName,
        amount: Number(i.amount),
        currency: i.currency,
        date: i.date.toISOString(),
        notes: i.notes,
        createdByName: i.createdBy.name || i.createdBy.email,
        createdAt: i.createdAt.toISOString(),
      }))}
      initialExpenses={expenses.map((e) => ({
        id: e.id,
        category: e.category,
        usedFor: e.usedFor,
        vendor: e.vendor,
        amount: Number(e.amount),
        currency: e.currency,
        date: e.date.toISOString(),
        notes: e.notes,
        createdByName: e.createdBy.name || e.createdBy.email,
        createdAt: e.createdAt.toISOString(),
      }))}
    />
  );
}

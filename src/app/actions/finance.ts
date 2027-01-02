"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/project-access";
import { recordAudit } from "@/lib/audit";
import { EXPENSE_CATEGORIES, CURRENCIES, type ExpenseCategoryKey } from "@/lib/finance";

export type InvestmentDTO = {
  id: string;
  investorName: string;
  amount: number;
  currency: string;
  date: string;
  notes: string | null;
  createdByName: string;
  createdAt: string;
};

export type ExpenseDTO = {
  id: string;
  category: ExpenseCategoryKey;
  usedFor: string;
  vendor: string | null;
  amount: number;
  currency: string;
  date: string;
  notes: string | null;
  createdByName: string;
  createdAt: string;
};

type ActionResult<T = undefined> = {
  success: boolean;
  error?: string;
  data?: T;
};

const investmentSchema = z.object({
  investorName: z.string().trim().min(1, "Investor name is required").max(120),
  amount: z.coerce.number().positive("Amount must be greater than 0").max(999999999),
  currency: z.enum(CURRENCIES).default("BDT"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().trim().max(2000).optional(),
});

const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  usedFor: z.string().trim().min(1, "Please specify where it is used").max(200),
  vendor: z.string().trim().max(120).optional(),
  amount: z.coerce.number().positive("Amount must be greater than 0").max(999999999),
  currency: z.enum(CURRENCIES).default("BDT"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().trim().max(2000).optional(),
});

function parseDateInput(dateStr: string): Date | null {
  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function createInvestment(input: {
  investorName: string;
  amount: string | number;
  currency: string;
  date: string;
  notes?: string;
}): Promise<ActionResult<InvestmentDTO>> {
  try {
    const actor = await requirePermission("finance:manage");
    const parsed = investmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid investment details",
      };
    }

    const date = parseDateInput(parsed.data.date);
    if (!date) return { success: false, error: "Invalid date" };

    const row = await prisma.investment.create({
      data: {
        investorName: parsed.data.investorName,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        date,
        notes: parsed.data.notes || null,
        createdById: actor.id,
      },
      include: { createdBy: { select: { name: true, email: true } } },
    });

    await recordAudit(
      {
        actorId: actor.id,
        action: "INVESTMENT_CREATED",
        entityType: "INVESTMENT",
        entityId: row.id,
        details: {
          investorName: row.investorName,
          amount: Number(row.amount),
          currency: row.currency,
        },
      },
      actor
    );

    revalidatePath("/finance");
    return {
      success: true,
      data: {
        id: row.id,
        investorName: row.investorName,
        amount: Number(row.amount),
        currency: row.currency,
        date: row.date.toISOString(),
        notes: row.notes,
        createdByName: row.createdBy.name || row.createdBy.email,
        createdAt: row.createdAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("[finance] createInvestment failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to add investment",
    };
  }
}

export async function updateInvestment(
  id: string,
  input: {
    investorName: string;
    amount: string | number;
    currency: string;
    date: string;
    notes?: string;
  }
): Promise<ActionResult<InvestmentDTO>> {
  try {
    const actor = await requirePermission("finance:manage");
    const parsed = investmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid investment details",
      };
    }

    const date = parseDateInput(parsed.data.date);
    if (!date) return { success: false, error: "Invalid date" };

    const row = await prisma.investment.update({
      where: { id },
      data: {
        investorName: parsed.data.investorName,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        date,
        notes: parsed.data.notes || null,
      },
      include: { createdBy: { select: { name: true, email: true } } },
    });

    await recordAudit(
      {
        actorId: actor.id,
        action: "INVESTMENT_UPDATED",
        entityType: "INVESTMENT",
        entityId: row.id,
        details: {
          investorName: row.investorName,
          amount: Number(row.amount),
          currency: row.currency,
        },
      },
      actor
    );

    revalidatePath("/finance");
    return {
      success: true,
      data: {
        id: row.id,
        investorName: row.investorName,
        amount: Number(row.amount),
        currency: row.currency,
        date: row.date.toISOString(),
        notes: row.notes,
        createdByName: row.createdBy.name || row.createdBy.email,
        createdAt: row.createdAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("[finance] updateInvestment failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update investment",
    };
  }
}

export async function deleteInvestment(id: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("finance:manage");
    const existing = await prisma.investment.delete({
      where: { id },
      select: { id: true, investorName: true, amount: true, currency: true },
    });

    await recordAudit(
      {
        actorId: actor.id,
        action: "INVESTMENT_DELETED",
        entityType: "INVESTMENT",
        entityId: existing.id,
        details: {
          investorName: existing.investorName,
          amount: Number(existing.amount),
          currency: existing.currency,
        },
      },
      actor
    );

    revalidatePath("/finance");
    return { success: true };
  } catch (err) {
    console.error("[finance] deleteInvestment failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete investment",
    };
  }
}

export async function createExpense(input: {
  category: string;
  usedFor: string;
  vendor?: string;
  amount: string | number;
  currency: string;
  date: string;
  notes?: string;
}): Promise<ActionResult<ExpenseDTO>> {
  try {
    const actor = await requirePermission("finance:manage");
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid expense details",
      };
    }

    const date = parseDateInput(parsed.data.date);
    if (!date) return { success: false, error: "Invalid date" };

    const row = await prisma.expense.create({
      data: {
        category: parsed.data.category,
        usedFor: parsed.data.usedFor,
        vendor: parsed.data.vendor || null,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        date,
        notes: parsed.data.notes || null,
        createdById: actor.id,
      },
      include: { createdBy: { select: { name: true, email: true } } },
    });

    await recordAudit(
      {
        actorId: actor.id,
        action: "EXPENSE_CREATED",
        entityType: "EXPENSE",
        entityId: row.id,
        details: {
          category: row.category,
          usedFor: row.usedFor,
          amount: Number(row.amount),
          currency: row.currency,
        },
      },
      actor
    );

    revalidatePath("/finance");
    return {
      success: true,
      data: {
        id: row.id,
        category: row.category,
        usedFor: row.usedFor,
        vendor: row.vendor,
        amount: Number(row.amount),
        currency: row.currency,
        date: row.date.toISOString(),
        notes: row.notes,
        createdByName: row.createdBy.name || row.createdBy.email,
        createdAt: row.createdAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("[finance] createExpense failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to add expense",
    };
  }
}

export async function updateExpense(
  id: string,
  input: {
    category: string;
    usedFor: string;
    vendor?: string;
    amount: string | number;
    currency: string;
    date: string;
    notes?: string;
  }
): Promise<ActionResult<ExpenseDTO>> {
  try {
    const actor = await requirePermission("finance:manage");
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid expense details",
      };
    }

    const date = parseDateInput(parsed.data.date);
    if (!date) return { success: false, error: "Invalid date" };

    const row = await prisma.expense.update({
      where: { id },
      data: {
        category: parsed.data.category,
        usedFor: parsed.data.usedFor,
        vendor: parsed.data.vendor || null,
        amount: parsed.data.amount,
        currency: parsed.data.currency,
        date,
        notes: parsed.data.notes || null,
      },
      include: { createdBy: { select: { name: true, email: true } } },
    });

    await recordAudit(
      {
        actorId: actor.id,
        action: "EXPENSE_UPDATED",
        entityType: "EXPENSE",
        entityId: row.id,
        details: {
          category: row.category,
          usedFor: row.usedFor,
          amount: Number(row.amount),
          currency: row.currency,
        },
      },
      actor
    );

    revalidatePath("/finance");
    return {
      success: true,
      data: {
        id: row.id,
        category: row.category,
        usedFor: row.usedFor,
        vendor: row.vendor,
        amount: Number(row.amount),
        currency: row.currency,
        date: row.date.toISOString(),
        notes: row.notes,
        createdByName: row.createdBy.name || row.createdBy.email,
        createdAt: row.createdAt.toISOString(),
      },
    };
  } catch (err) {
    console.error("[finance] updateExpense failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update expense",
    };
  }
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("finance:manage");
    const existing = await prisma.expense.delete({
      where: { id },
      select: { id: true, category: true, usedFor: true, amount: true, currency: true },
    });

    await recordAudit(
      {
        actorId: actor.id,
        action: "EXPENSE_DELETED",
        entityType: "EXPENSE",
        entityId: existing.id,
        details: {
          category: existing.category,
          usedFor: existing.usedFor,
          amount: Number(existing.amount),
          currency: existing.currency,
        },
      },
      actor
    );

    revalidatePath("/finance");
    return { success: true };
  } catch (err) {
    console.error("[finance] deleteExpense failed:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete expense",
    };
  }
}

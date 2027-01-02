"use client";

import { useMemo, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Layers,
  Plus,
  Pencil,
  Trash2,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  createInvestment,
  updateInvestment,
  deleteInvestment,
  createExpense,
  updateExpense,
  deleteExpense,
  type InvestmentDTO,
  type ExpenseDTO,
} from "@/app/actions/finance";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  CURRENCIES,
  formatMoney,
  type ExpenseCategoryKey,
} from "@/lib/finance";
import { cn } from "@/lib/utils";

function todayInputValue() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function sumByCurrency(items: { amount: number; currency: string }[]) {
  const totals: Record<string, number> = {};
  for (const item of items) {
    totals[item.currency] = (totals[item.currency] ?? 0) + item.amount;
  }
  return totals;
}

function renderTotals(totals: Record<string, number>) {
  const entries = Object.entries(totals).filter(([, v]) => v !== 0);
  if (entries.length === 0) return formatMoney(0, "BDT");
  return entries.map(([curr, val]) => formatMoney(val, curr)).join(" · ");
}

export function FinanceClient({
  initialInvestments,
  initialExpenses,
}: {
  initialInvestments: InvestmentDTO[];
  initialExpenses: ExpenseDTO[];
}) {
  const [tab, setTab] = useState<"expenses" | "investments">("expenses");
  const [investments, setInvestments] = useState<InvestmentDTO[]>(initialInvestments);
  const [expenses, setExpenses] = useState<ExpenseDTO[]>(initialExpenses);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Investment modal state
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [editingInv, setEditingInv] = useState<InvestmentDTO | null>(null);
  const [invForm, setInvForm] = useState({
    investorName: "",
    amount: "",
    currency: "BDT",
    date: todayInputValue(),
    notes: "",
  });
  const [invSaving, setInvSaving] = useState(false);
  const [invError, setInvError] = useState<string | null>(null);

  // Expense modal state
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<ExpenseDTO | null>(null);
  const [expForm, setExpForm] = useState({
    category: "DOMAIN" as ExpenseCategoryKey,
    usedFor: "",
    vendor: "",
    amount: "",
    currency: "BDT",
    date: todayInputValue(),
    notes: "",
  });
  const [expSaving, setExpSaving] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<
    | null
    | { kind: "investment"; id: string; label: string }
    | { kind: "expense"; id: string; label: string }
  >(null);
  const [deleting, setDeleting] = useState(false);

  // KPIs
  const invTotals = useMemo(() => sumByCurrency(investments), [investments]);
  const expTotals = useMemo(() => sumByCurrency(expenses), [expenses]);
  const netTotals = useMemo(() => {
    const out: Record<string, number> = {};
    const currencies = new Set([...Object.keys(invTotals), ...Object.keys(expTotals)]);
    for (const c of currencies) {
      out[c] = (invTotals[c] ?? 0) - (expTotals[c] ?? 0);
    }
    return out;
  }, [invTotals, expTotals]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<ExpenseCategoryKey, { count: number; byCurrency: Record<string, number>; bdtApprox: number }>();
    for (const e of expenses) {
      const entry = map.get(e.category) ?? { count: 0, byCurrency: {}, bdtApprox: 0 };
      entry.count += 1;
      entry.byCurrency[e.currency] = (entry.byCurrency[e.currency] ?? 0) + e.amount;
      entry.bdtApprox += e.amount;
      map.set(e.category, entry);
    }
    return [...map.entries()]
      .map(([category, info]) => ({ category, ...info }))
      .sort((a, b) => b.bdtApprox - a.bdtApprox);
  }, [expenses]);

  const totalBreakdownWeight = useMemo(
    () => categoryBreakdown.reduce((acc, row) => acc + row.bdtApprox, 0),
    [categoryBreakdown]
  );

  // Filtered lists
  const filteredInvestments = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return investments;
    return investments.filter(
      (i) =>
        i.investorName.toLowerCase().includes(q) ||
        (i.notes ?? "").toLowerCase().includes(q)
    );
  }, [investments, search]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== "ALL" && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.usedFor.toLowerCase().includes(q) ||
        (e.vendor ?? "").toLowerCase().includes(q) ||
        (e.notes ?? "").toLowerCase().includes(q) ||
        EXPENSE_CATEGORY_LABELS[e.category].toLowerCase().includes(q)
      );
    });
  }, [expenses, search, categoryFilter]);

  function openNewInvestment() {
    setEditingInv(null);
    setInvError(null);
    setInvForm({
      investorName: "",
      amount: "",
      currency: "BDT",
      date: todayInputValue(),
      notes: "",
    });
    setInvModalOpen(true);
  }

  function openEditInvestment(item: InvestmentDTO) {
    setEditingInv(item);
    setInvError(null);
    setInvForm({
      investorName: item.investorName,
      amount: String(item.amount),
      currency: item.currency,
      date: item.date.slice(0, 10),
      notes: item.notes ?? "",
    });
    setInvModalOpen(true);
  }

  async function handleSaveInvestment(e: React.FormEvent) {
    e.preventDefault();
    if (invSaving) return;
    setInvSaving(true);
    setInvError(null);

    const res = editingInv
      ? await updateInvestment(editingInv.id, invForm)
      : await createInvestment(invForm);

    setInvSaving(false);
    if (!res.success || !res.data) {
      setInvError(res.error || "Could not save investment");
      return;
    }

    if (editingInv) {
      setInvestments((prev) =>
        prev.map((i) => (i.id === res.data!.id ? res.data! : i))
      );
    } else {
      setInvestments((prev) => [res.data!, ...prev]);
    }
    setInvModalOpen(false);
  }

  function openNewExpense() {
    setEditingExp(null);
    setExpError(null);
    setExpForm({
      category: "DOMAIN",
      usedFor: "",
      vendor: "",
      amount: "",
      currency: "BDT",
      date: todayInputValue(),
      notes: "",
    });
    setExpModalOpen(true);
  }

  function openEditExpense(item: ExpenseDTO) {
    setEditingExp(item);
    setExpError(null);
    setExpForm({
      category: item.category,
      usedFor: item.usedFor,
      vendor: item.vendor ?? "",
      amount: String(item.amount),
      currency: item.currency,
      date: item.date.slice(0, 10),
      notes: item.notes ?? "",
    });
    setExpModalOpen(true);
  }

  async function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    if (expSaving) return;
    setExpSaving(true);
    setExpError(null);

    const res = editingExp
      ? await updateExpense(editingExp.id, expForm)
      : await createExpense(expForm);

    setExpSaving(false);
    if (!res.success || !res.data) {
      setExpError(res.error || "Could not save expense");
      return;
    }

    if (editingExp) {
      setExpenses((prev) =>
        prev.map((x) => (x.id === res.data!.id ? res.data! : x))
      );
    } else {
      setExpenses((prev) => [res.data!, ...prev]);
    }
    setExpModalOpen(false);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);

    if (deleteTarget.kind === "investment") {
      const res = await deleteInvestment(deleteTarget.id);
      if (res.success) {
        setInvestments((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      }
    } else {
      const res = await deleteExpense(deleteTarget.id);
      if (res.success) {
        setExpenses((prev) => prev.filter((x) => x.id !== deleteTarget.id));
      }
    }

    setDeleting(false);
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Investments &amp; Expenses
          </h1>
          <p className="text-sm text-muted-foreground">
            Track investor capital and company spending across domains, hosting, email, SMS, storage, and more.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={openNewInvestment}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Investment
          </Button>
          <Button onClick={openNewExpense}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Expense
          </Button>
        </div>
      </div>

      {/* Overview KPI Cards (2 per row on mobile, 4 on desktop) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground sm:text-sm">
              Total Investments
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-base font-bold text-foreground sm:text-xl">
              {renderTotals(invTotals)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {investments.length} {investments.length === 1 ? "entry" : "entries"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground sm:text-sm">
              Total Expenses
            </CardTitle>
            <TrendingDown className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-base font-bold text-foreground sm:text-xl">
              {renderTotals(expTotals)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {expenses.length} {expenses.length === 1 ? "record" : "records"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground sm:text-sm">
              Net Balance
            </CardTitle>
            <Wallet className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-base font-bold text-foreground sm:text-xl">
              {renderTotals(netTotals)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Investments − Expenses
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground sm:text-sm">
              Top Purpose
            </CardTitle>
            <Layers className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="truncate text-base font-bold text-foreground sm:text-xl">
              {categoryBreakdown[0]
                ? EXPENSE_CATEGORY_LABELS[categoryBreakdown[0].category]
                : "—"}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {categoryBreakdown[0]
                ? `${categoryBreakdown[0].count} ${categoryBreakdown[0].count === 1 ? "expense" : "expenses"}`
                : "No expenses yet"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Category Breakdown */}
      {categoryBreakdown.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Expense Breakdown by Purpose
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categoryBreakdown.map((row) => {
              const pct =
                totalBreakdownWeight > 0
                  ? Math.round((row.bdtApprox / totalBreakdownWeight) * 100)
                  : 0;
              return (
                <div
                  key={row.category}
                  className="space-y-1.5 rounded-lg border border-border p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-foreground">
                      {EXPENSE_CATEGORY_LABELS[row.category]}
                    </span>
                    <span className="text-xs font-semibold text-muted-foreground">
                      {renderTotals(row.byCurrency)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {row.count} {row.count === 1 ? "item" : "items"}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Tabs + Filters */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setTab("expenses")}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                tab === "expenses"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Expenses ({expenses.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("investments")}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                tab === "investments"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Investments ({investments.length})
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tab === "expenses" ? "Search purpose, vendor..." : "Search investor..."
                }
                className="w-full pl-8 sm:w-56"
              />
            </div>

            {tab === "expenses" && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="ALL">All Purposes</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            )}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {tab === "expenses" ? (
            filteredExpenses.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                No expenses recorded yet. Click &ldquo;Add Expense&rdquo; to log domains, hosting, email, SMS, storage, and more.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Purpose</th>
                      <th className="px-4 py-3 font-medium">Used For</th>
                      <th className="px-4 py-3 font-medium">Provider</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredExpenses.map((item) => (
                      <tr key={item.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <Badge variant="outline">
                            {EXPENSE_CATEGORY_LABELS[item.category]}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-medium text-foreground">
                          <div>{item.usedFor}</div>
                          {item.notes && (
                            <div className="mt-0.5 max-w-xs truncate text-xs font-normal text-muted-foreground">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {item.vendor || "—"}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {formatDate(item.date)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-foreground">
                          {formatMoney(item.amount, item.currency)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditExpense(item)}
                              title="Edit expense"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "expense",
                                  id: item.id,
                                  label: `${item.usedFor} (${formatMoney(item.amount, item.currency)})`,
                                })
                              }
                              title="Delete expense"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : filteredInvestments.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">
              No investments recorded yet. Click &ldquo;Add Investment&rdquo; to log investor contributions.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Investor</th>
                    <th className="px-4 py-3 font-medium">Notes</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredInvestments.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium text-foreground">
                        {item.investorName}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <span className="line-clamp-1 max-w-sm">
                          {item.notes || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatDate(item.date)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-primary">
                        {formatMoney(item.amount, item.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditInvestment(item)}
                            title="Edit investment"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "investment",
                                id: item.id,
                                label: `${item.investorName} (${formatMoney(item.amount, item.currency)})`,
                              })
                            }
                            title="Delete investment"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Investment Modal */}
      <Dialog
        open={invModalOpen}
        onOpenChange={(open) => {
          if (!invSaving) setInvModalOpen(open);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!invSaving) setInvModalOpen(false);
          }}
          className="sm:max-w-md"
        >
          <DialogHeader>
            <DialogTitle>
              {editingInv ? "Edit Investment" : "Add Investment"}
            </DialogTitle>
            <DialogDescription>
              Record the investor&rsquo;s name, investment amount, and date.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveInvestment} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="inv-name">Investor Name</Label>
              <Input
                id="inv-name"
                required
                placeholder="e.g. Asem Rashed"
                value={invForm.investorName}
                onChange={(e) =>
                  setInvForm((f) => ({ ...f, investorName: e.target.value }))
                }
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="inv-amount">Amount</Label>
                <Input
                  id="inv-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={invForm.amount}
                  onChange={(e) =>
                    setInvForm((f) => ({ ...f, amount: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="inv-currency">Currency</Label>
                <select
                  id="inv-currency"
                  value={invForm.currency}
                  onChange={(e) =>
                    setInvForm((f) => ({ ...f, currency: e.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-date">Date</Label>
              <Input
                id="inv-date"
                type="date"
                required
                value={invForm.date}
                onChange={(e) =>
                  setInvForm((f) => ({ ...f, date: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-notes">Notes (optional)</Label>
              <Textarea
                id="inv-notes"
                rows={3}
                placeholder="Payment method, round, or reference..."
                value={invForm.notes}
                onChange={(e) =>
                  setInvForm((f) => ({ ...f, notes: e.target.value }))
                }
              />
            </div>
            {invError && (
              <p className="text-sm text-destructive">{invError}</p>
            )}
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={invSaving}
                onClick={() => setInvModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={invSaving}>
                {invSaving
                  ? "Saving..."
                  : editingInv
                    ? "Save Changes"
                    : "Add Investment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Expense Modal */}
      <Dialog
        open={expModalOpen}
        onOpenChange={(open) => {
          if (!expSaving) setExpModalOpen(open);
        }}
      >
        <DialogContent
          onClose={() => {
            if (!expSaving) setExpModalOpen(false);
          }}
          className="sm:max-w-lg"
        >
          <DialogHeader>
            <DialogTitle>
              {editingExp ? "Edit Expense" : "Add Expense"}
            </DialogTitle>
            <DialogDescription>
              Log where funds were used (domain, hosting, email, SMS, storage provider, etc.).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveExpense} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exp-category">Purpose / Category</Label>
                <select
                  id="exp-category"
                  value={expForm.category}
                  onChange={(e) =>
                    setExpForm((f) => ({
                      ...f,
                      category: e.target.value as ExpenseCategoryKey,
                    }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-vendor">Provider / Vendor (optional)</Label>
                <Input
                  id="exp-vendor"
                  placeholder="e.g. Namecheap, Vercel, Cloudinary"
                  value={expForm.vendor}
                  onChange={(e) =>
                    setExpForm((f) => ({ ...f, vendor: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-usedfor">Where it is used</Label>
              <Input
                id="exp-usedfor"
                required
                placeholder="e.g. bytenex.io annual domain renewal"
                value={expForm.usedFor}
                onChange={(e) =>
                  setExpForm((f) => ({ ...f, usedFor: e.target.value }))
                }
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="exp-amount">Amount</Label>
                <Input
                  id="exp-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  value={expForm.amount}
                  onChange={(e) =>
                    setExpForm((f) => ({ ...f, amount: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-currency">Currency</Label>
                <select
                  id="exp-currency"
                  value={expForm.currency}
                  onChange={(e) =>
                    setExpForm((f) => ({ ...f, currency: e.target.value }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-date">Date</Label>
              <Input
                id="exp-date"
                type="date"
                required
                value={expForm.date}
                onChange={(e) =>
                  setExpForm((f) => ({ ...f, date: e.target.value }))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-notes">Notes (optional)</Label>
              <Textarea
                id="exp-notes"
                rows={3}
                placeholder="Invoice ID, renewal cycle, or extra context..."
                value={expForm.notes}
                onChange={(e) =>
                  setExpForm((f) => ({ ...f, notes: e.target.value }))
                }
              />
            </div>
            {expError && (
              <p className="text-sm text-destructive">{expError}</p>
            )}
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={expSaving}
                onClick={() => setExpModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={expSaving}>
                {expSaving
                  ? "Saving..."
                  : editingExp
                    ? "Save Changes"
                    : "Add Expense"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.kind === "investment"
            ? "Delete Investment"
            : "Delete Expense"
        }
        description={`Are you sure you want to delete "${deleteTarget?.label ?? ""}"? This action cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

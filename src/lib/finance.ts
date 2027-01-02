export const EXPENSE_CATEGORIES = [
  "DOMAIN",
  "HOSTING",
  "EMAIL",
  "SMS",
  "STORAGE",
  "DATABASE",
  "SOFTWARE",
  "MARKETING",
  "SALARY",
  "OFFICE",
  "OTHER",
] as const;

export type ExpenseCategoryKey = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategoryKey, string> = {
  DOMAIN: "Domain",
  HOSTING: "Hosting",
  EMAIL: "Email Provider",
  SMS: "SMS Provider",
  STORAGE: "Storage Provider",
  DATABASE: "Database",
  SOFTWARE: "Software & Tools",
  MARKETING: "Marketing & Ads",
  SALARY: "Salary & Stipend",
  OFFICE: "Office & Utilities",
  OTHER: "Other",
};

export const CURRENCIES = ["BDT", "USD"] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export function formatMoney(amount: number, currency: string = "BDT"): string {
  const symbol = currency === "USD" ? "$" : "৳";
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol}${formatted}`;
}

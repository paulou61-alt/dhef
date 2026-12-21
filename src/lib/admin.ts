// Painel do sistema (/admin): só o dono da plataforma enxerga.
// O banco confere o mesmo e-mail na função admin_overview, então esconder o
// menu não é a única proteção.

const PLATFORM_ADMIN_EMAILS = ["paulou61@gmail.com"];

export function isPlatformAdmin(email: string | null | undefined): boolean {
  return Boolean(email) && PLATFORM_ADMIN_EMAILS.includes(String(email).trim().toLowerCase());
}

export const GB = 1024 ** 3;

/** Limites do Supabase por plano. Troque SUPABASE_PLAN na Vercel para "pro" se mudar de plano. */
export const SUPABASE_LIMITS = {
  free: { label: "Free", databaseBytes: 0.5 * GB, storageBytes: 1 * GB },
  pro: { label: "Pro", databaseBytes: 8 * GB, storageBytes: 100 * GB },
} as const;

export function supabasePlan(value: string | undefined) {
  return value?.toLowerCase() === "pro" ? SUPABASE_LIMITS.pro : SUPABASE_LIMITS.free;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  if (bytes >= GB) return `${(bytes / GB).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} GB`;
  return `${(bytes / 1024 ** 2).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export interface AdminAccount {
  id: string;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  full_name: string | null;
  business_name: string | null;
  status: string | null;
  plan: string | null;
  billing_interval: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  customers: number;
  sales: number;
  last_sale_at: string | null;
  collaborators: number;
  payments_30d: number;
}

export type AccountGroup = "pagante" | "teste" | "cortesia" | "vencido" | "sem_plano";

const PAYING = new Set(["active", "trialing", "past_due", "pix", "kiwify"]);

/** Em que situação a conta está hoje. */
export function accountGroup(account: Pick<AdminAccount, "status" | "trial_ends_at" | "current_period_end">, now = Date.now()): AccountGroup {
  const status = account.status;
  if (!status) return "sem_plano";
  if (status === "cortesia") return "cortesia";
  if (status === "trial") return account.trial_ends_at && new Date(account.trial_ends_at).getTime() > now ? "teste" : "vencido";
  if (status === "pix" || status === "kiwify") {
    return account.current_period_end && new Date(account.current_period_end).getTime() > now ? "pagante" : "vencido";
  }
  return PAYING.has(status) ? "pagante" : "vencido";
}

/** Dias até o fim do teste ou do período pago (negativo = já venceu). null quando não se aplica. */
export function daysLeft(account: Pick<AdminAccount, "status" | "trial_ends_at" | "current_period_end">, now = Date.now()): number | null {
  const end = account.status === "trial" ? account.trial_ends_at : account.current_period_end;
  if (!end || account.status === "cortesia") return null;
  return Math.ceil((new Date(end).getTime() - now) / 86_400_000);
}

/** Receita mensal estimada pelas tabelas de preço (anual dividido por 12). */
export function estimatedMonthlyRevenue(accounts: Pick<AdminAccount, "status" | "plan" | "billing_interval" | "trial_ends_at" | "current_period_end">[], prices: Record<string, { mensal: number; anual: number }>, now = Date.now()): number {
  return accounts.reduce((sum, account) => {
    if (accountGroup(account, now) !== "pagante" || !account.plan || !prices[account.plan]) return sum;
    const price = prices[account.plan];
    return sum + (account.billing_interval === "anual" ? price.anual / 12 : price.mensal);
  }, 0);
}

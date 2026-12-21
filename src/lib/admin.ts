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
  free: { label: "Free", databaseBytes: 0.5 * GB, storageBytes: 1 * GB, egressBytes: 5 * GB },
  pro: { label: "Pro", databaseBytes: 8 * GB, storageBytes: 100 * GB, egressBytes: 250 * GB },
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

// ---------------------------------------------------------------------------
// Crescimento e projeções (função admin_growth do banco)

export interface GrowthMonth {
  month: string; // AAAA-MM-01
  sales: number;
  customers: number;
  storage_bytes: number;
  traffic_bytes: number;
  traffic_requests: number;
  traffic_first_day: string | null;
  traffic_last_day: string | null;
}

export interface Growth {
  generated_at: string;
  this_month: string;
  today: string;
  data_bytes: number;
  sales_rows: number;
  traffic_since: string | null;
  months: GrowthMonth[];
}

const DAY = 86_400_000;
const utc = (isoDate: string) => new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getTime();
const daysInMonth = (isoDate: string) => {
  const d = new Date(utc(isoDate));
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
};

/**
 * Média mensal de um número, pelos últimos meses completos (até 3).
 * Ignora os meses antes de o sistema começar a ser usado. Sem mês completo,
 * projeta o mês atual pelo ritmo dos dias que já passaram.
 */
export function monthlyAverage(months: GrowthMonth[], pick: (month: GrowthMonth) => number, today: string): number {
  const current = today.slice(0, 7);
  const firstUsed = months.findIndex((month) => pick(month) > 0);
  if (firstUsed < 0) return 0;
  const used = months.slice(firstUsed);
  const complete = used.filter((month) => month.month.slice(0, 7) < current).slice(-3);
  if (complete.length) return complete.reduce((sum, month) => sum + pick(month), 0) / complete.length;
  const now = used.find((month) => month.month.slice(0, 7) === current);
  if (!now) return 0;
  const elapsed = Number(today.slice(8, 10)) || 1;
  return (pick(now) / elapsed) * daysInMonth(today);
}

/** Meses até ocupar todo o limite, no ritmo dado. null quando não cresce. */
export function monthsUntilFull(used: number, limit: number, perMonth: number): number | null {
  if (used >= limit) return 0;
  if (!(perMonth > 0)) return null;
  return (limit - used) / perMonth;
}

export function formatMonths(months: number | null): string {
  if (months === null) return "sem previsão (não está crescendo)";
  if (months < 1) return "menos de 1 mês";
  if (months >= 240) return "mais de 20 anos";
  const whole = Math.floor(months);
  const years = Math.floor(whole / 12);
  const rest = whole % 12;
  const y = years ? `${years} ${years === 1 ? "ano" : "anos"}` : "";
  const m = rest ? `${rest} ${rest === 1 ? "mês" : "meses"}` : "";
  return `≈ ${[y, m].filter(Boolean).join(" e ")}`;
}

/**
 * Tráfego do mês atual: o que já foi medido e a projeção para o mês inteiro,
 * pelo ritmo dos dias medidos (a medição pode ter começado no meio do mês).
 */
export function projectMonthTraffic(month: GrowthMonth | undefined, today: string) {
  if (!month || !month.traffic_first_day || month.traffic_bytes <= 0) return { measured: 0, projected: 0, days: 0 };
  const start = Math.max(utc(month.traffic_first_day), utc(month.month));
  const days = Math.max(1, Math.round((utc(today) - start) / DAY) + 1);
  const total = daysInMonth(month.month);
  const measuredDays = Math.min(days, total);
  return { measured: month.traffic_bytes, projected: (month.traffic_bytes / measuredDays) * total, days: measuredDays };
}

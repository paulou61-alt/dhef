import { notFound } from "next/navigation";
import { Activity, Database, ExternalLink, HardDrive, LayoutDashboard, Server, ShieldCheck, TrendingUp, Users, Wifi } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAccessContext } from "@/lib/access";
import { PLANS } from "@/lib/billing/plans";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/ui/Badges";
import { CountUp } from "@/components/dashboard/CountUp";
import {
  accountGroup, daysLeft, estimatedMonthlyRevenue, formatBytes, formatMonths, isPlatformAdmin, monthlyAverage, monthsUntilFull,
  projectMonthTraffic, supabasePlan, type AccountGroup, type AdminAccount, type Growth,
} from "@/lib/admin";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

interface Overview {
  generated_at: string;
  database_bytes: number;
  storage_bytes: number;
  storage_files: number;
  users_total: number;
  collaborators_total: number;
  customers_total: number;
  sales_total: number;
  tables: { name: string; bytes: number; rows: number }[];
  accounts: AdminAccount[];
}

const GROUP_LABEL: Record<AccountGroup, { label: string; tone: "success" | "brand" | "neutral" | "danger" | "warning" }> = {
  pagante: { label: "Pagante", tone: "success" },
  teste: { label: "Em teste", tone: "brand" },
  cortesia: { label: "Cortesia", tone: "neutral" },
  vencido: { label: "Vencido", tone: "danger" },
  sem_plano: { label: "Sem plano", tone: "warning" },
};

const STATUS_LABEL: Record<string, string> = {
  trial: "Teste grátis", cortesia: "Cortesia", pix: "Pix", kiwify: "Kiwify", active: "Cartão (Stripe)", trialing: "Cartão (Stripe)",
  past_due: "Pagamento atrasado", canceled: "Cancelada", incomplete: "Aguardando pagamento", unpaid: "Não paga",
};

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");
const daysSince = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)) : null);

function Meter({ label, used, limit, icon: Icon }: { label: string; used: number; limit: number; icon: typeof Database }) {
  const pct = Math.min(100, (used / limit) * 100);
  const tone = pct >= 90 ? "from-rose-500 to-rose-400" : pct >= 70 ? "from-amber-500 to-amber-400" : "from-brand-600 to-brand-400";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex items-center gap-2 text-[13px] font-medium text-slate-700"><Icon size={15} className="text-brand-500" />{label}</p>
        <p className="text-[12.5px] tabular-nums text-slate-500"><b className="font-semibold text-slate-900">{formatBytes(used)}</b> de {formatBytes(limit)}</p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:!bg-white/[.07]" role="img" aria-label={`${label}: ${pct.toFixed(1)}% usado`}>
        <div className={`animate-grow-x h-full rounded-full bg-gradient-to-r ${tone}`} style={{ width: `${Math.max(pct, 1.5)}%` }} />
      </div>
      <p className="mt-1.5 text-[12px] text-slate-500">
        {pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% usado · <b className="font-medium text-slate-700">{formatBytes(Math.max(0, limit - used))} livres</b>
      </p>
    </div>
  );
}

async function loadVercel() {
  // Opcional: com VERCEL_API_TOKEN configurado na Vercel, mostra os últimos deploys.
  const token = process.env.VERCEL_API_TOKEN;
  if (!token) return null;
  const params = new URLSearchParams({ limit: "5", target: "production" });
  if (process.env.VERCEL_TEAM_ID) params.set("teamId", process.env.VERCEL_TEAM_ID);
  if (process.env.VERCEL_PROJECT_ID) params.set("projectId", process.env.VERCEL_PROJECT_ID);
  try {
    const response = await fetch(`https://api.vercel.com/v6/deployments?${params}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) return { error: `A Vercel respondeu ${response.status}.` };
    const body = await response.json();
    return { deployments: (body.deployments ?? []) as { uid: string; name: string; state?: string; readyState?: string; created: number; url: string }[] };
  } catch {
    return { error: "Não foi possível falar com a Vercel." };
  }
}

export default async function AdminPage() {
  const access = await getAccessContext();
  // Para qualquer outra pessoa a tela simplesmente não existe.
  if (!access || !isPlatformAdmin(access.email)) notFound();

  const supabase = createClient();
  const [{ data, error }, growthResult, vercel] = await Promise.all([
    (supabase.rpc as any)("admin_overview") as Promise<{ data: Overview | null; error: { message: string } | null }>,
    (supabase.rpc as any)("admin_growth") as Promise<{ data: Growth | null; error: { message: string } | null }>,
    loadVercel(),
  ]);
  const growth = growthResult.error ? null : growthResult.data;

  const limits = supabasePlan(process.env.SUPABASE_PLAN);

  if (error || !data) {
    return (
      <div className="space-y-4">
        <PageHeader icon={LayoutDashboard} eyebrow="Só você vê esta tela" title="Painel do sistema" />
        <div className="glass p-6">
          <p className="text-[15px] font-semibold text-slate-900">Falta ativar o painel no banco de dados</p>
          <p className="mt-1 text-[13.5px] leading-6 text-slate-600">
            Rode no Supabase (SQL Editor) o arquivo <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[12.5px]">supabase/migrations/20261221120000_admin_panel.sql</code> e atualize esta página.
          </p>
          {error?.message && <p className="mt-3 text-[12px] text-slate-400">Resposta do banco: {error.message}</p>}
        </div>
      </div>
    );
  }

  const prices = Object.fromEntries(PLANS.map((plan) => [plan.id, plan.fallbackPrice]));
  // A conta do próprio dono não é cliente: fica fora da lista e das contagens.
  const accounts = (data.accounts ?? []).filter((account) => !isPlatformAdmin(account.email));
  const groups = accounts.reduce<Record<AccountGroup, number>>((acc, account) => {
    acc[accountGroup(account)] += 1;
    return acc;
  }, { pagante: 0, teste: 0, cortesia: 0, vencido: 0, sem_plano: 0 });
  const revenue = estimatedMonthlyRevenue(accounts, prices);
  const expiringSoon = accounts.filter((account) => {
    const left = daysLeft(account);
    return left !== null && left >= 0 && left <= 7 && (accountGroup(account) === "pagante" || accountGroup(account) === "teste");
  }).length;
  const updatedAt = new Date(data.generated_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="space-y-4">
      <PageHeader icon={ShieldCheck} eyebrow="Só você vê esta tela" title="Painel do sistema" subtitle={`Todas as contas do Cobrei · atualizado em ${updatedAt}`} />

      {/* Contas */}
      <section className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {[
          { label: "Contas", value: accounts.length, hint: `${data.users_total} logins no total` },
          { label: "Pagantes", value: groups.pagante, hint: `${groups.cortesia} cortesia` },
          { label: "Em teste grátis", value: groups.teste, hint: `${expiringSoon} vencem em 7 dias` },
          { label: "Vencidas / sem plano", value: groups.vencido + groups.sem_plano, hint: "Podem voltar a assinar" },
        ].map((tile, i) => (
          <div key={tile.label} className="glass animate-rise p-4 md:p-5" style={{ animationDelay: `${100 + i * 60}ms` }}>
            <p className="text-[12.5px] text-slate-500">{tile.label}</p>
            <p className="mt-1 text-[26px] font-semibold tracking-[-0.03em] text-slate-900"><CountUp value={tile.value} /></p>
            <p className="text-[12px] text-slate-500">{tile.hint}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        {/* Supabase */}
        <div className="glass animate-rise p-5 md:p-6" style={{ animationDelay: "340ms" }}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-slate-900"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100"><Database size={16} /></span>Supabase</h2>
            <StatusPill tone="neutral" dot={false}>Plano {limits.label}</StatusPill>
          </div>
          <div className="mt-5 space-y-5">
            <Meter label="Banco de dados" used={data.database_bytes} limit={limits.databaseBytes} icon={Database} />
            <Meter label={`Arquivos (${data.storage_files} guardados)`} used={data.storage_bytes} limit={limits.storageBytes} icon={HardDrive} />
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-[12px] font-medium text-slate-500">O que mais ocupa espaço</p>
            <ul className="mt-2 space-y-1.5 text-[13px]">
              {data.tables.slice(0, 5).map((table) => (
                <li key={table.name} className="flex items-center justify-between gap-3">
                  <span className="truncate text-slate-700">{table.name}</span>
                  <span className="whitespace-nowrap tabular-nums text-slate-500">{table.rows.toLocaleString("pt-BR")} linhas · <b className="font-medium text-slate-900">{formatBytes(table.bytes)}</b></span>
                </li>
              ))}
            </ul>
          </div>
          <a href="https://supabase.com/dashboard/project/agxfllitaklksaszmxpb" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-600">Ver uso completo no Supabase <ExternalLink size={13} /></a>
        </div>

        {/* Vercel */}
        <div className="glass animate-rise p-5 md:p-6" style={{ animationDelay: "400ms" }}>
          <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-slate-900"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900"><Server size={16} /></span>Vercel</h2>
          {vercel && "deployments" in vercel ? (
            <ul className="mt-4 divide-y divide-slate-100 text-[13px]">
              {(vercel.deployments ?? []).map((deployment) => {
                const state = deployment.readyState ?? deployment.state ?? "";
                return (
                  <li key={deployment.uid} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-slate-700">{new Date(deployment.created).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })} · {deployment.name}</span>
                    <StatusPill tone={state === "READY" ? "success" : state === "ERROR" ? "danger" : "warning"}>{state === "READY" ? "No ar" : state || "—"}</StatusPill>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-4 text-[13.5px] leading-6 text-slate-600">
              {vercel && "error" in vercel ? vercel.error : "Os números de uso da Vercel (dados transferidos, CPU, execuções) ficam no painel da própria Vercel."}
            </p>
          )}
          <a href="https://vercel.com/dev-ph1/~/usage" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-600">Ver uso e limites na Vercel <ExternalLink size={13} /></a>

          <div className="mt-5 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-4">
            {[
              ["Clientes cadastrados", data.customers_total],
              ["Vendas registradas", data.sales_total],
              ["Colaboradores", data.collaborators_total],
              ["Receita mensal estimada", null],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl border border-slate-200/70 bg-white/60 p-3 dark:border-white/[.07] dark:!bg-white/[.03]">
                <p className="text-[11.5px] text-slate-500">{label}</p>
                <p className="mt-0.5 text-[17px] font-semibold text-slate-900">
                  {value === null ? <CountUp value={revenue} format="currency-int" /> : <CountUp value={Number(value)} />}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11.5px] text-slate-400">Receita estimada pelos preços dos planos (anual dividido por 12), só das contas pagantes.</p>
        </div>
      </section>

      <GrowthSection growth={growth} databaseBytes={data.database_bytes} storageBytes={data.storage_bytes} limits={limits} />

      {/* Contas, uma a uma */}
      <section className="glass animate-rise" style={{ animationDelay: "460ms" }}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 md:px-6">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><Users size={16} className="text-brand-500" />Contas do sistema</h2>
          <span className="text-[12.5px] text-slate-500">mais recentes primeiro</span>
        </div>
        <div className="overflow-x-auto border-t border-slate-100">
          <table className="w-full min-w-[860px] text-[13px]">
            <thead className="bg-slate-50/60 text-left text-[11.5px] text-slate-500 dark:!bg-white/[.02]">
              <tr>
                <th className="px-5 py-2 font-medium md:px-6">Conta</th>
                <th className="py-2 font-medium">Situação</th>
                <th className="py-2 font-medium">Assinatura</th>
                <th className="py-2 text-right font-medium">Clientes</th>
                <th className="py-2 text-right font-medium">Vendas</th>
                <th className="py-2 pl-4 font-medium">Última venda</th>
                <th className="py-2 pr-5 font-medium md:pr-6">Último acesso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((account) => {
                const group = GROUP_LABEL[accountGroup(account)];
                const left = daysLeft(account);
                const plan = PLANS.find((item) => item.id === account.plan)?.name;
                const since = daysSince(account.created_at);
                return (
                  <tr key={account.id} className="transition hover:bg-slate-50/80">
                    <td className="px-5 py-3 md:px-6">
                      <p className="font-medium text-slate-900">{account.business_name || account.full_name || "Sem nome"}</p>
                      <p className="text-[12px] text-slate-500">{account.email}</p>
                    </td>
                    <td className="py-3">
                      <StatusPill tone={group.tone}>{group.label}</StatusPill>
                      {account.cancel_at_period_end && <p className="mt-1 text-[11px] text-rose-600">Cancelamento agendado</p>}
                    </td>
                    <td className="py-3 text-slate-600">
                      <p>{[plan, plan ? account.billing_interval : null, account.status ? STATUS_LABEL[account.status] ?? account.status : "Sem assinatura"].filter(Boolean).join(" · ")}</p>
                      <p className="text-[12px] text-slate-500">
                        Cliente há {since ?? "—"} {since === 1 ? "dia" : "dias"}
                        {left !== null && (left >= 0 ? ` · restam ${left} ${left === 1 ? "dia" : "dias"}` : ` · venceu há ${-left} ${left === -1 ? "dia" : "dias"}`)}
                      </p>
                    </td>
                    <td className="py-3 text-right tabular-nums text-slate-900">{Number(account.customers).toLocaleString("pt-BR")}</td>
                    <td className="py-3 text-right tabular-nums text-slate-900">{Number(account.sales).toLocaleString("pt-BR")}</td>
                    <td className="py-3 pl-4 text-slate-600">{date(account.last_sale_at)}</td>
                    <td className="py-3 pr-5 text-slate-600 md:pr-6">
                      {date(account.last_sign_in_at)}
                      {Number(account.payments_30d) > 0 && <p className="flex items-center gap-1 text-[11.5px] text-emerald-700"><Activity size={11} />{account.payments_30d} recebimentos em 30 dias</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="px-1 text-[12px] text-slate-400">Valores em reais estimados: {formatCurrency(revenue)} por mês com os preços atuais dos planos.</p>
    </div>
  );
}

const MONTH_NAMES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const monthLabel = (iso: string) => `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(2, 4)}`;

function GrowthSection({ growth, databaseBytes, storageBytes, limits }: {
  growth: Growth | null;
  databaseBytes: number;
  storageBytes: number;
  limits: ReturnType<typeof supabasePlan>;
}) {
  if (!growth) {
    return (
      <section className="glass animate-rise p-5 md:p-6" style={{ animationDelay: "430ms" }}>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><TrendingUp size={16} className="text-brand-500" />Crescimento e previsão</h2>
        <p className="mt-2 text-[13.5px] leading-6 text-slate-600">
          Para ver o tráfego do mês e quantos meses faltam para encher, rode no Supabase (SQL Editor) o arquivo{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[12.5px] dark:!bg-white/[.06]">supabase/migrations/20261222120000_admin_growth.sql</code> e atualize esta página.
        </p>
      </section>
    );
  }

  const today = growth.today.slice(0, 10);
  const months = growth.months ?? [];
  const recent = months.slice(-6);
  const current = months.find((month) => month.month.slice(0, 7) === today.slice(0, 7));

  // Banco: cada venda leva junto parcelas, pagamentos e histórico.
  const bytesPerSale = growth.sales_rows > 0 ? growth.data_bytes / growth.sales_rows : 0;
  const salesPerMonth = monthlyAverage(months, (month) => month.sales, today);
  const dbPerMonth = salesPerMonth * bytesPerSale;
  const dbMonths = monthsUntilFull(databaseBytes, limits.databaseBytes, dbPerMonth);

  const filesPerMonth = monthlyAverage(months, (month) => month.storage_bytes, today);
  const filesMonths = monthsUntilFull(storageBytes, limits.storageBytes, filesPerMonth);

  const traffic = projectMonthTraffic(current, today);
  const trafficPctRaw = (traffic.projected / limits.egressBytes) * 100;
  const trafficPct = Math.min(100, trafficPctRaw);
  const trafficTone = trafficPct >= 90 ? "from-rose-500 to-rose-400" : trafficPct >= 70 ? "from-amber-500 to-amber-400" : "from-brand-600 to-brand-400";
  const perDownload = current && current.traffic_requests > 0 ? current.traffic_bytes / current.traffic_requests : 0;

  const maxSales = Math.max(1, ...recent.map((month) => month.sales));

  const forecasts = [
    {
      icon: Database,
      label: "Banco de dados",
      value: formatMonths(dbMonths),
      hint: `cresce ≈ ${formatBytes(dbPerMonth)}/mês · ${Math.round(salesPerMonth).toLocaleString("pt-BR")} vendas/mês × ${(bytesPerSale / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} KB por venda`,
      warn: dbMonths !== null && dbMonths < 6,
    },
    {
      icon: HardDrive,
      label: "Arquivos",
      value: formatMonths(filesMonths),
      hint: `cresce ≈ ${formatBytes(filesPerMonth)}/mês`,
      warn: filesMonths !== null && filesMonths < 6,
    },
  ];

  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      {/* Previsão de espaço */}
      <div className="glass animate-rise p-5 md:p-6" style={{ animationDelay: "430ms" }}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><TrendingUp size={16} className="text-brand-500" />Meses até encher</h2>
          <StatusPill tone="neutral" dot={false}>Plano {limits.label}</StatusPill>
        </div>
        <ul className="mt-4 space-y-3">
          {forecasts.map(({ icon: Icon, label, value, hint, warn }) => (
            <li key={label} className="rounded-2xl border border-slate-200/70 bg-white/60 p-3.5 dark:border-white/[.07] dark:!bg-white/[.03]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <p className="flex items-center gap-2 text-[13px] font-medium text-slate-700"><Icon size={15} className="text-brand-500" />{label}</p>
                <p className={`whitespace-nowrap text-[17px] font-semibold tracking-[-0.02em] ${warn ? "text-rose-600" : "text-slate-900"}`}>{value}</p>
              </div>
              <p className="mt-1 text-[12px] text-slate-500">{hint}</p>
            </li>
          ))}
        </ul>

        <p className="mt-5 text-[12px] font-medium text-slate-500">Vendas registradas por mês</p>
        <div className="mt-2 flex h-28 items-end gap-2" role="img" aria-label="Vendas registradas nos últimos 6 meses">
          {recent.map((month) => {
            const isCurrent = month.month.slice(0, 7) === today.slice(0, 7);
            return (
              <div key={month.month} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[11px] tabular-nums text-slate-500">{month.sales.toLocaleString("pt-BR")}</span>
                <div
                  className={`w-full rounded-t-lg bg-gradient-to-t from-brand-600 to-brand-400 ${isCurrent ? "opacity-40" : ""}`}
                  style={{ height: `${Math.max(4, (month.sales / maxSales) * 72)}px` }}
                />
                <span className="text-[11px] text-slate-500">{monthLabel(month.month)}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11.5px] leading-5 text-slate-400">
          Previsão pela média dos últimos 3 meses completos. O mês atual (barra mais fraca) ainda não fechou.
        </p>
      </div>

      {/* Tráfego */}
      <div className="glass animate-rise p-5 md:p-6" style={{ animationDelay: "490ms" }}>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900"><Wifi size={16} className="text-brand-500" />Tráfego do mês (modo offline)</h2>
        {traffic.days === 0 ? (
          <p className="mt-3 text-[13.5px] leading-6 text-slate-600">
            A medição começa assim que os celulares baixarem os dados do modo offline. Volte daqui a algumas horas.
          </p>
        ) : (
          <>
            <div className="mt-4 flex items-baseline justify-between gap-3">
              <p className="text-[13px] text-slate-700">Previsão para o mês</p>
              <p className="text-[12.5px] tabular-nums text-slate-500"><b className="text-[17px] font-semibold text-slate-900">{formatBytes(traffic.projected)}</b> de {formatBytes(limits.egressBytes)}</p>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-200/80 dark:!bg-white/[.07]" role="img" aria-label={`Tráfego previsto: ${trafficPct.toFixed(1)}% do limite`}>
              <div className={`animate-grow-x h-full rounded-full bg-gradient-to-r ${trafficTone}`} style={{ width: `${Math.max(trafficPct, 1.5)}%` }} />
            </div>
            <p className="mt-1.5 text-[12px] text-slate-500">
              {trafficPctRaw.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% do limite mensal ·{" "}
              {trafficPctRaw >= 100 ? <b className="font-medium text-rose-600">deve passar do limite</b> : <b className="font-medium text-slate-700">dentro do limite</b>}
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {[
                ["Medido até agora", formatBytes(traffic.measured)],
                ["Downloads", (current?.traffic_requests ?? 0).toLocaleString("pt-BR")],
                ["Cada download", formatBytes(perDownload)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-200/70 bg-white/60 p-3 dark:border-white/[.07] dark:!bg-white/[.03]">
                  <p className="text-[11.5px] text-slate-500">{label}</p>
                  <p className="mt-0.5 text-[15px] font-semibold text-slate-900">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11.5px] text-slate-400">
              {traffic.days} {traffic.days === 1 ? "dia medido" : "dias medidos"} neste mês{growth.traffic_since ? ` · medindo desde ${growth.traffic_since.slice(8, 10)}/${growth.traffic_since.slice(5, 7)}/${growth.traffic_since.slice(0, 4)}` : ""}.
            </p>
          </>
        )}
        <p className="mt-4 border-t border-slate-100 pt-3 text-[12px] leading-5 text-slate-500">
          Conta o que os celulares baixam para funcionar sem internet, que é a maior parte do tráfego do Supabase. As outras telas também
          gastam um pouco, então o número exato fica no painel do Supabase (Usage → Egress).
        </p>
        <a href="https://supabase.com/dashboard/project/agxfllitaklksaszmxpb" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-brand-600">Ver tráfego exato no Supabase <ExternalLink size={13} /></a>
      </div>
    </section>
  );
}

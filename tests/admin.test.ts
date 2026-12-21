import assert from "node:assert/strict";
import test from "node:test";
import { accountGroup, daysLeft, estimatedMonthlyRevenue, formatBytes, isPlatformAdmin } from "../src/lib/admin";

const NOW = new Date("2026-12-21T12:00:00Z").getTime();
const day = (n: number) => new Date(NOW + n * 86_400_000).toISOString();

test("só o e-mail do dono abre o painel", () => {
  assert.equal(isPlatformAdmin("paulou61@gmail.com"), true);
  assert.equal(isPlatformAdmin(" Paulou61@Gmail.com "), true);
  assert.equal(isPlatformAdmin("outra@pessoa.com"), false);
  assert.equal(isPlatformAdmin(null), false);
});

test("situação de cada conta", () => {
  assert.equal(accountGroup({ status: "trial", trial_ends_at: day(3), current_period_end: null }, NOW), "teste");
  assert.equal(accountGroup({ status: "trial", trial_ends_at: day(-1), current_period_end: null }, NOW), "vencido");
  assert.equal(accountGroup({ status: "kiwify", trial_ends_at: null, current_period_end: day(20) }, NOW), "pagante");
  assert.equal(accountGroup({ status: "pix", trial_ends_at: null, current_period_end: day(-2) }, NOW), "vencido");
  assert.equal(accountGroup({ status: "active", trial_ends_at: null, current_period_end: day(30) }, NOW), "pagante");
  assert.equal(accountGroup({ status: "canceled", trial_ends_at: null, current_period_end: null }, NOW), "vencido");
  assert.equal(accountGroup({ status: "cortesia", trial_ends_at: null, current_period_end: null }, NOW), "cortesia");
  assert.equal(accountGroup({ status: null, trial_ends_at: null, current_period_end: null }, NOW), "sem_plano");
});

test("dias restantes e receita estimada", () => {
  assert.equal(daysLeft({ status: "trial", trial_ends_at: day(5), current_period_end: null }, NOW), 5);
  assert.equal(daysLeft({ status: "cortesia", trial_ends_at: null, current_period_end: day(5) }, NOW), null);
  const prices = { essencial: { mensal: 79.9, anual: 790 }, equipe: { mensal: 199, anual: 1990 } };
  const revenue = estimatedMonthlyRevenue([
    { status: "kiwify", plan: "essencial", billing_interval: "mensal", trial_ends_at: null, current_period_end: day(10) },
    { status: "active", plan: "equipe", billing_interval: "anual", trial_ends_at: null, current_period_end: day(200) },
    { status: "trial", plan: "equipe", billing_interval: "mensal", trial_ends_at: day(3), current_period_end: null },
  ], prices, NOW);
  assert.equal(Math.round(revenue * 100) / 100, Math.round((79.9 + 1990 / 12) * 100) / 100);
});

test("tamanhos legíveis", () => {
  assert.equal(formatBytes(0), "0 MB");
  assert.equal(formatBytes(52_428_800), "50 MB");
  assert.equal(formatBytes(1.5 * 1024 ** 3), "1,5 GB");
});

import { formatMonths, monthlyAverage, monthsUntilFull, projectMonthTraffic, type GrowthMonth } from "../src/lib/admin";

const month = (m: string, sales: number, extra: Partial<GrowthMonth> = {}): GrowthMonth => ({
  month: `${m}-01`, sales, customers: 0, storage_bytes: 0, traffic_bytes: 0, traffic_requests: 0, traffic_first_day: null, traffic_last_day: null, ...extra,
});

test("média mensal usa os últimos meses completos e ignora antes do início", () => {
  const months = [month("2026-07", 0), month("2026-08", 0), month("2026-09", 100), month("2026-10", 200), month("2026-11", 300), month("2026-12", 50)];
  assert.equal(monthlyAverage(months, (m) => m.sales, "2026-12-21"), 200);
  // Só o mês atual: projeta pelo ritmo dos dias que passaram (10 em 10 dias → 31 no mês).
  assert.equal(monthlyAverage([month("2026-11", 0), month("2026-12", 10)], (m) => m.sales, "2026-12-10"), 31);
  assert.equal(monthlyAverage([month("2026-12", 0)], (m) => m.sales, "2026-12-10"), 0);
});

test("meses até encher e texto", () => {
  assert.equal(monthsUntilFull(100, 500, 50), 8);
  assert.equal(monthsUntilFull(600, 500, 50), 0);
  assert.equal(monthsUntilFull(100, 500, 0), null);
  assert.equal(formatMonths(0.4), "menos de 1 mês");
  assert.equal(formatMonths(8.7), "≈ 8 meses");
  assert.equal(formatMonths(12), "≈ 1 ano");
  assert.equal(formatMonths(27.2), "≈ 2 anos e 3 meses");
  assert.equal(formatMonths(500), "mais de 20 anos");
  assert.equal(formatMonths(null), "sem previsão (não está crescendo)");
});

test("tráfego do mês projeta pelos dias medidos", () => {
  // Medição começou dia 21; hoje é dia 22 → 2 dias medidos de 31.
  const traffic = projectMonthTraffic(month("2026-12", 0, { traffic_bytes: 200, traffic_first_day: "2026-12-21" }), "2026-12-22");
  assert.deepEqual(traffic, { measured: 200, projected: 3100, days: 2 });
  assert.deepEqual(projectMonthTraffic(undefined, "2026-12-22"), { measured: 0, projected: 0, days: 0 });
});

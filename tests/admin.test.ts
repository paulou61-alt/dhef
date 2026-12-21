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

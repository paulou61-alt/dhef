import assert from "node:assert/strict";
import test from "node:test";
import { defaultProductVariantId, markDefaultProduct } from "../src/lib/default-product";

const products = [
  { id: "rancho", name: "Rancho completo", sale_price: 480 },
  { id: "cesta", name: "Cesta básica", sale_price: 200 },
];
const variants = [
  { id: "r-padrao", product_id: "rancho", variant_name: "Padrão", stock_quantity: 5 },
  { id: "c-grande", product_id: "cesta", variant_name: "Grande", stock_quantity: 3 },
  { id: "c-padrao", product_id: "cesta", variant_name: "Padrão", stock_quantity: 2 },
  { id: "c-media", product_id: "cesta", variant_name: "Média", stock_quantity: 0 },
];

test("sem produto marcado, cada tela mantém a escolha antiga", () => {
  assert.equal(defaultProductVariantId(products, variants), undefined);
});

test("escolhe a variação Padrão do produto marcado", () => {
  assert.equal(defaultProductVariantId(markDefaultProduct(products, "cesta"), variants), "c-padrao");
});

test("sem variação Padrão em estoque, usa a primeira em ordem alfabética com estoque", () => {
  const semPadrao = variants.filter((v) => v.id !== "c-padrao");
  assert.equal(defaultProductVariantId(markDefaultProduct(products, "cesta"), semPadrao), "c-grande");
});

test("produto padrão sem estoque não pré-seleciona nada (nem volta para o antigo)", () => {
  const semEstoque = variants.map((v) => (v.product_id === "cesta" ? { ...v, stock_quantity: 0 } : v));
  assert.equal(defaultProductVariantId(markDefaultProduct(products, "cesta"), semEstoque), "");
});

test("marca só o produto indicado", () => {
  assert.deepEqual(markDefaultProduct(products, "rancho").map((p) => p.is_default), [true, false]);
  assert.deepEqual(markDefaultProduct(products, null).map((p) => p.is_default), [false, false]);
});

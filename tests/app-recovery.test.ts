import assert from "node:assert/strict";
import test from "node:test";
import { isStaleVersionError } from "../src/lib/app-recovery";

test("reconhece falha de versão antiga guardada no aparelho", () => {
  const chunk = new Error("Loading chunk 123 failed.");
  chunk.name = "ChunkLoadError";
  assert.equal(isStaleVersionError(chunk), true);
  assert.equal(isStaleVersionError(new TypeError("Failed to fetch dynamically imported module: /_next/static/x.js")), true);
  assert.equal(isStaleVersionError(new TypeError("Importing a module script failed.")), true);
});

test("erro comum não recarrega sozinho", () => {
  assert.equal(isStaleVersionError(new Error("Cliente não encontrado")), false);
  assert.equal(isStaleVersionError(null), false);
});

test("uuid funciona mesmo sem crypto.randomUUID (iPhone antigo)", async () => {
  const { uuid } = await import("../src/lib/uuid");
  const format = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(uuid(), format);
  const original = globalThis.crypto.randomUUID;
  // Simula aparelho sem randomUUID.
  Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
  try {
    const a = uuid(); const b = uuid();
    assert.match(a, format);
    assert.notEqual(a, b);
  } finally {
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: original, configurable: true });
  }
});

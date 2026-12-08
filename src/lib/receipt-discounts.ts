import { validateDiscountAmount } from "./customer-discounts";

export function receiptBalance(open: number, received: number, discount: number) {
  const remainder = Math.round(open * 100) - Math.round(received * 100) - Math.round(discount * 100);
  return { remaining: Math.max(0, remainder) / 100, excess: Math.max(0, -remainder) / 100 };
}

/**
 * Valida o recebimento. Com uma nova compra junto, o valor recebido pode ser
 * zero: o cliente só está comprando de novo, sem pagar agora.
 */
export function validateReceiptAmounts(open: number, received: number, discount: number, hasPurchase = false): string | null {
  if (hasPurchase && received === 0) {
    return discount > 0 ? "Para dar desconto, informe também o valor recebido." : null;
  }
  if (validateDiscountAmount(received)) {
    return hasPurchase
      ? "Informe um valor recebido válido, com até duas casas decimais (pode ser 0,00)."
      : "Informe um valor recebido maior que zero, com até duas casas decimais.";
  }
  if (discount === 0) return null;
  return validateDiscountAmount(discount, open);
}

/** Ajusta o valor sugerido sem sobrescrever um recebimento digitado manualmente. */
export function suggestedReceiptAmount(open: number, received: number, previousDiscount: number, discount: number): number {
  const previousSuggestion = Math.max(0, Math.round(open * 100) - Math.round(previousDiscount * 100));
  return Math.round(received * 100) === previousSuggestion
    ? Math.max(0, Math.round(open * 100) - Math.round(discount * 100)) / 100
    : received;
}

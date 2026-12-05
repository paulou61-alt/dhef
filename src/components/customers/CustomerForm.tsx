"use client";

import { useState, useTransition } from "react";
import { SelectField } from "@/components/ui/SelectField";
import { maskPhone, maskCEP, maskCPF, maskCurrencyInput } from "@/utils/masks";
import { BR_STATES } from "@/utils/br-states";
import type { Customer } from "@/types/database.types";
import type { CustomerFormState } from "@/app/(app)/clientes/actions";
import {
  PurchaseProductSelector,
  type PurchaseItem,
  type PurchaseProduct,
  type PurchaseVariant,
} from "@/components/sales/PurchaseProductSelector";
import { defaultProductVariantId } from "@/lib/default-product";
import { formatCurrency, todayInBrazil } from "@/utils/format";
import { initialOpenAmount, parseDiscountAmount, validateDiscountAmount } from "@/lib/customer-discounts";


export interface CustomerCollaboratorOption {
  id: string;
  name: string;
  role: "vendedor" | "cobrador";
}

function getDefaultInitialPurchase(products: PurchaseProduct[], variants: PurchaseVariant[]): PurchaseItem[] {
  // Produto marcado como padrão no estoque; sem nenhum marcado, vale a escolha antiga (rancho de R$ 480).
  const chosen = defaultProductVariantId(products, variants);
  if (chosen !== undefined) return chosen ? [{ variantId: chosen, quantity: 1 }] : [];

  const productById = new Map(products.map((product) => [product.id, product]));
  const effectivePrice = (variant: PurchaseVariant) => {
    const product = productById.get(variant.product_id);
    return Number(variant.sale_price ?? product?.sale_price ?? 0);
  };

  const preferred = variants.find((variant) => {
    const product = productById.get(variant.product_id);
    return variant.stock_quantity > 0
      && Math.abs(effectivePrice(variant) - 480) < 0.01
      && (product?.name ?? "").toLocaleLowerCase("pt-BR").includes("rancho");
  }) ?? variants.find((variant) => variant.stock_quantity > 0 && Math.abs(effectivePrice(variant) - 480) < 0.01);

  return preferred ? [{ variantId: preferred.id, quantity: 1 }] : [];
}

export function CustomerForm({
  customer,
  action,
  collaborators = [],
  products = [],
  variants = [],
  accessRole = "owner",
  defaults,
}: {
  customer?: Customer;
  action: (formData: FormData) => Promise<CustomerFormState>;
  collaborators?: CustomerCollaboratorOption[];
  products?: PurchaseProduct[];
  variants?: PurchaseVariant[];
  accessRole?: "owner" | "vendedor" | "cobrador";
  /** Cidade e estado do negócio (Configurações), usados como padrão em cliente novo. */
  defaults?: { city?: string | null; state?: string | null; fichaNumber?: number | null; collaboratorId?: string | null };
}) {
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(customer?.whatsapp ?? "");
  const [cpf, setCpf] = useState(customer?.cpf ?? "");
  const [zip, setZip] = useState(customer?.zip_code ?? "");
  const [creditLimit, setCreditLimit] = useState(customer?.credit_limit ? customer.credit_limit.toFixed(2).replace(".", ",") : "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [sameAsPhone, setSameAsPhone] = useState(!customer?.whatsapp || customer.whatsapp === customer.phone);
  const [initialItems, setInitialItems] = useState<PurchaseItem[]>(() => customer ? [] : getDefaultInitialPurchase(products, variants));
  const [initialPaymentMethod, setInitialPaymentMethod] = useState("parcelado");
  const [initialInstallments, setInitialInstallments] = useState("2");
  const [initialFirstDueDate, setInitialFirstDueDate] = useState(() => todayInBrazil());
  const [openingBalance, setOpeningBalance] = useState("");
  const [initialDownPayment, setInitialDownPayment] = useState("");
  const [initialDiscount, setInitialDiscount] = useState("");

  // Desconto no cadastro: abate o saldo que o cliente fica devendo (só o proprietário).
  const canDiscount = !customer && accessRole === "owner";
  const variantById = new Map(variants.map((variant) => [variant.id, variant]));
  const productById = new Map(products.map((product) => [product.id, product]));
  const purchaseTotal = initialItems.reduce((sum, item) => {
    const variant = variantById.get(item.variantId);
    const price = Number(variant?.sale_price ?? productById.get(variant?.product_id ?? "")?.sale_price ?? 0);
    return sum + price * item.quantity;
  }, 0);
  const amountOrZero = (text: string) => { const value = parseDiscountAmount(text); return Number.isFinite(value) ? value : 0; };
  const discountBase = initialOpenAmount({
    openingBalance: amountOrZero(openingBalance),
    purchaseTotal: initialItems.length > 0 ? purchaseTotal : 0,
    paymentMethod: initialPaymentMethod,
    downPayment: amountOrZero(initialDownPayment),
  });
  const discountValue = amountOrZero(initialDiscount);
  const discountError = canDiscount && discountValue > 0
    ? discountBase <= 0
      ? "Informe um saldo devedor inicial ou uma primeira compra a prazo para aplicar o desconto."
      : validateDiscountAmount(discountValue, discountBase)
    : null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (discountError) return setError(discountError);
    const formData = new FormData(e.currentTarget);
    if (sameAsPhone) formData.set("whatsapp", phone);
    formData.set(
      "initial_purchase_items",
      JSON.stringify(initialItems.map((item) => ({ product_variant_id: item.variantId, quantity: item.quantity })))
    );

    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) setError(result.error);
    });
  }

  // Clientes quitados liberam a ficha; só nesse caso o número pode ser trocado.
  const fichaLocked = Boolean(customer) && !customer?.ficha_released;

  const initialNeedsTerms = initialPaymentMethod === "fiado" || initialPaymentMethod === "parcelado";

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <section className="card space-y-4">
        <h2 className="text-[14px] font-bold text-slate-900">Dados básicos</h2>

        <div className="grid gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
          <div>
            <label className="label" htmlFor="ficha_number">Número da ficha *</label>
            <input
              id="ficha_number"
              name="ficha_number"
              type="number"
              min="1"
              max="1000"
              step="1"
              inputMode="numeric"
              required
              readOnly={fichaLocked}
              className={`input-field font-semibold ${fichaLocked ? "cursor-not-allowed bg-slate-50 text-slate-500" : ""}`}
              placeholder="Ex.: 25"
              defaultValue={customer?.ficha_number ?? defaults?.fichaNumber ?? ""}
            />
            <p className="mt-1 text-[11px] text-slate-400">
              {!customer
                ? "Use uma ficha de #1 a #1000. Números de clientes que já quitaram tudo podem ser reutilizados."
                : fichaLocked
                  ? "O número fica travado enquanto o cliente tiver valores em aberto."
                  : "Cliente quitado: a ficha está liberada e o número pode ser trocado."}
            </p>
          </div>

          <div>
            <label className="label" htmlFor="name">Nome *</label>
            <input id="name" name="name" required className="input-field" placeholder="Nome completo" defaultValue={customer?.name} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="phone">Telefone</label>
            <input id="phone" name="phone" className="input-field" placeholder="(00) 00000-0000" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="numeric" />
          </div>
          <div>
            <label className="label" htmlFor="cpf">CPF</label>
            <input id="cpf" name="cpf" className="input-field" placeholder="000.000.000-00" value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} inputMode="numeric" />
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2 text-[13px] font-medium text-slate-600">
            <input type="checkbox" checked={sameAsPhone} onChange={(e) => setSameAsPhone(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-500 focus:ring-brand-200" />
            WhatsApp é o mesmo número do telefone
          </label>
          {!sameAsPhone && (
            <input name="whatsapp" className="input-field mt-2" placeholder="(00) 00000-0000" value={whatsapp} onChange={(e) => setWhatsapp(maskPhone(e.target.value))} inputMode="numeric" />
          )}
        </div>

        {accessRole === "owner" && (
          <div>
            <label className="label" htmlFor="assigned_collaborator_id">Colaborador responsável</label>
            <SelectField
              id="assigned_collaborator_id"
              name="assigned_collaborator_id"
              defaultValue={customer?.assigned_collaborator_id ?? defaults?.collaboratorId ?? ""}
              searchable
              searchPlaceholder="Buscar colaborador..."
              options={[
                { value: "", label: "Sem colaborador" },
                // Só cobradores. Na edição, mantém o responsável atual mesmo que não seja cobrador.
                ...collaborators
                  .filter((collaborator) => collaborator.role === "cobrador" || collaborator.id === (customer?.assigned_collaborator_id ?? defaults?.collaboratorId))
                  .map((collaborator) => ({
                    value: collaborator.id,
                    label: collaborator.name,
                    description: collaborator.role === "vendedor" ? "Vendedor" : "Cobrador",
                  })),
              ]}
            />
            <p className="mt-1 text-[11px] text-slate-400">Cada colaborador possui sua própria sequência de fichas #1 a #1000.</p>
          </div>
        )}

        {accessRole === "vendedor" && collaborators[0] && (
          <div className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-700">
            Este cliente será vinculado a <strong>{collaborators[0].name}</strong>. As fichas deste colaborador vão de #1 a #1000.
          </div>
        )}
      </section>

      <section className="card space-y-4">
        <h2 className="text-[14px] font-bold text-slate-900">Endereço</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="zip_code">CEP</label>
            <input id="zip_code" name="zip_code" className="input-field" placeholder="00000-000" value={zip} onChange={(e) => setZip(maskCEP(e.target.value))} inputMode="numeric" />
          </div>
          <div>
            <label className="label" htmlFor="state">Estado</label>
            <SelectField
              id="state"
              name="state"
              defaultValue={customer ? customer.state ?? "" : defaults?.state ?? ""}
              placeholder="Selecione"
              searchable
              searchPlaceholder="Buscar UF..."
              options={[{ value: "", label: "Selecione" }, ...BR_STATES.map((uf) => ({ value: uf, label: uf }))]}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
          <div>
            <label className="label" htmlFor="address">Endereço</label>
            <input id="address" name="address" className="input-field" placeholder="Rua, avenida..." defaultValue={customer?.address ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="house_number">Número da casa</label>
            <input
              id="house_number"
              name="house_number"
              className="input-field"
              placeholder="Ex.: 123"
              defaultValue={customer?.house_number ?? ""}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="neighborhood">Bairro</label>
            <input id="neighborhood" name="neighborhood" className="input-field" defaultValue={customer?.neighborhood ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="city">Cidade</label>
            <input id="city" name="city" className="input-field" defaultValue={customer ? customer.city ?? "" : defaults?.city ?? ""} />
          </div>
        </div>
      </section>

      {!customer && (
        <section className="card space-y-4">
          <div>
            <h2 className="text-[14px] font-bold text-slate-900">Primeira compra (opcional)</h2>
            <p className="mt-1 text-xs text-slate-500">Selecione os produtos agora para cadastrar o cliente e a primeira venda de uma vez.</p>
          </div>

          <PurchaseProductSelector
            products={products}
            variants={variants}
            items={initialItems}
            onChange={setInitialItems}
          />

          {initialItems.length > 0 && (
            <div className="space-y-3 rounded-2xl bg-surface-muted p-4">
              <div>
                <label className="label" htmlFor="initial_payment_method">Forma de pagamento</label>
                <SelectField
                  id="initial_payment_method"
                  name="initial_payment_method"
                  value={initialPaymentMethod}
                  onChange={setInitialPaymentMethod}
                  options={[
                    { value: "parcelado", label: "Parcelado" },
                    { value: "fiado", label: "Fiado" },
                    { value: "pix", label: "Pix" },
                    { value: "dinheiro", label: "Dinheiro" },
                    { value: "cartao", label: "Cartão" },
                  ]}
                />
              </div>

              {initialNeedsTerms && (
                <>
                  <div>
                    <label className="label" htmlFor="initial_down_payment">Entrada</label>
                    <input
                      id="initial_down_payment"
                      name="initial_down_payment"
                      className="input-field bg-white"
                      placeholder="0,00"
                      inputMode="numeric"
                      value={initialDownPayment}
                      onChange={(e) => setInitialDownPayment(maskCurrencyInput(e.target.value))}
                    />
                  </div>
                  {initialPaymentMethod === "parcelado" && (
                    <div>
                      <label className="label" htmlFor="initial_installments_count">Quantidade de parcelas</label>
                      <input
                        id="initial_installments_count"
                        name="initial_installments_count"
                        className="input-field bg-white"
                        type="number"
                        min="1"
                        max="36"
                        value={initialInstallments}
                        onChange={(e) => setInitialInstallments(e.target.value)}
                      />
                    </div>
                  )}
                  <div>
                    <label className="label" htmlFor="initial_first_due_date">Primeiro vencimento</label>
                    <input
                      id="initial_first_due_date"
                      name="initial_first_due_date"
                      className="input-field bg-white"
                      type="date"
                      value={initialFirstDueDate}
                      onChange={(e) => setInitialFirstDueDate(e.target.value)}
                    />
                  </div>
                </>
              )}

              <div>
                <label className="label" htmlFor="initial_purchase_notes">Observação da compra</label>
                <input id="initial_purchase_notes" name="initial_purchase_notes" className="input-field bg-white" placeholder="Opcional" />
              </div>
            </div>
          )}
        </section>
      )}

      <section className="card space-y-4">
        <h2 className="text-[14px] font-bold text-slate-900">Outros</h2>

        {!customer && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <label className="label !text-amber-900" htmlFor="opening_balance">Saldo devedor inicial (opcional)</label>
            <input
              id="opening_balance"
              name="opening_balance"
              className="input-field bg-white"
              placeholder="0,00"
              inputMode="numeric"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(maskCurrencyInput(e.target.value))}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-amber-800/80">
              Use se o cliente já possui um valor em aberto antes deste cadastro. O saldo entrará em Receber, Cobranças e no histórico da ficha.
            </p>
          </div>
        )}

        {canDiscount && (
          <div className="rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
            <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
              <div>
                <label className="label" htmlFor="initial_discount">Desconto (opcional)</label>
                <input
                  id="initial_discount"
                  name="initial_discount"
                  className="input-field bg-white"
                  placeholder="0,00"
                  inputMode="numeric"
                  value={initialDiscount}
                  onChange={(e) => { setInitialDiscount(maskCurrencyInput(e.target.value)); setError(null); }}
                  aria-invalid={Boolean(discountError)}
                  aria-describedby="initial_discount_help"
                />
              </div>
              <div>
                <label className="label" htmlFor="initial_discount_note">Motivo do desconto</label>
                <input id="initial_discount_note" name="initial_discount_note" maxLength={240} className="input-field bg-white" placeholder="Ex.: acordo para quitação" />
              </div>
            </div>
            <div id="initial_discount_help" className="mt-2 space-y-1 text-[11px] leading-relaxed">
              {discountBase > 0 ? (
                <p className="text-slate-600">
                  Saldo do cliente após o cadastro: <strong>{formatCurrency(discountBase)}</strong>
                  {discountValue > 0 && !discountError && <> · com desconto: <strong className="text-brand-700">{formatCurrency(Math.max(0, (Math.round(discountBase * 100) - Math.round(discountValue * 100)) / 100))}</strong></>}
                </p>
              ) : (
                <p className="text-slate-500">O desconto vale sobre o saldo devedor inicial ou sobre a primeira compra feita no fiado ou parcelada.</p>
              )}
              {discountError && <p role="alert" className="font-semibold text-danger">{discountError}</p>}
              <p className="text-slate-500">O desconto é abatido das parcelas mais antigas e fica registrado em &quot;Descontos&quot; na ficha do cliente.</p>
            </div>
          </div>
        )}

        <div>
          <label className="label" htmlFor="credit_limit">Limite de crédito (opcional)</label>
          <input id="credit_limit" name="credit_limit" className="input-field" placeholder="0,00" value={creditLimit} onChange={(e) => setCreditLimit(maskCurrencyInput(e.target.value))} inputMode="numeric" />
        </div>
        <div>
          <label className="label" htmlFor="notes">Observações</label>
          <textarea id="notes" name="notes" rows={3} className="input-field resize-none" defaultValue={customer?.notes ?? ""} />
        </div>
      </section>

      {error && <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
      <button type="submit" className="btn-primary w-full" disabled={isPending || Boolean(discountError)}>{isPending ? "Salvando..." : "Salvar cliente"}</button>
    </form>
  );
}

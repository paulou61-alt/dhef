// Produto padrão: o que já vem escolhido na venda, na primeira compra do
// cadastro de cliente e na "nova compra" ao receber.

type Product = { id: string; name: string; sale_price?: number | string | null; is_default?: boolean };
type Variant = { id: string; product_id: string; variant_name: string; stock_quantity: number; sale_price?: number | string | null };

/**
 * Variação do produto marcado como padrão.
 * - undefined: nenhum produto marcado (cada tela usa a escolha antiga).
 * - "": há um produto padrão, mas ele está sem estoque (nada pré-selecionado).
 * Prefere a variação "Padrão" e, entre as demais, a primeira em ordem alfabética.
 */
export function defaultProductVariantId(products: Product[], variants: Variant[]): string | undefined {
  const product = products.find((item) => item.is_default);
  if (!product) return undefined;
  const inStock = variants
    .filter((variant) => variant.product_id === product.id && variant.stock_quantity > 0)
    .sort((a, b) => a.variant_name.localeCompare(b.variant_name, "pt-BR"));
  const preferred = inStock.find((variant) => variant.variant_name.toLocaleLowerCase("pt-BR").startsWith("padr")) ?? inStock[0];
  return preferred?.id ?? "";
}

/** Marca nas listas de produtos qual é o padrão (vem de uma consulta à parte). */
export function markDefaultProduct<T extends { id: string }>(products: T[], defaultId: string | null): (T & { is_default: boolean })[] {
  return products.map((product) => ({ ...product, is_default: product.id === defaultId }));
}

/**
 * Busca o produto padrão. Consulta separada de propósito: se a coluna
 * is_default ainda não existir no banco, só esta consulta falha e o resto da
 * tela continua funcionando como antes.
 */
export async function loadDefaultProductId(supabase: { from: (table: string) => any }): Promise<string | null> {
  try {
    const { data, error } = await supabase.from("products").select("id").eq("is_default", true).eq("is_active", true).limit(1).maybeSingle();
    return error ? null : (data?.id as string | undefined) ?? null;
  } catch {
    return null;
  }
}

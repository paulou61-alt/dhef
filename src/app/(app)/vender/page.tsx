import { createClient } from "@/lib/supabase/server";
import { ShoppingCart } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { SaleForm } from "@/components/sales/SaleForm";
import { getAccessContext } from "@/lib/access";
import { loadDefaultProductId, markDefaultProduct } from "@/lib/default-product";

export const dynamic = "force-dynamic";

export default async function VenderPage() {
  const supabase = createClient();
  const access = await getAccessContext();
  const isOwner = access?.role === "owner";

  const [{ data: customers }, { data: rawProducts }, { data: variants }, { data: sellers }, defaultProductId] = await Promise.all([
    fetchAll((from, to) => supabase.from("customers").select("id, name").order("name").order("id").range(from, to)),
    fetchAll((from, to) => supabase.from("products").select("id, name, sale_price").eq("is_active", true).order("name").order("id").range(from, to)),
    fetchAll((from, to) =>
      supabase.from("product_variants").select("id, product_id, variant_name, stock_quantity, sale_price").order("variant_name").order("id").range(from, to)
    ),
    // Só o proprietário escolhe o vendedor; quando o vendedor vende, a venda já fica no nome dele.
    isOwner
      ? supabase.from("collaborators").select("id, name").eq("role", "vendedor").eq("is_active", true).order("name")
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    loadDefaultProductId(supabase),
  ]);
  const products = markDefaultProduct(rawProducts ?? [], defaultProductId);

  return (
    <div className="space-y-4">
      <PageHeader icon={ShoppingCart} eyebrow="Vendas" title="Nova venda" subtitle="Selecione os produtos, o cliente e a forma de pagamento." />
      <SaleForm customers={customers ?? []} products={products} variants={variants ?? []} sellers={sellers ?? []} />
    </div>
  );
}

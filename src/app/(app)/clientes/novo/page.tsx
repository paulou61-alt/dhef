import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { CustomerForm } from "@/components/customers/CustomerForm";
import { createCustomer } from "@/app/(app)/clientes/actions";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { getAccessContext } from "@/lib/access";
import { loadDefaultProductId, markDefaultProduct } from "@/lib/default-product";

export default async function NovoClientePage({ searchParams }: { searchParams: { ficha?: string; colaborador?: string } }) {
  const access = await getAccessContext();
  if (!access) redirect("/login");
  if (access.role === "cobrador") redirect("/cobrancas");

  const supabase = createClient();
  const [{ data: collaborators }, { data: rawProducts }, { data: variants }, { data: businessDefaults }, defaultProductId] = await Promise.all([
    supabase
      .from("collaborators")
      .select("id, name, role")
      .eq("is_active", true)
      .order("name"),
    fetchAll((from, to) =>
      supabase.from("products").select("id, name, sale_price").eq("is_active", true).order("name").order("id").range(from, to)
    ),
    fetchAll((from, to) =>
      supabase.from("product_variants").select("id, product_id, variant_name, stock_quantity, sale_price").order("variant_name").order("id").range(from, to)
    ),
    // Cidade e estado do negócio, definidos em Configurações. Sem a função no banco, o campo só fica vazio.
    supabase.rpc("get_business_defaults").maybeSingle<{ city: string | null; state: string | null }>(),
    loadDefaultProductId(supabase),
  ]);
  const products = markDefaultProduct(rawProducts ?? [], defaultProductId);

  return (
    <div className="space-y-4">
      <Link href="/clientes" className="inline-flex items-center gap-1 text-[14px] font-medium text-slate-500">
        <ChevronLeft size={18} /> Clientes
      </Link>
      <h1 className="text-xl font-bold text-slate-900">Novo cliente</h1>
      <CustomerForm
        action={createCustomer}
        collaborators={(collaborators ?? []) as any}
        products={products as any}
        variants={(variants ?? []) as any}
        accessRole={access.role}
        defaults={{
          ...(businessDefaults ?? {}),
          // Vindo de "Fichas disponíveis": já abre com o número e o colaborador da ficha.
          fichaNumber: /^\d{1,4}$/.test(searchParams.ficha ?? "") ? Number(searchParams.ficha) : null,
          collaboratorId: (collaborators ?? []).some((collaborator) => collaborator.id === searchParams.colaborador) ? searchParams.colaborador : null,
        }}
      />
    </div>
  );
}

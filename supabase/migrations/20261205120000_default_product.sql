-- Produto padrão: vem pré-selecionado na venda, na primeira compra do
-- cadastro de cliente e na "nova compra" ao receber.
alter table public.products
  add column if not exists is_default boolean not null default false;

-- No máximo um produto padrão por dono.
create unique index if not exists products_one_default_per_owner
  on public.products (user_id)
  where is_default;

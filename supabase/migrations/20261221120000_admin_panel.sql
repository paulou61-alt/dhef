-- Painel do sistema: números de todas as contas, para o dono da plataforma.
-- Só o e-mail abaixo pode chamar a função; qualquer outro login recebe erro.

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth
as $function$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = 'paulou61@gmail.com'
      and u.email_confirmed_at is not null
  );
$function$;

revoke all on function private.is_platform_admin() from public, anon, authenticated;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, auth, storage
as $function$
declare
  v_result jsonb;
begin
  if not private.is_platform_admin() then
    raise exception 'Acesso restrito ao administrador do sistema';
  end if;

  with owners as (
    -- Contas de donos: todo usuário que não é colaborador de alguém.
    select u.id, u.email, u.created_at, u.last_sign_in_at
    from auth.users u
    where not exists (select 1 from public.collaborators c where c.auth_user_id = u.id)
  ),
  accounts as (
    select
      o.id,
      o.email,
      o.created_at,
      o.last_sign_in_at,
      p.full_name,
      p.business_name,
      s.status,
      s.plan,
      s.billing_interval,
      s.trial_ends_at,
      s.current_period_end,
      s.cancel_at_period_end,
      (select count(*) from public.customers cu where cu.user_id = o.id) as customers,
      (select count(*) from public.sales sa where sa.user_id = o.id and sa.status = 'completed' and not sa.is_opening_balance) as sales,
      (select max(sa.created_at) from public.sales sa where sa.user_id = o.id and sa.status = 'completed') as last_sale_at,
      (select count(*) from public.collaborators c where c.owner_id = o.id and c.is_active) as collaborators,
      (select count(*) from public.payments pa where pa.user_id = o.id and pa.payment_date >= current_date - 30) as payments_30d
    from owners o
    left join public.profiles p on p.id = o.id
    left join public.subscriptions s on s.owner_id = o.id
  ),
  tables as (
    select c.relname as name, pg_total_relation_size(c.oid) as bytes, greatest(c.reltuples, 0)::bigint as rows
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by pg_total_relation_size(c.oid) desc
    limit 8
  )
  select jsonb_build_object(
    'generated_at', now(),
    'database_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0),
    'storage_files', (select count(*) from storage.objects),
    'users_total', (select count(*) from auth.users),
    'collaborators_total', (select count(*) from public.collaborators),
    'customers_total', (select count(*) from public.customers),
    'sales_total', (select count(*) from public.sales where status = 'completed' and not is_opening_balance),
    'tables', coalesce((select jsonb_agg(to_jsonb(t)) from tables t), '[]'::jsonb),
    'accounts', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from accounts a), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

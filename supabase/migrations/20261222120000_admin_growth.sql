-- Painel do sistema: crescimento mês a mês e tráfego do modo offline.
-- Rode depois de 20261221120000_admin_panel.sql.

-- 1) Tráfego medido pelo próprio app (um registro por dia e por origem).
create table if not exists private.traffic_daily (
  day date not null,
  source text not null,
  requests integer not null default 0,
  bytes bigint not null default 0,
  primary key (day, source)
);

revoke all on table private.traffic_daily from public, anon, authenticated;

-- Chamado pelo servidor do app a cada download do modo offline.
create or replace function public.record_traffic(p_source text, p_bytes bigint)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, private
as $function$
begin
  if auth.uid() is null or p_source not in ('offline_bootstrap') then
    return;
  end if;

  insert into private.traffic_daily as t (day, source, requests, bytes)
  values ((now() at time zone 'America/Sao_Paulo')::date, p_source, 1, least(greatest(coalesce(p_bytes, 0), 0), 200000000))
  on conflict (day, source) do update
    set requests = t.requests + 1,
        bytes = t.bytes + excluded.bytes;
end;
$function$;

revoke all on function public.record_traffic(text, bigint) from public, anon;
grant execute on function public.record_traffic(text, bigint) to authenticated;

-- 2) Números de crescimento para o painel (só o dono da plataforma).
create or replace function public.admin_growth()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, private, storage
as $function$
declare
  v_result jsonb;
  v_this_month date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
begin
  if not private.is_platform_admin() then
    raise exception 'Acesso restrito ao administrador do sistema';
  end if;

  with months as (
    select generate_series(v_this_month - interval '11 months', v_this_month, interval '1 month')::date as month
  ),
  sales_by_month as (
    select date_trunc('month', s.created_at at time zone 'America/Sao_Paulo')::date as month, count(*) as sales
    from public.sales s
    where s.created_at >= v_this_month - interval '11 months'
    group by 1
  ),
  customers_by_month as (
    select date_trunc('month', c.created_at at time zone 'America/Sao_Paulo')::date as month, count(*) as customers
    from public.customers c
    where c.created_at >= v_this_month - interval '11 months'
    group by 1
  ),
  files_by_month as (
    select date_trunc('month', o.created_at at time zone 'America/Sao_Paulo')::date as month,
           sum(coalesce((o.metadata ->> 'size')::bigint, 0)) as storage_bytes
    from storage.objects o
    where o.created_at >= v_this_month - interval '11 months'
    group by 1
  ),
  traffic_by_month as (
    select date_trunc('month', t.day)::date as month,
           sum(t.bytes) as bytes,
           sum(t.requests) as requests,
           min(t.day) as first_day,
           max(t.day) as last_day
    from private.traffic_daily t
    where t.day >= v_this_month - interval '11 months'
    group by 1
  )
  select jsonb_build_object(
    'generated_at', now(),
    'this_month', v_this_month,
    'today', (now() at time zone 'America/Sao_Paulo')::date,
    -- Espaço só das tabelas do sistema (sem a estrutura fixa do Supabase).
    'data_bytes', (
      select coalesce(sum(pg_total_relation_size(c.oid)), 0)
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private') and c.relkind in ('r', 'm')
    ),
    'sales_rows', (select count(*) from public.sales),
    'traffic_since', (select min(day) from private.traffic_daily),
    'months', coalesce((
      select jsonb_agg(jsonb_build_object(
        'month', m.month,
        'sales', coalesce(s.sales, 0),
        'customers', coalesce(c.customers, 0),
        'storage_bytes', coalesce(f.storage_bytes, 0),
        'traffic_bytes', coalesce(t.bytes, 0),
        'traffic_requests', coalesce(t.requests, 0),
        'traffic_first_day', t.first_day,
        'traffic_last_day', t.last_day
      ) order by m.month)
      from months m
      left join sales_by_month s on s.month = m.month
      left join customers_by_month c on c.month = m.month
      left join files_by_month f on f.month = m.month
      left join traffic_by_month t on t.month = m.month
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.admin_growth() from public, anon;
grant execute on function public.admin_growth() to authenticated;

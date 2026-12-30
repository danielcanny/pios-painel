-- M1: estrutura de empresas (escritórios), equipe, convites e funções auxiliares
-- Cada escritório que assina o PIOS é uma "empresa". Cada usuário pertence a UMA empresa (v1).

create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  plano text not null default 'teste',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.membros (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  papel text not null check (papel in ('admin','advogado','financeiro','leitura')),
  created_at timestamptz not null default now(),
  primary key (empresa_id, usuario_id),
  unique (usuario_id)
);

-- Funções que dizem "quem sou eu" para as regras de acesso
create function public.empresa_atual() returns uuid
language sql stable security definer set search_path = public as $$
  select empresa_id from public.membros where usuario_id = auth.uid() limit 1
$$;

create function public.papel_atual() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.membros where usuario_id = auth.uid() limit 1
$$;

create function public.pode_escrever() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.papel_atual() in ('admin','advogado'), false)
$$;

create function public.pode_financeiro() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.papel_atual() in ('admin','financeiro'), false)
$$;

create function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.papel_atual() = 'admin', false)
$$;

revoke all on function public.empresa_atual(), public.papel_atual(), public.pode_escrever(),
  public.pode_financeiro(), public.eh_admin() from public, anon;
grant execute on function public.empresa_atual(), public.papel_atual(), public.pode_escrever(),
  public.pode_financeiro(), public.eh_admin() to authenticated, service_role;

create table public.convites (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default public.empresa_atual() references public.empresas(id) on delete cascade,
  email text not null,
  papel text not null check (papel in ('admin','advogado','financeiro','leitura')),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  expira_em timestamptz not null default now() + interval '7 days',
  aceito_em timestamptz,
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- Contador por empresa (usado no código CLI-0001 de cada escritório)
create table public.empresa_contadores (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null,
  valor integer not null default 0,
  primary key (empresa_id, nome)
);

alter table public.empresas enable row level security;
alter table public.membros enable row level security;
alter table public.convites enable row level security;
alter table public.empresa_contadores enable row level security;  -- sem políticas: só funções do banco

create policy empresa_ver on public.empresas for select to authenticated
  using (id = (select public.empresa_atual()));
create policy empresa_editar on public.empresas for update to authenticated
  using (id = (select public.empresa_atual()) and (select public.eh_admin()))
  with check (id = (select public.empresa_atual()) and (select public.eh_admin()));

create policy membros_ver on public.membros for select to authenticated
  using (empresa_id = (select public.empresa_atual()));
-- alterações em membros: somente pelo servidor (service role), nunca direto do navegador

create policy convites_admin on public.convites for all to authenticated
  using (empresa_id = (select public.empresa_atual()) and (select public.eh_admin()))
  with check (empresa_id = (select public.empresa_atual()) and (select public.eh_admin()));

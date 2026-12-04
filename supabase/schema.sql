-- =====================================================================
-- Consultório Dra. Dalila Soares · Pediatria
-- Banco de dados (Supabase). Rode este arquivo inteiro no SQL Editor, uma única vez.
-- Mesma arquitetura do sistema do escritório: a tela lê os dados; quem grava as
-- notas é só o servidor (função "nfse") junto com o robô do GitHub.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Quem pode usar o sistema (o login sozinho não basta: precisa estar aqui)
-- ---------------------------------------------------------------------
create table if not exists public.usuarios_autorizados (
  email     text primary key,
  nome      text,
  titular   boolean not null default false,   -- titular: muda configurações e convida usuários
  criado_em timestamptz not null default now()
);

create or replace function public.autorizado() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios_autorizados
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
create or replace function public.titular() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.usuarios_autorizados
                 where titular and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------------------------------------------------------------------
-- Configurações do consultório (uma linha só)
-- ---------------------------------------------------------------------
create table if not exists public.configuracoes (
  id               int primary key default 1 check (id = 1),
  razao_social     text not null default '',
  cnpj             text not null default '',
  inscricao_municipal text,
  endereco         text,
  telefone         text,
  email            text,
  cod_municipio    text not null default '3121605',     -- Diamantina/MG (IBGE)
  c_trib_nac       text not null default '040101',      -- 04.01.01 Medicina: CONFIRMAR com a contadora
  p_tot_trib_sn    numeric(5,2) not null default 6.00,  -- % aproximado de tributos do Simples: CONFIRMAR
  descricao_padrao text not null default 'Consulta médica pediátrica.',
  valor_padrao     numeric(12,2),
  ambiente         text not null default 'restrita' check (ambiente in ('restrita','producao')),
  atualizado_em    timestamptz not null default now()
);
insert into public.configuracoes (id) values (1) on conflict do nothing;

-- ---------------------------------------------------------------------
-- Responsáveis (tomadores da nota: quem paga, em geral pai ou mãe)
-- ---------------------------------------------------------------------
create table if not exists public.responsaveis (
  id          uuid primary key default gen_random_uuid(),
  cpf         text not null unique check (cpf ~ '^[0-9]{11}$'),
  nome        text not null,
  telefone    text,
  email       text,
  endereco    text,
  observacoes text,
  criado_em   timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Pacientes (crianças). Não guardamos nenhum dado clínico.
create table if not exists public.pacientes (
  id              uuid primary key default gen_random_uuid(),
  responsavel_id  uuid not null references public.responsaveis(id) on delete cascade,
  nome            text not null,
  data_nascimento date,
  criado_em       timestamptz not null default now()
);
create index if not exists pacientes_resp_idx on public.pacientes(responsavel_id);

-- ---------------------------------------------------------------------
-- Notas fiscais (gravadas só pelo servidor)
-- ---------------------------------------------------------------------
create table if not exists public.notas (
  id              uuid primary key default gen_random_uuid(),
  responsavel_id  uuid references public.responsaveis(id) on delete set null,
  paciente_id     uuid references public.pacientes(id) on delete set null,
  ambiente        text not null,                    -- 'restrita' (teste do governo) ou 'producao'
  serie           int not null default 1,
  ndps            int not null,
  valor           numeric(12,2) not null,
  descricao       text not null,
  competencia     date not null,
  forma_pagamento text,
  toma_doc        text,
  toma_nome       text,
  paciente_nome   text,
  status          text not null default 'solicitada', -- solicitada, enviada, emitida, erro
  numero          text,
  chave           text,
  erro            text,
  nfse_xml        text,
  cancel_status   text,                              -- solicitado, enviado, cancelada, erro
  cancel_codigo   int,
  cancel_motivo   text,
  cancel_erro     text,
  cancel_pedido_em timestamptz,
  cancelada_em    timestamptz,
  criado_por      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (ambiente, serie, ndps)
);
create index if not exists notas_comp_idx on public.notas(competencia);
create index if not exists notas_resp_idx on public.notas(responsavel_id);

-- ---------------------------------------------------------------------
-- Segurança (RLS)
-- ---------------------------------------------------------------------
alter table public.usuarios_autorizados enable row level security;
alter table public.configuracoes        enable row level security;
alter table public.responsaveis         enable row level security;
alter table public.pacientes            enable row level security;
alter table public.notas                enable row level security;

drop policy if exists u_ver on public.usuarios_autorizados;
create policy u_ver on public.usuarios_autorizados for select to authenticated using (public.autorizado());

drop policy if exists c_ver on public.configuracoes;
create policy c_ver on public.configuracoes for select to authenticated using (public.autorizado());
drop policy if exists c_mudar on public.configuracoes;
create policy c_mudar on public.configuracoes for update to authenticated using (public.titular()) with check (public.titular());

drop policy if exists r_tudo on public.responsaveis;
create policy r_tudo on public.responsaveis for all to authenticated using (public.autorizado()) with check (public.autorizado());
drop policy if exists p_tudo on public.pacientes;
create policy p_tudo on public.pacientes for all to authenticated using (public.autorizado()) with check (public.autorizado());

-- notas: a tela só lê; emissão e cancelamento passam pelo servidor
drop policy if exists n_ver on public.notas;
create policy n_ver on public.notas for select to authenticated using (public.autorizado());

-- o ambiente (teste/produção) só muda pelo servidor, com confirmação do titular:
-- a tela pode alterar as demais colunas, mas não "ambiente"
revoke update on public.configuracoes from authenticated, anon;
grant update (razao_social, cnpj, inscricao_municipal, endereco, telefone, email, cod_municipio,
              c_trib_nac, p_tot_trib_sn, descricao_padrao, valor_padrao, atualizado_em)
  on public.configuracoes to authenticated;
-- notas: nenhuma gravação pela tela (só o servidor, com a chave de serviço)
revoke insert, update, delete on public.notas from authenticated, anon;

-- ---------------------------------------------------------------------
-- DEPOIS DE RODAR: cadastre o titular (troque pelo e-mail do consultório)
--   insert into public.usuarios_autorizados (email, nome, titular)
--   values ('EMAIL-DO-CONSULTORIO', 'Dra. Dalila Soares', true);
-- ---------------------------------------------------------------------

-- =====================================================================
-- Migração 02 · cadastro completo de clientes, fluxo de caixa e busca de CPF
-- Rode uma vez no SQL Editor (pode rodar de novo sem problema).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Responsáveis: dados completos
-- ---------------------------------------------------------------------
alter table public.responsaveis
  add column if not exists data_nascimento date,
  add column if not exists telefone2       text,
  add column if not exists cep             text,
  add column if not exists logradouro      text,
  add column if not exists numero          text,
  add column if not exists complemento     text,
  add column if not exists bairro          text,
  add column if not exists cidade          text,
  add column if not exists uf              text,
  add column if not exists cod_ibge        text,
  add column if not exists origem          text,      -- como conheceu o consultório
  add column if not exists nome_receita    boolean not null default false; -- nome conferido na Receita

-- Pacientes: dados administrativos (nenhum dado clínico)
alter table public.pacientes
  add column if not exists sexo        text check (sexo in ('F','M')),
  add column if not exists parentesco  text,
  add column if not exists cpf         text check (cpf is null or cpf ~ '^[0-9]{11}$'),
  add column if not exists plano       text,
  add column if not exists observacoes text;

-- ---------------------------------------------------------------------
-- Fluxo de caixa
-- ---------------------------------------------------------------------
create table if not exists public.categorias (
  id     uuid primary key default gen_random_uuid(),
  tipo   text not null check (tipo in ('entrada','saida')),
  nome   text not null,
  ordem  int  not null default 100,
  ativo  boolean not null default true,
  unique (tipo, nome)
);

insert into public.categorias (tipo, nome, ordem) values
  ('entrada','Consultas',1), ('entrada','Retornos',2), ('entrada','Procedimentos',3), ('entrada','Outras receitas',9),
  ('saida','Aluguel',1), ('saida','Condomínio',2), ('saida','Energia elétrica',3), ('saida','Água',4),
  ('saida','Internet e telefone',5), ('saida','Salários e encargos',6), ('saida','Pró-labore',7),
  ('saida','Impostos (DAS)',8), ('saida','Contabilidade',9), ('saida','Material de consumo',10),
  ('saida','Material de escritório',11), ('saida','Equipamentos',12), ('saida','Manutenção',13),
  ('saida','Marketing',14), ('saida','Tarifas bancárias e maquininha',15), ('saida','Anuidades e taxas (CRM)',16),
  ('saida','Seguros',17), ('saida','Sistemas e assinaturas',18), ('saida','Outras despesas',99)
on conflict (tipo, nome) do nothing;

create table if not exists public.lancamentos (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null check (tipo in ('entrada','saida')),
  data            date not null,                         -- data do recebimento/pagamento (ou prevista)
  valor           numeric(12,2) not null check (valor > 0),
  categoria_id    uuid references public.categorias(id) on delete set null,
  descricao       text not null,
  forma_pagamento text,
  situacao        text not null default 'pago' check (situacao in ('pago','pendente')),
  responsavel_id  uuid references public.responsaveis(id) on delete set null,
  nota_id         uuid unique references public.notas(id) on delete set null,
  observacoes     text,
  criado_por      text default (auth.jwt() ->> 'email'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists lanc_data_idx on public.lancamentos(data);

alter table public.categorias  enable row level security;
alter table public.lancamentos enable row level security;
drop policy if exists cat_tudo on public.categorias;
create policy cat_tudo on public.categorias for all to authenticated using (public.autorizado()) with check (public.autorizado());
drop policy if exists l_tudo on public.lancamentos;
create policy l_tudo on public.lancamentos for all to authenticated using (public.autorizado()) with check (public.autorizado());

-- ---------------------------------------------------------------------
-- Sessão do Emissor Nacional (busca do nome pelo CPF). Só o servidor lê.
-- ---------------------------------------------------------------------
create table if not exists public.emissor_sessao (
  id            int primary key default 1 check (id = 1),
  cookies       text,
  atualizado_em timestamptz,
  erro          text,
  erro_em       timestamptz
);
insert into public.emissor_sessao (id) values (1) on conflict do nothing;
alter table public.emissor_sessao enable row level security;
revoke all on public.emissor_sessao from authenticated, anon;

-- Certificado para a busca do nome pelo CPF (chave privada cifrada). Só o servidor lê.
create table if not exists public.emissor_cert (
  id            int primary key default 1 check (id = 1),
  cert_pem      text,
  key_cifrada   text,
  titular       text,
  validade      date,
  atualizado_em timestamptz
);
alter table public.emissor_cert enable row level security;
revoke all on public.emissor_cert from authenticated, anon;

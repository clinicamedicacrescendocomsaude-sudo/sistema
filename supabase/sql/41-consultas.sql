-- =====================================================================
-- Consultório · migração 41: consultas, perfil do cadastro e tabela de preços
-- Cada consulta é um lançamento de receita com os campos abaixo preenchidos.
-- Pode rodar de novo sem problema.
-- =====================================================================
alter table public.lancamentos add column if not exists consulta_tipo text;        -- primeira, puericultura, retorno
alter table public.lancamentos add column if not exists consulta_hora time;
alter table public.lancamentos add column if not exists atendimento text;          -- particular, cartao_serra
alter table public.lancamentos add column if not exists tomador_id uuid references public.clientes on delete set null; -- quem recebe a nota
alter table public.lancamentos drop constraint if exists lanc_consulta_tipo_ck;
alter table public.lancamentos add constraint lanc_consulta_tipo_ck check (consulta_tipo is null or consulta_tipo in ('primeira','puericultura','retorno'));
create index if not exists lanc_consulta_idx on public.lancamentos (cliente_id, data) where consulta_tipo is not null;

alter table public.clientes add column if not exists perfil text;                  -- paciente, responsavel
alter table public.clientes add column if not exists atendimento text;             -- particular, cartao_serra
alter table public.clientes add column if not exists carteirinha text;
alter table public.clientes add column if not exists responsaveis_extra jsonb not null default '[]';
update public.clientes set perfil = case when representante_id is not null then 'paciente' else 'responsavel' end where perfil is null;

-- configuração do consultório (tabela de preços, prazo do retorno)
alter table public.escritorio add column if not exists config jsonb not null default '{}';
update public.escritorio set config = jsonb_build_object('prazo_retorno', 30, 'precos', jsonb_build_object('particular', '{}'::jsonb, 'cartao_serra', '{}'::jsonb))
 where config = '{}'::jsonb;
drop policy if exists escritorio_alterar on public.escritorio;
create policy escritorio_alterar on public.escritorio for update using (public.eh_dono()) with check (public.eh_dono());

select (select count(*) from public.clientes where perfil = 'paciente') as pacientes,
       (select count(*) from public.clientes where perfil = 'responsavel') as responsaveis,
       (select config from public.escritorio) as config;

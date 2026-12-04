-- =====================================================================
-- Consultório · migração 40 (depois do schema e das migrações 01 a 39 do Finanças B&B)
-- 1) importação das notas emitidas no portal; 2) titular do consultório;
-- 3) dados do sistema anterior (clientes, pacientes, categorias e lançamentos).
-- Pode rodar de novo sem duplicar nada.
-- =====================================================================

-- 1) importação de notas do Ambiente Nacional (botão "Buscar notas do portal")
create table if not exists public.nfse_importacoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.dono_id() references auth.users on delete cascade,
  ambiente text not null,
  status text not null default 'solicitada',      -- solicitada, enviada, concluida, erro
  erro text,
  resultado jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.nfse_importacoes enable row level security;
drop policy if exists nfse_imp_ver on public.nfse_importacoes;
create policy nfse_imp_ver on public.nfse_importacoes for select using (user_id = public.dono_id() and auth.uid() = public.dono_id());
alter table public.nfse_emissoes add column if not exists origem text;   -- 'importada' quando veio do portal

-- colunas usadas pelo sistema e criadas no Finanças B&B fora dos arquivos de migração
alter table public.lancamentos add column if not exists forma_pagamento text;
alter table public.lancamentos add column if not exists declarado boolean not null default false;
alter table public.lancamentos add column if not exists nf_emitida boolean not null default false;
alter table public.lancamentos add column if not exists nf_numero text;
alter table public.lancamentos add column if not exists numero_contrato text;
alter table public.clientes add column if not exists monitorar_djen boolean not null default false;

-- 2) titular: a conta do e-mail do consultório
insert into public.escritorio (dono_id, nome)
select id, 'Consultório Dra. Dalila Soares' from auth.users where lower(email) = 'clinicamedicacrescendocomsaude@gmail.com'
on conflict (id) do update set dono_id = excluded.dono_id, nome = excluded.nome;

-- usuários do sistema anterior (não titulares) viram usuários com acesso ao cadastro
do $$ begin
  if to_regclass('public.antigo_usuarios_autorizados') is not null then
    insert into public.membros (nome, email, ativo, permissoes)
    select coalesce(nullif(a.nome,''), a.email), lower(a.email), true, '{"clientes":{"ver":true,"editar":true}}'::jsonb
      from public.antigo_usuarios_autorizados a
     where not a.titular and not exists (select 1 from public.membros m where lower(m.email) = lower(a.email));
  end if;
end $$;

-- 3) dados do sistema anterior
alter table public.clientes add column if not exists antigo_id uuid;
alter table public.lancamentos add column if not exists antigo_id uuid;
alter table public.categorias add column if not exists antigo_id uuid;
do $$
declare dono uuid := public.dono_id();
begin
  if dono is null then raise exception 'Titular não encontrado: a conta clinicamedicacrescendocomsaude@gmail.com precisa existir.'; end if;

  -- categorias padrão do consultório
  insert into public.categorias (user_id, escopo, tipo, nome)
  select dono, 'escritorio', x.tipo, x.nome from (values
    ('receita','Consultas'),('receita','Retornos'),('receita','Procedimentos'),('receita','Outras receitas'),
    ('despesa','Aluguel'),('despesa','Condomínio'),('despesa','Energia elétrica'),('despesa','Água'),('despesa','Internet e telefone'),
    ('despesa','Salários e encargos'),('despesa','Pró-labore'),('despesa','Impostos (DAS)'),('despesa','Contabilidade'),
    ('despesa','Material de consumo'),('despesa','Material de escritório'),('despesa','Equipamentos'),('despesa','Manutenção'),
    ('despesa','Marketing'),('despesa','Tarifas bancárias e maquininha'),('despesa','Anuidades e taxas (CRM)'),('despesa','Seguros'),
    ('despesa','Sistemas e assinaturas'),('despesa','Outras despesas')) x(tipo, nome)
  where not exists (select 1 from public.categorias c where c.escopo = 'escritorio' and c.tipo = x.tipo and lower(c.nome) = lower(x.nome));

  if to_regclass('public.antigo_categorias') is not null then
    insert into public.categorias (user_id, escopo, tipo, nome, antigo_id)
    select dono, 'escritorio', case a.tipo when 'entrada' then 'receita' else 'despesa' end, a.nome, a.id
      from public.antigo_categorias a
     where not exists (select 1 from public.categorias c where c.escopo = 'escritorio' and c.tipo = case a.tipo when 'entrada' then 'receita' else 'despesa' end and lower(c.nome) = lower(a.nome));
    update public.categorias c set antigo_id = a.id from public.antigo_categorias a
     where c.antigo_id is null and c.escopo = 'escritorio' and c.tipo = case a.tipo when 'entrada' then 'receita' else 'despesa' end and lower(c.nome) = lower(a.nome);
  end if;

  -- responsáveis -> clientes (CPF no formato 000.000.000-00)
  if to_regclass('public.antigo_responsaveis') is not null then
    execute $q$
    insert into public.clientes (user_id, tipo, nome, documento, telefone, email, endereco, obs, ativo, genero, apelido, rg, orgao_rg, estado_civil, profissao,
                                 telefones_extra, email2, tipo_logradouro, logradouro, numero, complemento, bairro, cidade, uf, cep, nascimento, origem_cliente, indicado_por, antigo_id, created_at)
    select $1, 'PF', r.nome, regexp_replace(r.cpf, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4'), r.telefone, r.email, r.endereco, r.observacoes, coalesce(r.ativo, true),
           r.genero, r.apelido, r.rg, r.orgao_rg, r.estado_civil, r.profissao, coalesce(r.telefones_extra, '[]'::jsonb), r.email2, r.tipo_logradouro,
           r.logradouro, r.numero, r.complemento, r.bairro, r.cidade, r.uf, r.cep, r.data_nascimento, r.origem, r.indicado_por, r.id, r.criado_em
      from public.antigo_responsaveis r
     where not exists (select 1 from public.clientes c where c.antigo_id = r.id)
       and not exists (select 1 from public.clientes c where regexp_replace(coalesce(c.documento,''), '\D', '', 'g') = r.cpf)
    $q$ using dono;
  end if;

  -- pacientes -> clientes representados pelo responsável
  if to_regclass('public.antigo_pacientes') is not null then
    insert into public.clientes (user_id, tipo, nome, nascimento, genero, documento, representante_id, representante_qualidade, obs, ativo, antigo_id, created_at)
    select dono, 'PF', p.nome, p.data_nascimento, p.sexo, regexp_replace(p.cpf, '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4'), c.id,
           case lower(coalesce(p.parentesco,'')) when 'mãe' then 'sua mãe' when 'mae' then 'sua mãe' when 'pai' then 'seu pai' else null end,
           nullif(concat_ws(' · ', nullif(p.plano,'') , nullif(p.observacoes,'')), ''), true, p.id, p.criado_em
      from public.antigo_pacientes p join public.clientes c on c.antigo_id = p.responsavel_id
     where not exists (select 1 from public.clientes x where x.antigo_id = p.id);
  end if;

  -- lançamentos do caixa
  if to_regclass('public.antigo_lancamentos') is not null then
    insert into public.lancamentos (user_id, escopo, tipo, descricao, valor, data, vencimento, pago, data_pagamento, categoria_id, cliente_id, forma_pagamento, obs,
                                    declarado, nf_emitida, nf_numero, antigo_id, created_at)
    select dono, 'escritorio', case l.tipo when 'entrada' then 'receita' else 'despesa' end, l.descricao, l.valor, l.data, l.data,
           l.situacao = 'pago', case when l.situacao = 'pago' then l.data end,
           (select c.id from public.categorias c where c.antigo_id = l.categoria_id limit 1),
           (select c.id from public.clientes c where c.antigo_id = l.responsavel_id limit 1),
           l.forma_pagamento, l.observacoes,
           l.tipo = 'entrada', n.numero is not null and n.ambiente = 'producao', case when n.ambiente = 'producao' then n.numero end,
           l.id, l.created_at
      from public.antigo_lancamentos l left join public.antigo_notas n on n.id = l.nota_id
     where not exists (select 1 from public.lancamentos x where x.antigo_id = l.id);
  end if;
end $$;

select (select nome from public.escritorio) as titular,
       (select count(*) from public.clientes) as clientes,
       (select count(*) from public.clientes where representante_id is not null) as pacientes,
       (select count(*) from public.lancamentos) as lancamentos,
       (select count(*) from public.categorias) as categorias;

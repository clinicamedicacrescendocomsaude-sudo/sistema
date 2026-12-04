-- =====================================================================
-- Migração 03 · cadastro do cliente no mesmo modelo do sistema do escritório
-- Rode uma vez no SQL Editor (pode rodar de novo sem problema).
-- =====================================================================
alter table public.responsaveis
  add column if not exists genero          text check (genero in ('F','M')),
  add column if not exists apelido         text,
  add column if not exists rg              text,
  add column if not exists orgao_rg        text,
  add column if not exists estado_civil    text,
  add column if not exists profissao       text,
  add column if not exists telefones_extra jsonb not null default '[]',
  add column if not exists email2          text,
  add column if not exists tipo_logradouro text,
  add column if not exists indicado_por    text,
  add column if not exists ativo           boolean not null default true;

-- o "outro telefone" da versão anterior passa para a lista de telefones
update public.responsaveis
   set telefones_extra = jsonb_build_array(jsonb_build_object('tel', telefone2, 'desc', ''))
 where coalesce(telefone2,'') <> '' and telefones_extra = '[]'::jsonb;

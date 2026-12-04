-- Consultório · migração 42: tipo de consulta "cortesia" (sem custo e sem nota)
alter table public.lancamentos drop constraint if exists lanc_consulta_tipo_ck;
alter table public.lancamentos add constraint lanc_consulta_tipo_ck check (consulta_tipo is null or consulta_tipo in ('primeira','puericultura','retorno','cortesia'));
select 'ok' as cortesia;

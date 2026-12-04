-- =====================================================================
-- Consultório · passo 0: guarda as tabelas do sistema anterior com o prefixo antigo_
-- (nada é apagado). Roda uma vez, antes da estrutura nova.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['responsaveis','pacientes','notas','lancamentos','categorias','configuracoes','usuarios_autorizados'] loop
    if to_regclass('public.'||t) is not null and to_regclass('public.antigo_'||t) is null
       and not exists (select 1 from information_schema.columns where table_schema='public' and table_name=t and column_name='escopo')
       and not (t='lancamentos' and exists (select 1 from information_schema.columns where table_schema='public' and table_name='lancamentos' and column_name='user_id')) then
      execute format('alter table public.%I rename to %I', t, 'antigo_'||t);
    end if;
  end loop;
end $$;

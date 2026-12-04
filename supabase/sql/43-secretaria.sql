-- =====================================================================
-- Consultório · migração 43: usuária secretária
-- Permissão "consultas.registrar": vê o financeiro do consultório, registra
-- consultas e emite nota; consulta de dia anterior só a titular altera.
-- Pode rodar de novo sem problema.
-- =====================================================================
create or replace function public.hoje_br() returns date
language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.secretaria() returns boolean
language sql stable security definer set search_path = public as $$
  select not public.eh_dono() and public.pode('consultas','registrar')
$$;

-- lançamentos do consultório
drop policy if exists sec_ver on public.lancamentos;
create policy sec_ver on public.lancamentos for select
  using (user_id = public.dono_id() and escopo = 'escritorio' and public.secretaria());
drop policy if exists sec_inserir on public.lancamentos;
create policy sec_inserir on public.lancamentos for insert
  with check (user_id = public.dono_id() and escopo = 'escritorio' and consulta_tipo is not null and public.secretaria() and data >= public.hoje_br());
drop policy if exists sec_alterar on public.lancamentos;
create policy sec_alterar on public.lancamentos for update
  using (user_id = public.dono_id() and consulta_tipo is not null and public.secretaria() and data >= public.hoje_br())
  with check (user_id = public.dono_id() and escopo = 'escritorio' and consulta_tipo is not null and data >= public.hoje_br());
drop policy if exists sec_excluir on public.lancamentos;
create policy sec_excluir on public.lancamentos for delete
  using (user_id = public.dono_id() and consulta_tipo is not null and public.secretaria() and data >= public.hoje_br() and not nf_emitida);

-- categorias e notas emitidas: só leitura
drop policy if exists sec_ver_cat on public.categorias;
create policy sec_ver_cat on public.categorias for select using (user_id = public.dono_id() and public.secretaria());
drop policy if exists sec_ver_nfse on public.nfse_emissoes;
create policy sec_ver_nfse on public.nfse_emissoes for select using (user_id = public.dono_id() and public.secretaria());

select 'ok' as secretaria;

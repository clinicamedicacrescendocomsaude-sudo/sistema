-- secretária: autorização temporária da titular para lançar consultas de dias anteriores
-- (membros.permissoes.consultas.retro_ate = data/hora em que a autorização acaba)
create or replace function public.retro_liberada() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (m.permissoes->'consultas'->>'retro_ate')::timestamptz > now()
    from public.membros m where m.user_id = auth.uid() and m.ativo limit 1), false)
$$;
drop policy if exists sec_inserir on public.lancamentos;
create policy sec_inserir on public.lancamentos for insert
  with check (user_id = public.dono_id() and escopo = 'escritorio' and consulta_tipo is not null and public.secretaria() and (data >= public.hoje_br() or public.retro_liberada()));
drop policy if exists sec_alterar on public.lancamentos;
create policy sec_alterar on public.lancamentos for update
  using (user_id = public.dono_id() and consulta_tipo is not null and public.secretaria() and (data >= public.hoje_br() or public.retro_liberada()))
  with check (user_id = public.dono_id() and escopo = 'escritorio' and consulta_tipo is not null and (data >= public.hoje_br() or public.retro_liberada()));
drop policy if exists sec_excluir on public.lancamentos;
create policy sec_excluir on public.lancamentos for delete
  using (user_id = public.dono_id() and consulta_tipo is not null and public.secretaria() and (data >= public.hoje_br() or public.retro_liberada()) and not nf_emitida);

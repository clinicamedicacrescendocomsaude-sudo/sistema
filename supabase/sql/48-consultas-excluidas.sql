-- consulta excluída pela secretária: só com motivo, e fica registrada para a titular (fora dos totais)
create table if not exists public.consultas_excluidas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.dono_id(),
  lancamento_id uuid,
  data date, paciente text, tipo text, atendimento text, valor numeric, forma_pagamento text,
  motivo text not null,
  excluida_por uuid default auth.uid(), excluida_por_nome text,
  excluida_em timestamptz not null default now(),
  dados jsonb
);
alter table public.consultas_excluidas enable row level security;
drop policy if exists exc_titular on public.consultas_excluidas;
create policy exc_titular on public.consultas_excluidas for select using (public.eh_dono());

create or replace function public.excluir_consulta(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare l public.lancamentos; v_nome text;
begin
  if not public.secretaria() then raise exception 'Acesso negado'; end if;
  if length(trim(coalesce(p_motivo,''))) < 5 then raise exception 'Informe o motivo da exclusão.'; end if;
  select * into l from public.lancamentos where id = p_id and user_id = public.dono_id() and consulta_tipo is not null;
  if not found then raise exception 'Consulta não encontrada.'; end if;
  if l.data < public.hoje_br() and not public.retro_liberada() then raise exception 'Acesso negado: Consulta com data anterior a hoje'; end if;
  if l.nf_emitida or exists (select 1 from public.nfse_emissoes e where e.lancamento_id = l.id
      and e.status in ('solicitada','enviada','emitida') and coalesce(e.cancel_status,'') <> 'cancelada') then
    raise exception 'Acesso negado: consulta com nota fiscal emitida'; end if;
  select nome into v_nome from public.membros where user_id = auth.uid() limit 1;
  insert into public.consultas_excluidas (user_id, lancamento_id, data, paciente, tipo, atendimento, valor, forma_pagamento, motivo, excluida_por, excluida_por_nome, dados)
  values (public.dono_id(), l.id, l.data, (select nome from public.clientes where id = l.cliente_id), l.consulta_tipo, l.atendimento, l.valor, l.forma_pagamento,
          trim(p_motivo), auth.uid(), v_nome, to_jsonb(l));
  delete from public.lancamentos where id = l.id;
end $$;
revoke all on function public.excluir_consulta(uuid, text) from public, anon;
grant execute on function public.excluir_consulta(uuid, text) to authenticated;

-- a secretária não exclui mais direto: só pela função acima, com motivo
drop policy if exists sec_excluir on public.lancamentos;

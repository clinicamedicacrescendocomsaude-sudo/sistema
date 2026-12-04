-- secretária: consulta com nota fiscal emitida (ou em emissão) não pode ser excluída nem ter a nota desfeita, mesmo sendo do dia
create or replace function public.trava_nota_secretaria() returns trigger language plpgsql security definer set search_path = public as $$
declare tem_nota boolean;
begin
  -- titular e servidor (robô, função) passam direto
  if auth.uid() is null or auth.uid() = public.dono_id() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  tem_nota := old.nf_emitida or exists (select 1 from public.nfse_emissoes e where e.lancamento_id = old.id
    and e.status in ('solicitada','enviada','emitida') and coalesce(e.cancel_status,'') <> 'cancelada');
  if tg_op = 'DELETE' and tem_nota then
    raise exception 'Acesso negado: consulta com nota fiscal emitida';
  end if;
  if tg_op = 'UPDATE' and tem_nota and (new.nf_emitida is distinct from old.nf_emitida or new.nf_numero is distinct from old.nf_numero
      or new.valor is distinct from old.valor or new.cliente_id is distinct from old.cliente_id or new.tomador_id is distinct from old.tomador_id
      or new.data is distinct from old.data or new.declarado is distinct from old.declarado) then
    raise exception 'Acesso negado: consulta com nota fiscal emitida';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists trava_nota_secretaria on public.lancamentos;
create trigger trava_nota_secretaria before update or delete on public.lancamentos for each row execute function public.trava_nota_secretaria();

-- data e hora da emissão da nota fiscal
alter table public.nfse_emissoes add column if not exists emitida_em timestamptz;
alter table public.lancamentos add column if not exists nf_emitida_em timestamptz;

-- hora oficial da nota: dhProc do XML da NFS-e (quando houver)
create or replace function public.nfse_dhproc(x text) returns timestamptz language plpgsql immutable as $$
begin
  return substring(x from '<dhProc>([^<]+)</dhProc>')::timestamptz;
exception when others then return null;
end $$;

create or replace function public.marca_emissao_nfse() returns trigger language plpgsql as $$
begin
  if new.status = 'emitida' and new.emitida_em is null then
    new.emitida_em := coalesce(public.nfse_dhproc(new.nfse_xml), now());
  end if;
  return new;
end $$;
drop trigger if exists marca_emissao_nfse on public.nfse_emissoes;
create trigger marca_emissao_nfse before insert or update on public.nfse_emissoes for each row execute function public.marca_emissao_nfse();

-- na consulta: grava quando a nota passa a constar como emitida; ninguém altera depois pela tela
create or replace function public.marca_emissao_consulta() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(new.nf_emitida,false) then
    new.nf_emitida_em := null;
  elsif tg_op = 'INSERT' or not coalesce(old.nf_emitida,false) or new.nf_numero is distinct from old.nf_numero then
    new.nf_emitida_em := coalesce((select e.emitida_em from public.nfse_emissoes e where e.lancamento_id = new.id and e.status = 'emitida'
      and coalesce(e.cancel_status,'') <> 'cancelada' order by e.created_at desc limit 1), now());
  else
    new.nf_emitida_em := old.nf_emitida_em;
  end if;
  return new;
end $$;
drop trigger if exists marca_emissao_consulta on public.lancamentos;
create trigger marca_emissao_consulta before insert or update on public.lancamentos for each row execute function public.marca_emissao_consulta();

-- notas que já existem
update public.nfse_emissoes set emitida_em = coalesce(public.nfse_dhproc(nfse_xml), updated_at) where status = 'emitida' and emitida_em is null;
update public.lancamentos l set nf_emitida_em = coalesce((select e.emitida_em from public.nfse_emissoes e where e.lancamento_id = l.id and e.status = 'emitida'
  and coalesce(e.cancel_status,'') <> 'cancelada' order by e.created_at desc limit 1), l.created_at)
  where l.nf_emitida and l.nf_emitida_em is null;

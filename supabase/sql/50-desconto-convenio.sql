-- desconto por outro convênio: convênio, carteirinha e valor do desconto ficam na consulta
alter table public.lancamentos add column if not exists convenio text;
alter table public.lancamentos add column if not exists convenio_carteirinha text;
alter table public.lancamentos add column if not exists desconto numeric(10,2);

-- secretária: desconto só com convênio e carteirinha, e no máximo R$ 50,00
create or replace function public.confere_desconto_convenio() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or auth.uid() = public.dono_id() then return new; end if;
  if coalesce(new.desconto,0) > 0 then
    if coalesce(trim(new.convenio),'') = '' then raise exception 'Informe o convênio do paciente.'; end if;
    if coalesce(new.convenio_carteirinha,'') !~ '^[0-9]{6,20}$' then raise exception 'Número da carteirinha inválido.'; end if;
    if new.desconto > 50 then raise exception 'O desconto por convênio é de no máximo R$ 50,00.'; end if;
  else
    new.desconto := null; new.convenio := null; new.convenio_carteirinha := null;
  end if;
  return new;
end $$;
drop trigger if exists confere_desconto_convenio on public.lancamentos;
create trigger confere_desconto_convenio before insert or update on public.lancamentos for each row execute function public.confere_desconto_convenio();

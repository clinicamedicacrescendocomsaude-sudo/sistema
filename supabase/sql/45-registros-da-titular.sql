-- tudo do consultório pertence à titular, mesmo quando a secretária cria (consulta, paciente, responsável)
create or replace function public.forca_dono() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.dono_id() is not null then new.user_id := public.dono_id(); end if;
  return new;
end $$;
drop trigger if exists forca_dono on public.lancamentos;
create trigger forca_dono before insert on public.lancamentos for each row execute function public.forca_dono();
drop trigger if exists forca_dono on public.clientes;
create trigger forca_dono before insert on public.clientes for each row execute function public.forca_dono();
update public.lancamentos set user_id = public.dono_id() where user_id <> public.dono_id();
update public.clientes set user_id = public.dono_id() where user_id <> public.dono_id();

-- a titular pode apagar registros da lista de consultas excluídas pela secretária
drop policy if exists exc_titular_apaga on public.consultas_excluidas;
create policy exc_titular_apaga on public.consultas_excluidas for delete using (public.eh_dono());

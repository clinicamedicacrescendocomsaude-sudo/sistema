-- uma única nota válida por consulta, e nunca duas emissões em curso ao mesmo tempo
create unique index if not exists nfse_uma_por_consulta on nfse_emissoes (lancamento_id) where status in ('solicitada','enviada');
create unique index if not exists nfse_uma_valida_por_consulta on nfse_emissoes (lancamento_id) where status = 'emitida' and coalesce(cancel_status,'') <> 'cancelada';

/* ---------- NOTAS FISCAIS ---------- */
// Reúne as notas emitidas (pelo sistema ou informadas à mão) e as receitas que ainda esperam nota.
const NF_PADRAO = { preset:'mes', de:'', ate:'', sit:'todas', origem:'', clis:[], procs:[], cats:[], nat:'', vmin:'', vmax:'', busca:'', ordem:'data_desc' };
const NF = JSON.parse(JSON.stringify(NF_PADRAO));
FILTROS.notas = NF; VIEW_DO.notas = 'notasPintar';   // usa os mesmos componentes de filtro dos relatórios
let nfEmis = []; // emissões feitas pelo sistema (tabela nfse_emissoes)

VIEWS.notas = async () => {
  $('#view').innerHTML = '<div class="card empty">Carregando notas...</div>';
  const { data } = await sb.from('nfse_emissoes').select('*').eq('status','emitida').order('created_at',{ascending:false});
  nfEmis = data || [];
  if(S.view==='notas') pintarNotas();
};
VIEWS.notasPintar = () => pintarNotas();

function linhasNotas(){
  const emisDe = id => nfEmis.find(e=>e.lancamento_id===id);
  const R = lancE().filter(l=>l.tipo==='receita' && l.escopo==='escritorio');
  const linhas = [];
  R.forEach(l=>{
    const e = emisDe(l.id), canc = e && e.cancel_status==='cancelada';
    if(l.nf_emitida || e){
      linhas.push({ l, e, sit: canc?'cancelada':'emitida', numero: (e&&e.numero) || l.nf_numero || '',
        origem: e ? (e.ambiente==='restrita'?'teste':'sistema') : 'fora',
        data: e ? (e.created_at||'').slice(0,10) : (l.data_pagamento||l.data) });
      if(canc && nfPendente(l)) linhas.push({ l, sit:'pendente', numero:'', origem:'', data: l.data_pagamento||l.data });
    } else if(nfPendente(l)){
      linhas.push({ l, sit:'pendente', numero:'', origem:'', data: l.data_pagamento||l.data });
    }
  });
  return linhas;
}

// aplica todos os filtros, menos a situação (os totais do topo mostram cada situação)
function notasFiltradas(){
  const [de, ate] = periodoPreset(NF.preset, NF); NF.de = de; NF.ate = ate;
  const b = NF.busca.trim().toLowerCase();
  return linhasNotas().filter(x => {
    const l = x.l;
    if(!x.data || x.data < de || x.data > ate) return false;
    if(NF.origem && x.origem !== NF.origem) return false;
    if(NF.clis.length && !NF.clis.includes(l.cliente_id||'∅')) return false;
    if(NF.procs.length && !NF.procs.includes(l.processo_id||'∅')) return false;
    if(NF.cats.length && !NF.cats.includes(l.categoria_id||'∅')) return false;
    if(NF.nat && (NF.nat==='∅' ? !!l.natureza_honorario : l.natureza_honorario!==NF.nat)) return false;
    if(NF.vmin!=='' && Number(l.valor) < Number(NF.vmin)) return false;
    if(NF.vmax!=='' && Number(l.valor) > Number(NF.vmax)) return false;
    if(b && !(String(x.numero)+' '+nomeCli(l.cliente_id)+' '+(l.descricao||'')+' '+(l.obs||'')+' '+(byId(S.processos,l.processo_id)?.numero||'')).toLowerCase().includes(b)) return false;
    return true;
  });
}
function ordenarNotas(L){
  const o = NF.ordem, num = x => Number(String(x.numero).replace(/\D/g,''))||0;
  return L.sort((a,c)=> o==='valor' ? Number(c.l.valor)-Number(a.l.valor)
    : o==='numero' ? (a.sit==='pendente')-(c.sit==='pendente') || num(c)-num(a)
    : o==='cliente' ? nomeCli(a.l.cliente_id).localeCompare(nomeCli(c.l.cliente_id),'pt-BR')
    : o==='data' ? (a.data||'').localeCompare(c.data||'')
    : (c.data||'').localeCompare(a.data||'') || num(c)-num(a));
}
function nFiltrosNotas(){ let n=0;
  ['origem','nat','vmin','vmax','busca'].forEach(k=>{ if(NF[k]!==NF_PADRAO[k]) n++; });
  ['clis','procs','cats'].forEach(k=>{ if(NF[k].length) n++; });
  if(NF.preset!==NF_PADRAO.preset) n++; return n; }
window.notasLimpar = () => { Object.assign(NF, JSON.parse(JSON.stringify(NF_PADRAO))); render(); };

// data e hora da emissão (horário de Brasília)
const fdh = ts => { if(!ts) return ''; const d=new Date(ts); if(isNaN(d)) return '';
  return d.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(',',' às'); };
const emissaoDe = x => x.sit==='pendente' ? '' : fdh((x.e&&x.e.emitida_em) || x.l.nf_emitida_em);
const NF_SIT = {emitida:'Emitida', pendente:'Pendente', cancelada:'Cancelada'};
const NF_ORIG = {sistema:'Emitida pelo sistema', fora:'Emitida fora do sistema', teste:'Nota de teste'};

function pintarNotas(){
  const todas = notasFiltradas();
  const L = ordenarNotas(todas.filter(x => NF.sit==='todas' || x.sit===NF.sit));
  const soma = s => todas.filter(x=>x.sit===s).reduce((t,x)=>t+Number(x.l.valor),0);
  const qtd = s => todas.filter(x=>x.sit===s).length;
  const temCanc = qtd('cancelada')>0 || NF.sit==='cancelada';
  const perTxt = `de ${fdata(NF.de)} a ${fdata(NF.ate)}`;
  const sel = (k,opts,vazio) => `<select onchange="relSet('${k}',this.value,'notas')">${vazio?`<option value="">${vazio}</option>`:''}${opts.map(([v,t])=>`<option value="${v}" ${NF[k]===v?'selected':''}>${t}</option>`).join('')}</select>`;
  const clisOpt = S.clientes.map(c=>[c.id,nomeCliExib(c)]).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR')).concat([['∅','Sem cliente']]);
  const procsOpt = S.processos.map(p=>[p.id,(p.numero||'sem número')+' · '+nomeCli(p.cliente_id)]).sort((a,b)=>a[1].localeCompare(b[1])).concat([['∅','Sem processo']]);
  const catsOpt = S.categorias.filter(c=>c.escopo==='escritorio' && c.tipo==='receita').sort(porNome).map(c=>[c.id,c.nome]).concat([['∅','Sem categoria']]);
  const segSit = (v,t) => `<button class="${NF.sit===v?'on':''}" onclick="NF.sit='${v}';pintarNotas()">${t}</button>`;
  const pill = x => x.sit==='emitida' ? '<span class="pill ok">Emitida</span>' : x.sit==='cancelada' ? '<span class="pill late">Cancelada</span>' : '<span class="pill" style="background:#fff4e0;color:#9a5b00">Pendente</span>';
  const acoes = x => {
    const l = x.l, bts = [];
    if(x.e && x.e.nfse_xml) bts.push(`<button class="btn sm" onclick="baixarDanfse('${l.id}')">Baixar NF</button>`);
    else if(x.origem==='fora') bts.push(`<span class="muted" style="font-size:11px;margin-right:4px" title="Nota emitida no portal do governo. Use o botão Buscar notas do portal para trazer o arquivo dela.">sem arquivo</span>`);
    if(x.sit==='pendente' && (ehDono()||pode('consultas','registrar'))) bts.push(`<button class="btn sm pri" onclick="emitirNfse('${l.id}')">Emitir</button>`);
    if(x.sit==='emitida' && x.e && x.e.status==='emitida' && ehDono()){
      if(['solicitado','enviado'].includes(x.e.cancel_status)) bts.push(`<span class="muted" style="font-size:11px;margin-right:4px">cancelando...</span>`);
      else bts.push(`<button class="btn sm danger" onclick="cancelarNfse('${l.id}')">Cancelar nota</button>`);
    }
    bts.push(`<button class="btn sm" onclick="formLanc('${l.id}')">${l.consulta_tipo?'Consulta':'Lançamento'}</button>`);
    return bts.join(' ');
  };
  const origem = x => x.origem==='teste' ? ' <span class="pill neu" title="Nota de teste do governo, sem valor">teste</span>'
    : x.origem==='fora' ? ' <span class="muted" style="font-size:11px" title="Número informado no lançamento; a nota foi emitida fora do sistema">emitida fora</span>' : '';

  const filtros = caixaFiltros('notas', `<div class="card no-print" style="margin-bottom:14px">
    <div class="filters" style="margin-bottom:8px">
      ${sel('preset',[['mes','Mês selecionado'],['mesant','Mês anterior'],['tri','Trimestre'],['sem','Semestre'],['ano','Ano'],['12m','Últimos 12 meses'],['tudo','Todo o período'],['pers','Personalizado']].filter(([v])=>verTotais()||['mes','mesant','pers'].includes(v)))}
      <input type="date" value="${NF.de}" onchange="relSet('de',this.value,'notas')" title="De"> <span class="muted">a</span> <input type="date" value="${NF.ate}" onchange="relSet('ate',this.value,'notas')" title="Até">
      ${sel('origem',Object.entries(NF_ORIG),'Qualquer origem')}
    </div>
    <div class="filters" style="margin-bottom:8px">
      ${multiSel('clis','Pacientes / tomadores',clisOpt,'notas')}
      
      <span class="muted">Valor de</span><input type="number" step="0.01" min="0" data-fid="vmin-notas" value="${NF.vmin}" placeholder="mín." style="width:95px" onchange="relSet('vmin',this.value,'notas')"><span class="muted">a</span><input type="number" step="0.01" min="0" data-fid="vmax-notas" value="${NF.vmax}" placeholder="máx." style="width:95px" onchange="relSet('vmax',this.value,'notas')">
    </div>
    <div class="filters" style="margin-bottom:0">
      <span class="muted">Ordenar</span>${sel('ordem',[['data_desc','Mais recentes primeiro'],['data','Mais antigas primeiro'],['numero','Nº da nota'],['valor','Maior valor'],['cliente','Paciente (A-Z)']])}
      <span class="grow"></span>
      <button class="btn" onclick="notasLimpar()">Limpar filtros</button>
      ${ehDono()||pode('consultas','exportar')?'<button class="btn" onclick="exportarNotas()">Exportar Excel</button>':''}
      <button class="btn" onclick="window.print()">PDF / imprimir</button>
    </div></div>`, nFiltrosNotas());

  $('#view').innerHTML = filtros + `
  <div class="filters">
    <div class="seg">${segSit('todas','Todas')}${segSit('emitida','Emitidas')}${segSit('pendente','Pendentes')}${temCanc?segSit('cancelada','Canceladas'):''}</div>
    <input id="nfBusca" data-fid="busca-notas" placeholder="Buscar nº da nota, cliente ou descrição..." style="min-width:300px" value="${esc(NF.busca)}" oninput="FILTROS.notas.busca=this.value;relAtualizar('notas')">
    <span class="grow"></span>${ehDono()?'<button class="btn no-print" onclick="importarNotas()" title="Traz do Ambiente Nacional as notas emitidas no portal do governo e liga cada uma ao lançamento com o mesmo número">Buscar notas do portal</button>':''}
  </div>
  ${verTotais()?`<div class="grid g3" style="margin-bottom:14px">
    <div class="card kpi"><div class="lbl">Notas emitidas</div><div class="val">${brl(soma('emitida'))}</div><div class="sub">${qtd('emitida')} nota(s) · ${perTxt}</div></div>
    <div class="card kpi"><div class="lbl">Recebido sem nota</div><div class="val ${qtd('pendente')?'neg':''}">${brl(soma('pendente'))}</div><div class="sub">${qtd('pendente')} receita(s) declarada(s) aguardando nota</div></div>
    ${temCanc?`<div class="card kpi"><div class="lbl">Canceladas</div><div class="val">${brl(soma('cancelada'))}</div><div class="sub">${qtd('cancelada')} nota(s)</div></div>`:''}
  </div>`:''}
  <div class="card" style="padding:0"><div class="tbl-wrap"><table><thead><tr><th>Nº da nota</th><th>Data</th><th>Paciente</th><th>Descrição</th><th>Situação</th><th class="num">Valor</th><th class="no-print"></th></tr></thead><tbody>
  ${L.map(x=>`<tr><td><b>${esc(String(x.numero||'—'))}</b>${origem(x)}</td><td>${fdata(x.data)}${emissaoDe(x)?`<br><span class="muted" style="font-size:12px">emitida ${emissaoDe(x)}</span>`:''}</td><td>${esc(nomeCli(x.l.cliente_id))}</td><td>${esc(x.l.descricao||'')}</td><td>${pill(x)}</td><td class="num">${brl(x.l.valor)}</td><td class="num no-print" style="white-space:nowrap">${acoes(x)}</td></tr>`).join('')
    || `<tr><td colspan="7" class="empty">Nada encontrado com esses filtros.</td></tr>`}
  ${L.length&&verTotais()?`<tr><td colspan="5"><b>Total (${L.length})</b></td><td class="num"><b>${brl(L.reduce((t,x)=>t+Number(x.l.valor),0))}</b></td><td class="no-print"></td></tr>`:''}
  </tbody></table></div></div>
  <p class="muted" style="font-size:12px;margin-top:8px">Pendentes: receitas do consultório marcadas como declaradas, já recebidas e sem nota informada. "Emitida fora" indica nota cujo número foi digitado no lançamento.</p>`;
}

window.exportarNotas = () => {
  const L = ordenarNotas(notasFiltradas().filter(x => NF.sit==='todas' || x.sit===NF.sit));
  const rows = L.map(x=>({ 'Nº da nota': x.numero||'', 'Data': fdata(x.data), 'Emissão': emissaoDe(x), 'Cliente': nomeCliPuro(x.l.cliente_id), 'Descrição': x.l.descricao||'',
    'Situação': NF_SIT[x.sit], 'Origem': NF_ORIG[x.origem]||'', 'Valor': Number(x.l.valor) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Notas fiscais');
  XLSX.writeFile(wb, `notas-fiscais-${NF.de}-a-${NF.ate}.xlsx`);
};

// busca no Ambiente Nacional as notas emitidas fora do sistema e liga ao lançamento pelo número da nota
window.importarNotas = async () => {
  abrirModal(`<h3>Buscar notas do portal</h3>
  <p class="muted" style="font-size:13px">O robô consulta o Ambiente Nacional da NFS-e com o certificado do consultório e traz as notas emitidas pelo CNPJ. Cada nota é ligada ao lançamento que tem o mesmo número de NF.</p>
  <div id="niProg" class="muted" style="font-size:13px">Pedindo a busca...</div><div class="err" id="niErr"></div><div id="niRes"></div>
  <div class="modal-actions"><button class="btn" id="niFechar">Fechar</button></div>`);
  $('#niFechar').onclick = () => { fecharModal(); if(S.view==='notas') VIEWS.notas(); };
  let id;
  try { id = (await chamaNfse({acao:'importar'})).id; }
  catch(err){ $('#niErr').textContent = err.message; $('#niProg').textContent=''; return; }
  const t0 = Date.now();
  while(Date.now()-t0 < 240000){
    await new Promise(ok=>setTimeout(ok,4000)); if(!$('#niProg')) return;
    $('#niProg').textContent = `Buscando... ${Math.round((Date.now()-t0)/1000)}s`;
    const { data:x } = await sb.from('nfse_importacoes').select('status,erro,resultado').eq('id',id).maybeSingle();
    if(x?.status==='erro'){ $('#niErr').textContent = 'A busca falhou: '+(x.erro||'erro sem descrição'); $('#niProg').textContent=''; return; }
    if(x?.status==='concluida'){
      const r = x.resultado||{}, sem = r.sem||[];
      $('#niProg').textContent = '';
      $('#niRes').innerHTML = `<div class="card" style="margin:8px 0;padding:10px 12px;font-size:13px">
        <b>${r.lidas||0}</b> nota(s) encontrada(s) no Ambiente Nacional · <b>${r.ligadas||0}</b> ligada(s) agora a lançamentos · ${r.ja||0} já estavam no sistema</div>
        ${sem.length?`<p style="font-size:13px;margin:10px 0 6px"><b>${sem.length} nota(s) sem lançamento correspondente</b> <span class="muted">(nenhum lançamento com esse nº de NF). Para ligar, informe o número no lançamento e busque de novo.</span></p>
        <div class="tbl-wrap" style="max-height:40vh"><table><thead><tr><th>Nº</th><th>Competência</th><th>Tomador</th><th class="num">Valor</th><th></th></tr></thead><tbody>
        ${sem.map(n=>`<tr><td><b>${esc(n.numero)}</b></td><td>${fdata(n.competencia)}</td><td>${esc(n.tomador||'')}</td><td class="num">${n.valor!=null?brl(n.valor):''}</td><td>${n.cancelada?'<span class="pill late">cancelada</span>':''}${n.erro?` <span class="neg" title="${esc(n.erro)}">erro</span>`:''}</td></tr>`).join('')}
        </tbody></table></div>`:''}`;
      return;
    }
  }
  $('#niProg').textContent = 'O robô ainda não respondeu. Tente abrir a aba de novo em alguns minutos.';
};

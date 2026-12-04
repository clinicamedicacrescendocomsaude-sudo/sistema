/* =====================================================================
   PROCESSOS
   ===================================================================== */
const PF0 = () => ({busca:'', status:'', comarca:'', sistema:'', etqs:[], cliente:'', polo:'', tribunal:'', sigilo:'', monit:'', distDe:'', distAte:'', semAnd:'', prazo:'', numero:'', apenso:'', ativ:'ativos', ordem:'dist_desc'});
Object.assign(PF, PF0());
function nAtivosPF(){ const P=PF0(); return Object.keys(P).filter(k=>!['busca','ordem','ativ'].includes(k) && JSON.stringify(PF[k])!==JSON.stringify(P[k])).length; }
VIEWS.p_processos = () => {
  if(PF.etiqueta){ PF.etqs=[PF.etiqueta]; PF.etiqueta=''; }
  // compatibilidade: "ativos" era uma opção da situação; agora é o filtro Ativos / Encerrados
  if(PF.status==='ativos'){ PF.ativ='ativos'; PF.status=''; }
  if(PF.ativ===undefined) PF.ativ='ativos';
  if(PF.status && PF.ativ && (PF.ativ==='ativos')!==procAtivo({status:PF.status})) PF.ativ=procAtivo({status:PF.status})?'ativos':'encerrados';
  const nAt=S.processos.filter(procAtivo).length, nEnc=S.processos.length-nAt;
  const uniq = f => [...new Set(S.processos.map(f).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const comarcas=uniq(p=>p.comarca), tribunais=uniq(p=>p.tribunal), polos=uniq(p=>p.polo);
  const sel=(id,opts,v)=>`<select id="${id}">${opts.map(([k,t])=>`<option value="${esc(k)}" ${String(v)===String(k)?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
  const clis=S.clientes.filter(c=>procsDoCli(c.id).length).sort((a,b)=>a.nome.localeCompare(b.nome));
  $('#view').innerHTML = `<div class="filters">
    <input id="pfB" placeholder="Buscar nº, ação, cliente, parte contrária, vara..." value="${esc(PF.busca)}" style="min-width:300px">
    <div class="seg" id="pfAtiv" title="Ativos: processos que ainda tramitam (em andamento, em grau de recurso, aguardando distribuição ou suspensos). Encerrados: arquivados/baixados ou encerrados.">${[['ativos',`Ativos (${nAt})`],['encerrados',`Encerrados (${nEnc})`],['','Todos']].map(([k,t])=>`<button type="button" data-a="${k}" class="${PF.ativ===k?'on':''}">${t}</button>`).join('')}</div>
    <span class="grow"></span><span class="muted" id="pfN"></span>
    <button class="btn" onclick="exportarProcessos('excel')">Exportar Excel</button><button class="btn" onclick="exportarProcessos('pdf')">PDF / imprimir</button></div>
  ${caixaFiltros('proc', `<div class="card no-print" style="margin-bottom:14px"><div class="filters" style="margin:0">
    ${sel('pfS',[['','Todas as situações']].concat(Object.entries(STATUS_PROC).filter(([k])=>PF.ativ===''||(PF.ativ==='ativos')===procAtivo({status:k}))),PF.status)}
    ${sel('pfCl',[['','Todos os clientes']].concat(clis.map(c=>[c.id,nomeCliExib(c)])),PF.cliente)}
    ${sel('pfC',[['','Todas as comarcas']].concat(comarcas.map(c=>[c,c])),PF.comarca)}
    ${sel('pfT',[['','Todos os tribunais']].concat(tribunais.map(c=>[c,c])),PF.tribunal)}
    ${sel('pfSi',[['','Todos os sistemas']].concat(SISTEMAS.map(c=>[c,c])),PF.sistema)}
    ${sel('pfPo',[['','Qualquer polo']].concat(polos.map(c=>[c,c])),PF.polo)}
    ${(S.etiquetas||[]).length?`<span class="muted">Etiquetas</span>${msHtml('pfE',(S.etiquetas||[]).map(e=>[e.nome,e.nome]),PF.etqs)}`:''}
    ${sel('pfPz',[['','Com ou sem prazos'],['pend','Com prazo pendente'],['atras','Com prazo atrasado'],['sem','Sem nada na agenda']],PF.prazo)}
    ${sel('pfSA',[['','Qualquer andamento'],['30','Sem andamento há 30+ dias'],['60','Há 60+ dias'],['90','Há 90+ dias'],['180','Há 180+ dias'],['365','Há 1 ano ou mais']],PF.semAnd)}
    ${sel('pfSg',[['','Com e sem sigilo'],['sim','Só em segredo de justiça'],['nao','Sem segredo']],PF.sigilo)}
    ${sel('pfMo',[['','Monitorados e não monitorados'],['sim','Só monitorados no DJEN'],['nao','Não monitorados']],PF.monit)}
    ${sel('pfAp',[['','Principais e apensos'],['princ','Ocultar apensos'],['apensos','Só apensos'],['com','Só com apensos']],PF.apenso)}
    ${sel('pfNu',[['','Qualquer número'],['sem','Sem número'],['inval','Número inválido']],PF.numero)}
    <span class="muted">Distribuídos de</span><input type="date" id="pfD1" value="${PF.distDe}"><span class="muted">a</span><input type="date" id="pfD2" value="${PF.distAte}">
    <span class="muted">Ordenar</span>${sel('pfO',[['dist_desc','Distribuição mais recente'],['dist','Distribuição mais antiga'],['and','Último andamento'],['cliente','Cliente (A-Z)'],['numero','Número']],PF.ordem)}
    <button class="btn" id="pfLimpa">Limpar filtros</button></div></div>`, nAtivosPF())}
  <div class="card" style="padding:0"><div class="tbl-wrap" style="max-height:72vh"><table><thead><tr><th>Processo</th><th>Cliente</th><th>Comarca / juízo</th><th>Sistema</th><th>Último andamento</th><th>Situação</th></tr></thead><tbody id="pfBody"></tbody></table></div></div>`;
  const pintar=()=>{
    const sa=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); const b=sa(PF.busca).trim(), bd=b.replace(/\D/g,''), h=hoje();
    let P=S.processos.slice();
    if(PF.ativ==='ativos') P=P.filter(procAtivo); else if(PF.ativ==='encerrados') P=P.filter(p=>!procAtivo(p));
    if(PF.status) P=P.filter(p=>p.status===PF.status);
    if(PF.cliente) P=P.filter(p=>p.cliente_id===PF.cliente);
    if(PF.comarca) P=P.filter(p=>p.comarca===PF.comarca);
    if(PF.tribunal) P=P.filter(p=>p.tribunal===PF.tribunal);
    if(PF.sistema) P=P.filter(p=>p.sistema===PF.sistema);
    if(PF.polo) P=P.filter(p=>p.polo===PF.polo);
    if(PF.etqs.length) P=P.filter(p=>PF.etqs.some(e=>(p.etiquetas||[]).includes(e)));
    if(PF.sigilo) P=P.filter(p=>!!p.segredo===(PF.sigilo==='sim'));
    if(PF.monit) P=P.filter(p=>!!p.monitorar_djen===(PF.monit==='sim'));
    if(PF.apenso==='princ') P=P.filter(p=>!p.apenso_de); else if(PF.apenso==='apensos') P=P.filter(p=>p.apenso_de); else if(PF.apenso==='com') P=P.filter(p=>apensosDe(S.processos,p.id).length);
    if(PF.numero==='sem') P=P.filter(p=>!p.numero); else if(PF.numero==='inval') P=P.filter(p=>p.numero&&!validarCNJ(p.numero));
    if(PF.distDe) P=P.filter(p=>p.distribuicao&&p.distribuicao>=PF.distDe);
    if(PF.distAte) P=P.filter(p=>p.distribuicao&&p.distribuicao<=PF.distAte);
    if(PF.semAnd) P=P.filter(p=>{ const u=ultimoAnd(p.id); const ref=u?u.data:(p.distribuicao||p.created_at.slice(0,10)); return diasEntre(ref,h)>=Number(PF.semAnd); });
    if(PF.prazo){ const ev=pid=>S.eventos.filter(e=>!e.concluido&&e.processo_id===pid);
      P=P.filter(p=> PF.prazo==='pend'?ev(p.id).length : PF.prazo==='atras'?ev(p.id).some(e=>e.data<h) : !ev(p.id).length); }
    if(b) P=P.filter(p=>buscaOk((p.acao||'')+' '+(p.descricao||'')+' '+nomeCli(p.cliente_id)+' '+(p.parte_contraria||'')+' '+(p.vara||'')+' '+(p.obs||''),b) || (bd.length>=4 && [p.numero].concat(p.numeros_vinculados||[]).some(n=>digNum(n).includes(bd))));
    const dt=p=>p.distribuicao||p.created_at.slice(0,10), ua=p=>ultimoAnd(p.id)?.data||'';
    P.sort(PF.ordem==='dist'?(a,b)=>dt(a).localeCompare(dt(b)):PF.ordem==='and'?(a,b)=>ua(b).localeCompare(ua(a)):PF.ordem==='cliente'?(a,b)=>nomeCli(a.cliente_id).localeCompare(nomeCli(b.cliente_id)):PF.ordem==='numero'?(a,b)=>(a.numero||'~').localeCompare(b.numero||'~'):(a,b)=>dt(b).localeCompare(dt(a)));
    $('#pfN').textContent=P.length+' processo(s)'; PROC_FILTRADOS=P;
    $('#pfBody').innerHTML = P.map(p=>{ const u=ultimoAnd(p.id); const inval=p.numero&&!validarCNJ(p.numero);
      return `<tr style="cursor:pointer" onclick="abrirProcesso('${p.id}')"><td>${p.numero?`<b class="num-copiar" title="Clique para copiar" onclick="event.stopPropagation();copiar('${esc(p.numero)}')">${esc(p.numero)} <span class="muted" style="font-weight:400;font-size:11px">⧉</span></b>`:'<b>sem número</b>'}${inval?' <span class="pill late" title="Dígito verificador não confere">nº inválido</span>':''}${p.segredo?' <span class="pill neu">sigilo</span>':''}${p.monitorar_djen?' <span class="pill mon" title="Publicações buscadas todo dia no DJEN">monitorado</span>':''}${pillApenso(p)}<br><span class="muted">${esc(p.acao||p.descricao||'')}</span>${(p.etiquetas||[]).map(e=>' '+pillEtq(e)).join('')}</td>
      <td>${esc(nomeCli(p.cliente_id))}</td><td>${esc(p.comarca||'')}${p.vara?'<br><span class="muted">'+esc(p.vara)+'</span>':''}</td><td>${esc(p.sistema||'')}${LINK_SISTEMA[p.sistema]?`<br><a class="btn sm" style="margin-top:4px" target="_blank" rel="noopener" href="${LINK_SISTEMA[p.sistema]}" onclick="event.stopPropagation();${p.numero?`copiar('${esc(p.numero)}');toast('Número copiado. No ${esc(p.sistema)}, aperte Ctrl+Shift+F, cole (Ctrl+V) e Enter.')`:''}">Abrir ${esc(p.sistema)}</a>`:''}</td>
      <td>${u?fdata(u.data)+'<br><span class="muted">'+esc(u.descricao.slice(0,50))+'</span>':'<span class="muted">—</span>'}</td><td>${pillStatus(p.status)}</td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">Nenhum processo com esses filtros.</td></tr>';
  };
  const liga={pfS:'status',pfCl:'cliente',pfC:'comarca',pfT:'tribunal',pfSi:'sistema',pfPo:'polo',pfPz:'prazo',pfSA:'semAnd',pfSg:'sigilo',pfMo:'monit',pfNu:'numero',pfAp:'apenso',pfD1:'distDe',pfD2:'distAte',pfO:'ordem'};
  Object.entries(liga).forEach(([id,k])=>{ if($('#'+id)) $('#'+id).onchange=()=>{ PF[k]=$('#'+id).value; pintar(); }; });
  if($('#pfE')) $('#pfE').onchange=()=>{ PF.etqs=msLer('pfE'); $('#pfE').previousElementSibling.textContent=PF.etqs.length?PF.etqs.length+' selecionada(s)':'Todas'; pintar(); };
  // Ativos / Encerrados / Todos: a lista de situações acompanha a escolha
  $('#pfAtiv').querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{ PF.ativ=b.dataset.a; if(PF.status && PF.ativ && (PF.ativ==='ativos')!==procAtivo({status:PF.status})) PF.status=''; VIEWS.p_processos(); });
  $('#pfLimpa').onclick=()=>{ Object.assign(PF,PF0(),{busca:PF.busca}); VIEWS.p_processos(); };
  $('#pfB').oninput=()=>{ PF.busca=$('#pfB').value; pintar(); };
  pintar();
};
window.abrirProcesso = id => { S.procAtual=id; S.procAba='dados'; S.view='p_processo'; render(); window.scrollTo(0,0); };

/* ---------- apensamento ---------- */
const MOTIVOS_APENSO = ['Conexão','Continência','Embargos à execução','Embargos de terceiro','Impugnação ao valor da causa','Incidente','Cumprimento de sentença','Reconvenção','Outro'];
const rotProc = p => p ? `${p.numero||'sem número'} · ${p.acao||p.descricao||'Processo'} · ${nomeCli(p.cliente_id)}` : '';
const pillApenso = p => { const n=apensosDe(S.processos,p.id).length;
  return (p.apenso_de?` <span class="pill neu" title="Apensado ao processo ${esc(byId(S.processos,p.apenso_de)?.numero||'')}">apenso</span>`:'') + (n?` <span class="pill neu" title="Processo principal com ${n} apenso(s)">${n} apenso${n>1?'s':''}</span>`:''); };
const linkProc = p => `<a style="cursor:pointer;text-decoration:underline" onclick="abrirProcesso('${p.id}')">${esc(p.numero||'sem número')}</a> <span class="muted">${esc(p.acao||p.descricao||'')}${p.cliente_id?' · '+esc(nomeCli(p.cliente_id)):''}</span>`;
// grava (ou desfaz, com principalId vazio) o apensamento e, se pedido, registra andamento nos dois processos
async function gravarApenso(id, principalId, motivo, data, andamento){
  const p=byId(S.processos,id); if(!p) return; const antigo=p.apenso_de||null; principalId=principalId||null;
  if(antigo===principalId && (!principalId || (p.apenso_motivo||'')===(motivo||'') && (p.apenso_data||'')===(data||''))) return;
  const row={apenso_de:principalId, apenso_motivo:principalId?(motivo||null):null, apenso_data:principalId?(data||null):null, updated_at:new Date().toISOString()};
  await q(sb.from('processos').update(row).eq('id',id)); Object.assign(p,row);
  if(!andamento || antigo===principalId) return;
  const hj=hoje(), num=x=>byId(S.processos,x)?.numero||'sem número', reg=[];
  if(antigo){ reg.push({processo_id:id,data:hj,tipo:'anotacao',descricao:`Processo desapensado do processo ${num(antigo)}.`});
    reg.push({processo_id:antigo,data:hj,tipo:'anotacao',descricao:`Desapensado deste processo o processo ${num(id)}.`}); }
  if(principalId){ const m=motivo?` (${motivo})`:'', d=data&&data!==hj?` em ${fdata(data)}`:'';
    reg.push({processo_id:id,data:hj,tipo:'anotacao',descricao:`Processo apensado ao processo ${num(principalId)}${m}${d}.`});
    reg.push({processo_id:principalId,data:hj,tipo:'anotacao',descricao:`Apensado a este processo o processo ${num(id)}${m}${d}.`}); }
  const ins=await q(sb.from('andamentos').insert(reg).select()); S.andamentos.unshift(...ins);
}
window.desapensar = id => { const p=byId(S.processos,id), pr=p&&byId(S.processos,p.apenso_de); if(!pr) return;
  abrirModal(`<h3>Desapensar processo</h3><p>Desfazer o apensamento de <b>${esc(p.numero||'sem número')}</b> ao processo <b>${esc(pr.numero||'sem número')}</b>?</p>
  <label class="chk"><input type="checkbox" id="dsAnd" checked> Registrar andamento nos dois processos</label>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn danger" id="dsOk">Desapensar</button></div>`);
  $('#dsOk').onclick=async()=>{ await gravarApenso(id,null,'','',$('#dsAnd').checked); fecharModal(); toast('Processo desapensado.'); render(); }; };
window.apensarEm = principalId => { const pr=byId(S.processos,principalId); if(!pr) return;
  const cand=S.processos.filter(x=>x.id!==principalId && !x.apenso_de && !apensosDe(S.processos,x.id).length).sort((a,b)=>rotProc(a).localeCompare(rotProc(b)));
  abrirModal(`<h3>Apensar processo</h3><p class="muted" style="margin-top:0">Principal: <b>${esc(rotProc(pr))}</b></p>
  <div class="fgrid"><label class="f s2"><span>Processo a apensar</span><input id="apBusca" placeholder="Filtrar por número, ação ou cliente" style="margin-bottom:6px"><select id="apProc" size="6" style="width:100%">${cand.map(x=>`<option value="${x.id}">${esc(rotProc(x))}</option>`).join('')}</select></label>
  <label class="f"><span>Motivo</span><input id="apMot" list="dlMotAp"><datalist id="dlMotAp">${MOTIVOS_APENSO.map(m=>`<option value="${m}">`).join('')}</datalist></label>
  <label class="f"><span>Data do apensamento</span><input id="apData" type="date" value="${hoje()}"></label></div>
  <label class="chk"><input type="checkbox" id="apAnd" checked> Registrar andamento nos dois processos</label><div class="err" id="apErr"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="apOk">Apensar</button></div>`);
  if(!cand.length) $('#apErr').textContent='Nenhum processo disponível para apensar (cadastre o processo antes).';
  $('#apBusca').oninput=()=>{ const t=$('#apBusca').value.toLowerCase(), td=t.replace(/\D/g,''); [...$('#apProc').options].forEach(o=>{ const x=byId(S.processos,o.value); o.hidden=!!t && !(rotProc(x).toLowerCase().includes(t) || (td.length>=4 && digNum(x.numero||'').includes(td))); }); };
  $('#apOk').onclick=async()=>{ const id=$('#apProc').value; if(!id){ $('#apErr').textContent='Escolha o processo.'; return; }
    const e=erroApenso(S.processos,id,principalId); if(e){ $('#apErr').textContent=e; return; }
    await gravarApenso(id,principalId,$('#apMot').value.trim(),$('#apData').value,$('#apAnd').checked); fecharModal(); toast('Processo apensado.'); render(); }; };

VIEWS.p_processo = () => {
  const p=byId(S.processos,S.procAtual); if(!p){ S.view='p_processos'; return render(); }
  const c=byId(S.clientes,p.cliente_id);
  const AP=apensosDe(S.processos,p.id), PR=p.apenso_de?byId(S.processos,p.apenso_de):null;
  const comAp=AP.length&&S.andIncApensos, idsA=new Set([p.id].concat(comAp?AP.map(x=>x.id):[]));
  const A=S.andamentos.filter(a=>idsA.has(a.processo_id)).sort((a,b)=>b.data.localeCompare(a.data)||b.created_at.localeCompare(a.created_at));
  const E=S.eventos.filter(e=>e.processo_id===p.id).sort((a,b)=>a.concluido-b.concluido || a.data.localeCompare(b.data));
  const L=S.lanc.filter(l=>l.processo_id===p.id);
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  const inval=p.numero&&!validarCNJ(p.numero);
  const campo=(r,v)=>v?`<div class="list-item"><span class="muted" style="width:150px">${r}</span><span class="grow">${v}</span></div>`:'';
  const abas={dados:'Dados', andamentos:`Andamentos (${A.length})`}; if(pode('agenda','ver')) abas.agenda=`Agenda (${E.filter(e=>!e.concluido).length})`; if(verFin()) abas.financeiro='Financeiro';
  if(!abas[S.procAba]) S.procAba='dados';
  let corpo='';
  if(S.procAba==='dados') corpo = `<div class="card">
      ${campo('Número', p.numero?`<b>${esc(p.numero)}</b> <button class="btn sm" onclick="copiar('${esc(p.numero)}')">Copiar</button>${inval?' <span class="pill late">dígito verificador não confere</span>':''}`:'<span class="muted">sem número (aguardando distribuição)</span>')}
      ${campo('Cliente', c?`<a style="cursor:pointer;text-decoration:underline" onclick="abrirCliente('${c.id}')">${esc(nomeCliExib(c))}</a>`:'')}
      ${campo('Polo do cliente', esc(p.polo||''))}${campo('Parte contrária', esc(p.parte_contraria||''))}
      ${campo('Ação / classe', esc(p.acao||''))}${campo('Sistema', esc(p.sistema||'') + (LINK_SISTEMA[p.sistema]?` <a class="btn sm" target="_blank" rel="noopener" href="${LINK_SISTEMA[p.sistema]}" onclick="${p.numero?`copiar('${esc(p.numero)}');toast('Número copiado. No ${esc(p.sistema)}, aperte Ctrl+Shift+F, cole (Ctrl+V) e Enter.')`:''}">Abrir no ${esc(p.sistema)}${p.numero?' (copia o número)':''}</a>`:''))}
      ${campo('Tribunal', esc(p.tribunal||''))}${campo('Comarca', esc(p.comarca||''))}${campo('Juízo / vara', esc(p.vara||''))}
      ${campo('Distribuição', fdata(p.distribuicao))}${campo('Valor da causa', p.valor_causa?brl(p.valor_causa):'')}
      ${campo('Segredo de justiça', p.segredo?'Sim':'')}${campo('Monitorar publicações', p.monitorar_djen?'Sim, busca diária no DJEN pelo número':'')}${campo('Etiquetas', (p.etiquetas||[]).map(pillEtq).join(' '))}${campo('Números vinculados', (p.numeros_vinculados||[]).map(v=>{ const [n,t]=v.split('|').map(s=>s.trim()); return `<b class="num-copiar" onclick="copiar('${esc(n)}')">${esc(n)} <span class="muted" style="font-size:11px">⧉</span></b>${t?' <span class="muted">'+esc(t)+'</span>':''}`; }).join('<br>'))}
      ${campo('Observações', esc(p.obs||p.descricao||'').replace(/\n/g,'<br>'))}</div>
    ${PR||AP.length||pode('processos','editar')?`<div class="card" style="margin-top:14px"><div class="row" style="margin-bottom:6px"><h3 class="grow" style="margin:0">Apensamento</h3>${pode('processos','editar')&&!PR?`<button class="btn sm" onclick="apensarEm('${p.id}')">+ Apensar processo</button>`:''}</div>
      ${PR?`<div class="list-item"><span class="muted" style="width:150px">Apensado ao processo</span><span class="grow">${linkProc(PR)}${p.apenso_motivo?'<br><span class="muted">Motivo: '+esc(p.apenso_motivo)+'</span>':''}${p.apenso_data?'<br><span class="muted">Desde '+fdata(p.apenso_data)+'</span>':''}</span>${pode('processos','editar')?`<button class="btn sm" onclick="desapensar('${p.id}')">Desapensar</button>`:''}</div>`:''}
      ${AP.map(x=>`<div class="list-item"><span class="muted" style="width:150px">Apenso</span><span class="grow">${linkProc(x)}${x.apenso_motivo?'<br><span class="muted">Motivo: '+esc(x.apenso_motivo)+'</span>':''}${x.apenso_data?'<br><span class="muted">Desde '+fdata(x.apenso_data)+'</span>':''}</span>${pode('processos','editar')?`<button class="btn sm" onclick="desapensar('${x.id}')">Desapensar</button>`:''}</div>`).join('')}
      ${!PR&&!AP.length?'<div class="muted" style="font-size:13px">Nenhum processo apensado. Use "+ Apensar processo" ou, no cadastro do apenso, escolha "Apensado ao processo".</div>':''}</div>`:''}`;
  if(S.procAba==='andamentos') corpo = `<div class="card">
      <div class="row" style="margin-bottom:8px"><span class="grow muted">Linha do tempo do processo. Registre aqui decisões, intimações, petições e anotações.</span>${AP.length?`<label class="chk" style="margin:0 10px 0 0"><input type="checkbox" ${S.andIncApensos?'checked':''} onchange="S.andIncApensos=this.checked;VIEWS.p_processo()"> Incluir apensos (${AP.length})</label>`:''}${pode('processos','editar')?`<button class="btn sm pri" onclick="formAndamento('${p.id}')">+ Andamento</button>`:''}</div>
      ${A.map(a=>`<div class="list-item" style="align-items:flex-start"><span style="width:90px" class="muted">${fdata(a.data)}</span><span class="grow"><span class="pill neu">${TIPOS_AND[a.tipo]||a.tipo}</span>${comAp&&a.processo_id!==p.id?` <span class="pill neu" style="background:#eef2fa">apenso ${esc(byId(S.processos,a.processo_id)?.numero||'')}</span>`:''}<br>${esc(a.descricao).replace(/\n/g,'<br>')}</span>${pode('processos','editar')?`<button class="btn sm" onclick="formAndamento('${a.processo_id}','${a.id}')">Editar</button>`:''}</div>`).join('')||'<div class="empty">Nenhum andamento registrado.</div>'}</div>`;
  if(S.procAba==='agenda') corpo = `<div class="card"><div class="row" style="margin-bottom:8px"><span class="grow"></span>${pode('agenda','editar')?`<button class="btn sm pri" onclick="formEvento(null,{processo_id:'${p.id}'})">+ Prazo / compromisso</button>`:''}</div>${E.map(itemEvento).join('')||'<div class="empty">Nada na agenda deste processo.</div>'}</div>`;
  if(S.procAba==='financeiro') corpo = `<div class="card"><div class="grid g3" style="margin-bottom:12px">
      <div class="kpi"><div class="lbl">Honorários recebidos</div><div class="val pos">${brl(sum(L.filter(l=>l.tipo==='receita'&&l.pago)))}</div></div>
      <div class="kpi"><div class="lbl">A receber</div><div class="val">${brl(sum(L.filter(l=>l.tipo==='receita'&&!l.pago)))}</div></div>
      <div class="kpi"><div class="lbl">Custas e despesas</div><div class="val">${brl(sum(L.filter(l=>l.tipo==='despesa')))}</div></div></div>
      ${L.length?(ehDono()?tabelaLanc(L.sort((a,b)=>(a.vencimento||a.data).localeCompare(b.vencimento||b.data))):tabelaFinLeitura(L)):'<div class="empty">Nenhum lançamento vinculado a este processo.</div>'}
      ${ehDono()?`<div class="row" style="margin-top:10px"><span class="grow"></span><button class="btn sm" onclick="S.escopo='escritorio';formLanc(null,{tipo:'receita',natureza_honorario:'contratual',cliente_id:'${p.cliente_id||''}',processo_id:'${p.id}'})">+ Honorário</button> <button class="btn sm" title="Honorários de sucumbência: quem paga é a parte contrária" onclick="S.escopo='escritorio';formLanc(null,{tipo:'receita',natureza_honorario:'sucumbencia',cliente_id:'${p.cliente_id||''}',processo_id:'${p.id}'})">+ Sucumbência</button> <button class="btn sm" onclick="S.escopo='escritorio';formLanc(null,{tipo:'despesa',reembolsavel:true,cliente_id:'${p.cliente_id||''}',processo_id:'${p.id}'})">+ Custa</button></div>`:''}</div>`;
  $('#view').innerHTML = `
  <div class="filters"><button class="btn" onclick="S.view='p_processos';render()">‹ Processos</button><span class="grow"></span>
    ${pode('processos','editar')?`<button class="btn" onclick="formProcesso('${p.id}')">Editar</button>`:''}
    ${pode('documentos','gerar')?`<button class="btn" onclick="gerarPara('${p.cliente_id||''}','${p.id}')">Gerar documento</button>`:''}
    ${pode('agenda','editar')?`<button class="btn" onclick="formEvento(null,{processo_id:'${p.id}'})">+ Prazo</button>`:''}</div>
  <div class="card" style="margin-bottom:14px"><div class="row"><span class="grow"><span class="muted">${esc(p.numero||'sem número')}</span><br><b style="font-size:17px">${esc(p.acao||'Processo')}</b><br><span class="muted">${esc(c?.nome||'')}${p.parte_contraria?' x '+esc(p.parte_contraria):''}</span></span>${p.monitorar_djen?'<span class="pill mon" title="Publicações buscadas todo dia no DJEN">monitorado</span> ':''}${pillApenso(p)} ${pillStatus(p.status)}</div>${PR?`<div style="margin-top:8px;padding:7px 10px;background:#eef2fa;border-radius:7px;font-size:13.5px">Apensado ao processo ${linkProc(PR)}</div>`:''}</div>
  <div class="seg" style="margin-bottom:14px">${Object.entries(abas).map(([k,v])=>`<button class="${S.procAba===k?'on':''}" onclick="S.procAba='${k}';VIEWS.p_processo()">${v}</button>`).join('')}</div>
  ${corpo}`;
};

window.formProcesso = (id, pre={}) => {
  const p = id ? byId(S.processos,id) : Object.assign({numero:'',cliente_id:'',acao:'',sistema:'eproc',tribunal:'TJMG',comarca:'',vara:'',parte_contraria:'',polo:'',status:'andamento',distribuicao:'',valor_causa:'',etiquetas:[],segredo:false,obs:''}, pre);
  const comarcas=[...new Set(S.processos.map(x=>x.comarca).filter(Boolean).concat(['Montes Claros','Diamantina','Turmalina']))].sort();
  const varas=[...new Set(S.processos.map(x=>x.vara).filter(Boolean))].sort();
  abrirModal(`<h3>${id?'Editar':'Novo'} processo</h3>
  <div class="fgrid">
    <label class="f s2"><span>Cliente</span><div class="row"><select id="xCli" class="grow" style="width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:7px"><option value="">—</option>${S.clientes.filter(c=>c.ativo!==false||c.id===p.cliente_id).map(c=>`<option value="${c.id}" ${c.id===p.cliente_id?'selected':''}>${esc(nomeCliExib(c))}</option>`).join('')}</select>${pode('clientes','editar')?'<button class="btn sm" id="xNovoCli" type="button">Novo</button>':''}</div></label>
    <label class="f"><span>Número (CNJ)</span><input id="xNum" value="${esc(p.numero||'')}" placeholder="0000000-00.0000.0.00.0000"></label>
    <label class="f"><span>Situação</span><select id="xSt">${Object.entries(STATUS_PROC).map(([k,v])=>`<option value="${k}" ${p.status===k?'selected':''}>${v}</option>`).join('')}</select></label>
    <label class="f s2"><span>Ação / classe</span><input id="xAcao" value="${esc(p.acao||p.descricao||'')}" placeholder="Ex.: Ação de alimentos"></label>
    <label class="f"><span>Polo do cliente</span><input id="xPolo" value="${esc(p.polo||'')}" list="dlPolo"><datalist id="dlPolo">${POLOS.map(x=>`<option value="${x}">`).join('')}</datalist></label>
    <label class="f"><span>Parte contrária</span><input id="xParte" value="${esc(p.parte_contraria||'')}"></label>
    <label class="f"><span>Sistema</span><select id="xSis">${SISTEMAS.map(x=>`<option ${p.sistema===x?'selected':''}>${x}</option>`).join('')}</select></label>
    <label class="f"><span>Tribunal</span><input id="xTrib" value="${esc(p.tribunal||'')}" list="dlTrib"><datalist id="dlTrib"><option value="TJMG"><option value="TRT3"><option value="TRF6"><option value="STJ"><option value="TJPA"><option value="TJSC"></datalist></label>
    <label class="f"><span>Comarca</span><input id="xCom" value="${esc(p.comarca||'')}" list="dlCom"><datalist id="dlCom">${comarcas.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
    <label class="f"><span>Juízo / vara</span><input id="xVara" value="${esc(p.vara||'')}" list="dlVara"><datalist id="dlVara">${varas.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></label>
    <label class="f"><span>Distribuição</span><input id="xDist" type="date" value="${p.distribuicao||''}"></label>
    <label class="f"><span>Valor da causa</span><input id="xVal" type="number" step="0.01" value="${p.valor_causa??''}"></label>
    <div class="s2" style="margin-bottom:10px"><span style="display:block;font-size:12.5px;color:var(--ink2);margin-bottom:6px">Etiquetas <span class="muted">(clique para marcar)</span></span>
      <div id="xEtqBox" style="display:flex;flex-wrap:wrap;gap:6px"></div>
      <div class="row" style="margin-top:8px"><input id="xEtqNova" placeholder="Nova etiqueta" style="padding:6px 9px;border:1px solid var(--line);border-radius:6px;width:200px"><button class="btn sm" type="button" id="xEtqAdd">+ Criar</button></div></div>
    <label class="f s2"><span>Números vinculados <span class="muted">(recursos, agravos, HC, incidentes: um por linha, ex.: 5540369-46.2026.8.13.0000 | Habeas Corpus)</span></span><textarea id="xVinc" rows="2" placeholder="nº do recurso | tipo">${esc((p.numeros_vinculados||[]).join('\n'))}</textarea></label>
    ${(()=>{ const temAp=id&&apensosDe(S.processos,id).length; if(temAp) return `<div class="s2 muted" style="font-size:12.5px;margin-bottom:10px">Este processo é principal de ${temAp} apenso(s), por isso não pode ser apensado a outro.</div>`;
      const opts=S.processos.filter(x=>x.id!==id && !x.apenso_de).sort((a,b)=>rotProc(a).localeCompare(rotProc(b)));
      return `<label class="f s2"><span>Apensado ao processo <span class="muted">(deixe em branco se não for apenso)</span></span><select id="xApDe"><option value="">— não é apenso —</option>${opts.map(x=>`<option value="${x.id}" ${p.apenso_de===x.id?'selected':''}>${esc(rotProc(x))}</option>`).join('')}</select></label>
    <label class="f xApX"><span>Motivo do apensamento</span><input id="xApMot" list="dlMotAp" value="${esc(p.apenso_motivo||'')}"><datalist id="dlMotAp">${MOTIVOS_APENSO.map(m=>`<option value="${m}">`).join('')}</datalist></label>
    <label class="f xApX"><span>Data do apensamento</span><input id="xApData" type="date" value="${p.apenso_data||''}"></label>
    <label class="chk s2 xApAndL hidden"><input type="checkbox" id="xApAnd" checked> Registrar o apensamento (ou desapensamento) como andamento nos dois processos</label>`; })()}
    <label class="f s2"><span>Observações</span><textarea id="xObs" rows="2">${esc(p.obs||'')}</textarea></label>
    <label class="chk s2"><input type="checkbox" id="xSeg" ${p.segredo?'checked':''}> Tramita em segredo de justiça</label>
    <label class="chk s2" title="Busca todo dia no DJEN publicações deste número, mesmo antes de você estar habilitado (ex.: aguardando citação)"><input type="checkbox" id="xMon" ${p.monitorar_djen?'checked':''}> Monitorar publicações deste processo</label>
  </div><div class="err" id="xErr"></div>
  <div class="modal-actions">${id&&pode('processos','excluir')?'<button class="btn danger" id="xDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="xOk">Salvar</button></div>`,{largo:true});
  let etqSel = new Set(p.etiquetas||[]);
  const pintaEtq=()=>{ const nomes=[...new Set((S.etiquetas||[]).map(e=>e.nome).concat([...etqSel]))].sort((a,b)=>a.localeCompare(b));
    $('#xEtqBox').innerHTML = nomes.map(n=>{ const c=corEtq(n), on=etqSel.has(n); return `<button type="button" data-etq="${esc(n)}" style="cursor:pointer;border:1.5px solid ${c};background:${on?c:'#fff'};color:${on?'#fff':c};border-radius:20px;padding:3px 11px;font-size:12.5px;font-weight:600">${on?'✓ ':''}${esc(n)}</button>`; }).join('') || '<span class="muted" style="font-size:12.5px">Nenhuma etiqueta cadastrada. Crie a primeira abaixo.</span>';
    $('#xEtqBox').querySelectorAll('[data-etq]').forEach(b=>b.onclick=()=>{ const n=b.dataset.etq; etqSel.has(n)?etqSel.delete(n):etqSel.add(n); pintaEtq(); }); };
  pintaEtq();
  $('#xEtqAdd').onclick=async()=>{ const n=limpaEtq($('#xEtqNova').value); if(!n) return;
    // etiqueta igual (mesmo com acento, maiúscula ou espaço diferente) não é criada de novo: marca a existente
    let ex=etiquetaIgual(S.etiquetas,n) || [...etqSel].map(x=>({nome:x})).find(e=>chaveEtq(e.nome)===chaveEtq(n));
    if(ex) toast(`A etiqueta "${ex.nome}" já existe. Ela foi marcada.`);
    if(!ex){ const d=await q(sb.from('etiquetas').insert({nome:n,cor:CORES_ETQ[(S.etiquetas||[]).length%CORES_ETQ.length]}).select()); S.etiquetas.push(d[0]); ex=d[0]; }
    etqSel.add(ex.nome); $('#xEtqNova').value=''; pintaEtq(); };
  $('#xEtqNova').onkeydown=e=>{ if(e.key==='Enter'){ e.preventDefault(); $('#xEtqAdd').click(); } };
  const estado=()=>({numero:$('#xNum').value,cliente_id:$('#xCli').value,acao:$('#xAcao').value,polo:$('#xPolo').value,parte_contraria:$('#xParte').value,sistema:$('#xSis').value,tribunal:$('#xTrib').value,comarca:$('#xCom').value,vara:$('#xVara').value,distribuicao:$('#xDist').value,valor_causa:$('#xVal').value,etiquetas:[...etqSel],segredo:$('#xSeg').checked,monitorar_djen:$('#xMon').checked,obs:$('#xObs').value,status:$('#xSt').value,numeros_vinculados:$('#xVinc').value,apenso_de:$('#xApDe')?$('#xApDe').value:(p.apenso_de||''),apenso_motivo:$('#xApMot')?$('#xApMot').value:(p.apenso_motivo||''),apenso_data:$('#xApData')?$('#xApData').value:(p.apenso_data||'')});
  // campos do apensamento: motivo e data só aparecem quando há principal escolhido
  const apVis=()=>{ if(!$('#xApDe')) return; const v=$('#xApDe').value; document.querySelectorAll('#modalBox .xApX').forEach(e=>e.classList.toggle('hidden',!v));
    $('#modalBox .xApAndL').classList.toggle('hidden', v===(p.apenso_de||''));
    if(v && !$('#xApData').value) $('#xApData').value=hoje(); };
  if($('#xApDe')){ $('#xApDe').onchange=apVis; apVis(); }
  if($('#xNovoCli')) $('#xNovoCli').onclick=()=>{ const st=estado(); formCliente(null, novo=>formProcesso(id, Object.assign(st,{cliente_id:novo.id}))); };
  // número: confere o dígito verificador e avisa na hora se o processo já está cadastrado
  const msgDupProc = r => `⚠ Este número já está cadastrado${r.vinculado?' como número vinculado':''} no processo de <b>${esc(nomeCli(r.processo.cliente_id))}</b>${r.vinculado?' ('+esc(r.processo.numero||'')+')':''}. <button type="button" class="btn sm" id="xDupAbrir">Abrir esse processo</button>`;
  $('#xNum').onblur=()=>{ const v=mascaraCNJ($('#xNum').value.trim()); $('#xNum').value=v; const r=processoComNumero(S.processos,v,id);
    if(r){ $('#xErr').innerHTML=msgDupProc(r); $('#xDupAbrir').onclick=()=>{ modalSujo=false; fecharModal(); abrirProcesso(r.processo.id); }; toast('Processo já cadastrado.'); return; }
    $('#xErr').textContent = v && !validarCNJ(v) ? 'Atenção: o dígito verificador deste número não confere. Confira antes de salvar.' : ''; };
  $('#xOk').onclick = async () => {
    const st=estado();
    const row={numero:mascaraCNJ(st.numero.trim())||null,cliente_id:st.cliente_id||null,acao:st.acao.trim()||null,descricao:st.acao.trim()||null,polo:st.polo.trim()||null,parte_contraria:st.parte_contraria.trim()||null,sistema:st.sistema,tribunal:st.tribunal.trim()||null,comarca:st.comarca.trim()||null,vara:st.vara.trim()||null,distribuicao:st.distribuicao||null,valor_causa:st.valor_causa===''?null:Number(st.valor_causa),etiquetas:st.etiquetas,segredo:st.segredo,monitorar_djen:!!st.monitorar_djen,obs:st.obs.trim()||null,status:st.status,numeros_vinculados:(st.numeros_vinculados||'').split(/\n+/).map(s=>s.trim()).filter(Boolean).map(s=>{ const [n,...t]=s.split('|'); return mascaraCNJ(n.trim())+(t.length?' | '+t.join('|').trim():''); }),updated_at:new Date().toISOString()};
    if(!row.cliente_id){ $('#xErr').textContent='Escolha o cliente.'; return; }
    if(!row.acao){ $('#xErr').textContent='Informe a ação / classe.'; return; }
    // não deixa cadastrar o mesmo processo duas vezes (o banco também impede)
    const dupP=processoComNumero(S.processos,row.numero,id);
    if(dupP && (!dupP.vinculado || !id)){ $('#xErr').innerHTML='Não é possível salvar. '+msgDupProc(dupP); $('#xDupAbrir').onclick=()=>{ modalSujo=false; fecharModal(); abrirProcesso(dupP.processo.id); }; toast('Processo já cadastrado.'); return; }
    const eAp=erroApenso(S.processos,id,st.apenso_de); if(eAp){ $('#xErr').textContent=eAp; return; }
    let pid=id;
    if(id){ await q(sb.from('processos').update(row).eq('id',id)); Object.assign(p,row); }
    else { const d=await q(sb.from('processos').insert(row).select()); S.processos.push(d[0]); pid=d[0].id; }
    if($('#xApDe')) await gravarApenso(pid,st.apenso_de,st.apenso_motivo.trim(),st.apenso_data,$('#xApAnd').checked);
    fecharModal(); toast('Processo salvo.'); abrirProcesso(pid);
  };
  if(id&&$('#xDel')) $('#xDel').onclick=()=>confirmar('Excluir este processo e todos os andamentos dele? A agenda e os lançamentos financeiros continuam, sem o vínculo.'+(apensosDe(S.processos,id).length?' Os processos apensados a ele continuam cadastrados, só deixam de ser apensos.':''),async()=>{
    await q(sb.from('processos').delete().eq('id',id));
    S.processos=S.processos.filter(x=>x.id!==id); S.andamentos=S.andamentos.filter(a=>a.processo_id!==id);
    S.processos.forEach(x=>{ if(x.apenso_de===id){ x.apenso_de=null; x.apenso_motivo=null; x.apenso_data=null; } });
    S.eventos.forEach(e=>{ if(e.processo_id===id) e.processo_id=null; }); S.lanc.forEach(l=>{ if(l.processo_id===id) l.processo_id=null; });
    S.view='p_processos'; render(); });
};

window.formAndamento = (pid, id) => {
  const a = id ? byId(S.andamentos,id) : {data:hoje(),tipo:'anotacao',descricao:''};
  abrirModal(`<h3>${id?'Editar':'Novo'} andamento</h3>
  <div class="fgrid"><label class="f"><span>Data</span><input id="aData" type="date" value="${a.data}"></label>
  <label class="f"><span>Tipo</span><select id="aTipo">${Object.entries(TIPOS_AND).map(([k,v])=>`<option value="${k}" ${a.tipo===k?'selected':''}>${v}</option>`).join('')}</select></label>
  <label class="f s2"><span>Descrição</span><textarea id="aDesc" rows="5">${esc(a.descricao)}</textarea></label></div>
  ${!id?`<label class="chk"><input type="checkbox" id="aPrazo"> Criar prazo na agenda a partir deste andamento</label>`:''}
  <div class="modal-actions">${id&&pode('processos','excluir')?'<button class="btn danger" id="aDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="aOk">Salvar</button></div>`);
  $('#aOk').onclick = async () => {
    const row={processo_id:pid,data:$('#aData').value,tipo:$('#aTipo').value,descricao:$('#aDesc').value.trim()};
    if(!row.descricao||!dataValida(row.data)){ toast('Preencha data e descrição.'); return; }
    if(id){ await q(sb.from('andamentos').update(row).eq('id',id)); Object.assign(a,row); }
    else { const d=await q(sb.from('andamentos').insert(row).select()); S.andamentos.unshift(d[0]); }
    const p=byId(S.processos,pid); if(p){ p.updated_at=new Date().toISOString(); sb.from('processos').update({updated_at:p.updated_at}).eq('id',pid).then(()=>{}); }
    const criarPrazo = !id && $('#aPrazo')?.checked;
    fecharModal(); toast('Andamento salvo.');
    if(criarPrazo) formEvento(null,{processo_id:pid,tipo:'prazo',titulo:'',descricao:row.descricao}); else { S.procAba='andamentos'; render(); }
  };
  if(id&&$('#aDel')) $('#aDel').onclick=()=>confirmar('Excluir este andamento?',async()=>{ await q(sb.from('andamentos').delete().eq('id',id)); S.andamentos=S.andamentos.filter(x=>x.id!==id); render(); });
};

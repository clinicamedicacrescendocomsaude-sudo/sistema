/* =====================================================================
   CLIENTES
   ===================================================================== */
// telefones adicionais do cliente (além do principal)
// pacientes: crianças (ou outros) que têm esta pessoa como responsável
const pacsDoCli = id => S.clientes.filter(x=>x.representante_id===id);
const telsExtra = c => Array.isArray(c?.telefones_extra) ? c.telefones_extra.filter(t=>t&&t.tel) : [];
const REGIMES_BENS = ['comunhão parcial de bens','comunhão universal de bens','separação total de bens','separação obrigatória de bens','participação final nos aquestos'];
const ORIGENS_CLI = ['Indicação de cliente','Indicação de outro profissional','Instagram','Google','Site','WhatsApp','Já era cliente','Outro'];
const CF0 = () => ({busca:'', ativo:'1', tipo:'', cidade:'', uf:'', comProc:'', aReceber:'', etq:'', cad:'', aniv:'', rep:'', monit:'', ordem:'nome'});
Object.assign(CF, CF0(), CF);
function nAtivosCF(){ const P=CF0(); return Object.keys(P).filter(k=>k!=='busca'&&k!=='ordem'&&CF[k]!==P[k]).length; }
VIEWS.p_clientes = () => {
  const cidades=[...new Set(S.clientes.map(c=>c.cidade).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const ufs=[...new Set(S.clientes.map(c=>c.uf).filter(Boolean))].sort();
  const sel=(id,opts,v)=>`<select id="${id}">${opts.map(([k,t])=>`<option value="${esc(k)}" ${String(v)===String(k)?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
  $('#view').innerHTML = `<div class="filters">
    <input id="cfB" data-fid="cfB" placeholder="Buscar por nome, CPF, telefone, cidade, e-mail..." value="${esc(CF.busca)}" style="min-width:300px">
    <span class="grow"></span><span class="muted" id="cfN"></span>
    <button class="btn" onclick="exportarClientes('excel')">Exportar Excel</button><button class="btn" onclick="exportarClientes('pdf')">PDF / imprimir</button></div>
  ${caixaFiltros('cli', `<div class="card no-print" style="margin-bottom:14px"><div class="filters" style="margin:0">
    ${sel('cfA',[['1','Ativos'],['0','Inativos'],['','Ativos e inativos']],CF.ativo)}
    ${sel('cfT',[['','PF e PJ'],['PF','Pessoa física'],['PJ','Pessoa jurídica']],CF.tipo)}
    ${sel('cfCid',[['','Todas as cidades']].concat(cidades.map(c=>[c,c])),CF.cidade)}
    ${ufs.length>1?sel('cfUf',[['','Todos os estados']].concat(ufs.map(c=>[c,c])),CF.uf):''}
    ${verFin()?sel('cfR',[['','Com ou sem valores'],['sim','Com valores a receber'],['atraso','Com parcelas em atraso']],CF.aReceber):''}
    ${sel('cfC',[['','Cadastrados em qualquer data'],['30','Cadastrados nos últimos 30 dias'],['90','Nos últimos 90 dias'],['365','No último ano']],CF.cad)}
    ${sel('cfRep',[['','Representação: todos'],['sem','Menor sem responsável'],['com','Pacientes menores (com responsável)'],['resp','Responsáveis (com pacientes)']],CF.rep)}
    ${sel('cfAn',[['','Aniversário: todos'],['mes','Aniversariantes do mês'],['prox','Aniversário nos próximos 15 dias']],CF.aniv)}
    <span class="muted">Ordenar</span>${sel('cfO',[['nome','Nome (A-Z)'],['recentes','Cadastro mais recente'],['procs','Mais pacientes']],CF.ordem)}
    <button class="btn" id="cfLimpa">Limpar filtros</button></div></div>`, nAtivosCF())}
  <div class="card" style="padding:0"><div class="tbl-wrap" style="max-height:72vh"><table><thead><tr><th>Cliente</th><th>CPF / CNPJ</th><th>Contato</th><th>Cidade</th><th class="num">Pacientes</th>${verFin()?'<th class="num">A receber</th>':''}</tr></thead><tbody id="cfBody"></tbody></table></div></div>`;
  const aRec = c => S.lanc.filter(l=>l.cliente_id===c.id&&l.tipo==='receita'&&!l.pago);
  const pintar=()=>{
    const b=CF.busca.toLowerCase().trim(), bd=b.replace(/\D/g,''), h=hoje();
    let C=S.clientes.filter(c=> CF.ativo==='' || String(c.ativo!==false?1:0)===CF.ativo);
    if(CF.monit) C=C.filter(c=>!!c.monitorar_djen===(CF.monit==='sim'));
    if(CF.tipo) C=C.filter(c=>(c.tipo||'PF')===CF.tipo);
    if(CF.cidade) C=C.filter(c=>c.cidade===CF.cidade);
    if(CF.uf) C=C.filter(c=>c.uf===CF.uf);
    if(CF.comProc==='sim') C=C.filter(c=>procsDoCli(c.id).some(procAtivo)); else if(CF.comProc==='qualquer') C=C.filter(c=>procsDoCli(c.id).length); else if(CF.comProc==='nao') C=C.filter(c=>!procsDoCli(c.id).length);
    if(CF.etq) C=C.filter(c=>procsDoCli(c.id).some(p=>(p.etiquetas||[]).includes(CF.etq)));
    if(CF.aReceber==='sim') C=C.filter(c=>aRec(c).length); else if(CF.aReceber==='atraso') C=C.filter(c=>aRec(c).some(l=>(l.vencimento||l.data)<h));
    if(CF.cad) C=C.filter(c=>(c.created_at||'').slice(0,10)>=addDias(h,-Number(CF.cad)));
    const FAM=/aliment|fam[ií]lia|guarda|div[oó]rcio|investiga[cç][aã]o de paternidade|regulamenta[cç][aã]o de visita|ECA|inf[aâ]ncia/i;
    if(CF.rep==='revisar') C=C.filter(c=>(c.tipo||'PF')==='PF' && !c.nascimento && !c.representante_id && procsDoCli(c.id).some(p=>FAM.test((p.acao||'')+' '+(p.vara||''))));
    else if(CF.rep==='sem') C=C.filter(c=>precisaRep(c) && !c.representante_id);
    else if(CF.rep==='com') C=C.filter(c=>precisaRep(c)); else if(CF.rep==='resp') C=C.filter(c=>pacsDoCli(c.id).length);
    if(CF.aniv==='mes') C=C.filter(c=>c.nascimento && c.nascimento.slice(5,7)===h.slice(5,7));
    else if(CF.aniv==='prox') C=C.filter(c=>{ if(!c.nascimento) return false; for(let i=0;i<=15;i++){ if(addDias(h,i).slice(5)===c.nascimento.slice(5)) return true; } return false; });
    if(b) C=C.filter(c=>buscaOk(nomeCliExib(c)+' '+(c.apelido||'')+' '+(c.cidade||'')+' '+(c.email||'')+' '+(c.bairro||'')+' '+(c.profissao||''),b) || (bd && ((c.documento||'').replace(/\D/g,'').includes(bd) || [c.telefone,...telsExtra(c).map(t=>t.tel)].join(' ').replace(/\D/g,'').includes(bd))));
    C.sort(CF.ordem==='recentes'?(a,b)=>(b.created_at||'').localeCompare(a.created_at||''):CF.ordem==='procs'?(a,b)=>pacsDoCli(b.id).length-pacsDoCli(a.id).length:(a,b)=>a.nome.localeCompare(b.nome));
    $('#cfN').textContent=C.length+' cliente(s)'; CLI_FILTRADOS=C;
    $('#cfBody').innerHTML = C.map(c=>{ const aR=aRec(c).reduce((s,l)=>s+Number(l.valor),0);
      return `<tr style="cursor:pointer" onclick="abrirCliente('${c.id}')"><td><b>${esc(c.nome)}</b>${c.apelido?' <span class="muted">('+esc(c.apelido)+')</span>':''}${c.tipo==='PJ'?' <span class="pill neu">PJ</span>':''}${c.ativo===false?' <span class="pill neu">inativo</span>':''}${c.monitorar_djen?' <span class="pill mon" title="Publicações buscadas todo dia no DJEN">monitorado</span>':''}${precisaRep(c)?(c.representante_id?` <span class="pill neu" title="Representado por ${esc(nomeCli(c.representante_id))}">${(c.tipo||'PF')==='PJ'?'PJ':'menor'}</span><br><span class="muted" style="font-size:12.5px">rep. ${esc(nomeCliPuro(c.representante_id))}${c.representante_qualidade?' ('+esc(c.representante_qualidade)+')':''}</span>`:' <span class="pill late">sem representante</span>'):''}</td><td>${esc(c.documento||'')}</td><td>${c.telefone?'<b>'+esc(c.telefone)+'</b>':''}${telsExtra(c).length?` <span class="muted" title="${esc(telsExtra(c).map(t=>t.tel+(t.desc?' ('+t.desc+')':'')).join(', '))}">+${telsExtra(c).length}</span>`:''}${c.email?'<br><span class="muted">'+esc(c.email)+'</span>':''}</td><td>${esc(c.cidade||'')}${c.uf?'/'+esc(c.uf):''}</td><td class="num" title="${esc(pacsDoCli(c.id).map(x=>x.nome).join(', '))}">${pacsDoCli(c.id).length||''}</td>${verFin()?`<td class="num">${aR?brl(aR):''}</td>`:''}</tr>`; }).join('') || '<tr><td colspan="6" class="empty">Nenhum cliente com esses filtros.</td></tr>';
  };
  const liga={cfRep:'rep',cfMo:'monit',cfA:'ativo',cfT:'tipo',cfCid:'cidade',cfUf:'uf',cfP:'comProc',cfE:'etq',cfR:'aReceber',cfC:'cad',cfAn:'aniv',cfO:'ordem'};
  Object.entries(liga).forEach(([id,k])=>{ if($('#'+id)) $('#'+id).onchange=()=>{ CF[k]=$('#'+id).value; pintar(); }; });
  $('#cfLimpa').onclick=()=>{ Object.assign(CF,CF0(),{busca:CF.busca}); VIEWS.p_clientes(); };
  $('#cfB').oninput=()=>{ CF.busca=$('#cfB').value; pintar(); };
  pintar(); $('#cfB').focus();
};
let CLI_FILTRADOS=[];
/* colunas disponíveis para exportar/imprimir a lista de clientes */
function colunasCliente(){
  const h=hoje(), rep=c=>byId(S.clientes,c.representante_id), ab=c=>S.lanc.filter(l=>l.cliente_id===c.id&&l.tipo==='receita'&&!l.pago);
  const cols=[
    ['nome','Nome',c=>nomeCliExib(c)],['tipo','Tipo',c=>c.tipo||'PF'],['doc','CPF / CNPJ',c=>c.documento||''],['rg','RG',c=>[c.rg,c.orgao_rg].filter(Boolean).join(' ')],
    ['nasc','Nascimento',c=>fdata(c.nascimento)||''],['nac','Nacionalidade',c=>generoTexto(c,c.nacionalidade||'')],['ec','Estado civil',c=>generoTexto(c,c.estado_civil||'')],
    ['prof','Profissão',c=>generoTexto(c,c.profissao||'')],['tel','Telefone',c=>[c.telefone,...telsExtra(c).map(t=>t.tel+(t.desc?' ('+t.desc+')':''))].filter(Boolean).join(', ')],['email','E-mail',c=>c.email||''],
    ['end','Endereço',c=>c.endereco||montarEndereco(c)||''],['cid','Cidade/UF',c=>[c.cidade,c.uf].filter(Boolean).join('/')],['cep','CEP',c=>c.cep||''],
    ['rep','Representante',c=>rep(c)?[rep(c).nome,c.representante_qualidade].filter(Boolean).join(' · '):''],
    ['npac','Nº de pacientes',c=>pacsDoCli(c.id).length],['pacs','Pacientes',c=>pacsDoCli(c.id).map(x=>x.nome).join('; ')],
    ['sit','Situação',c=>c.ativo===false?'Inativo':'Ativo'],['cad','Cadastrado em',c=>fdata((c.created_at||'').slice(0,10))],['obs','Observações',c=>c.obs||'']];
  if(verFin()) cols.push(['arec','A receber',c=>Math.round(ab(c).reduce((a,l)=>a+Number(l.valor),0)*100)/100,true],['atr','Em atraso',c=>Math.round(ab(c).filter(l=>(l.vencimento||l.data)<h).reduce((a,l)=>a+Number(l.valor),0)*100)/100,true]);
  return cols;
}
const COLS_PRESET={contato:['nome','doc','tel','email','cid'],cadastro:['nome','doc','rg','nasc','ec','prof','end'],pacientes:['nome','doc','tel','pacs'],financeiro:['nome','doc','tel','arec','atr'],tudo:null};
function filtrosClienteTexto(){ const P0=CF0(), nomes={ativo:'Situação',tipo:'Tipo',cidade:'Cidade',uf:'UF',comProc:'Processos',aReceber:'Valores',etq:'Etiqueta',cad:'Cadastro (dias)',aniv:'Aniversário',rep:'Representação',monit:'Monitoramento',busca:'Busca'};
  const vals={ativo:{'1':'ativos','0':'inativos','':'ativos e inativos'},comProc:{sim:'com processo ativo',qualquer:'com algum processo',nao:'sem processos'},aReceber:{sim:'com valores a receber',atraso:'com parcelas em atraso'},aniv:{mes:'aniversariantes do mês',prox:'aniversário nos próximos 15 dias'},monit:{sim:'só monitorados no DJEN',nao:'não monitorados'}};
  return Object.keys(nomes).filter(k=>CF[k]!==P0[k]||k==='ativo').filter(k=>CF[k]!==''||k==='ativo').map(k=>nomes[k]+': '+(vals[k]?.[CF[k]]??CF[k])).join(' · '); }
/* ===== relatório de lista (clientes, processos): escolha de colunas, Excel ou PDF com layout próprio ===== */
function relatorioLista({modo, itens, cols, presets, filtrosTxt, lsKey, padrao, titulo, arquivo, largas=[]}){
  if(!itens.length){ toast('Nenhum item na lista para exportar.'); return; }
  let sel=lsGet(lsKey,padrao).split(',').filter(k=>cols.some(c=>c[0]===k));
  abrirModal(`<h3>${modo==='pdf'?'Imprimir / PDF':'Exportar Excel'} · ${itens.length} ${esc(titulo.toLowerCase().replace('relatório de ',''))}</h3>
  <p class="muted" style="margin-top:0;font-size:12.5px">${esc(filtrosTxt)}</p>
  <div class="row" style="margin-bottom:8px;flex-wrap:wrap"><span class="muted">Modelos:</span>${presets.map(([k,t])=>`<button class="btn sm" type="button" data-cp="${k}">${t}</button>`).join('')}<button class="btn sm" type="button" data-cp="*">Todas as colunas</button></div>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px 12px" id="cpBox">${cols.map(([k,t])=>`<label class="chk" style="margin:2px 0"><input type="checkbox" value="${k}" ${sel.includes(k)?'checked':''}> ${esc(t)}</label>`).join('')}</div>
  ${modo==='pdf'?`<div class="row" style="margin-top:12px;flex-wrap:wrap"><span class="muted">Página:</span><label class="chk" style="margin:0"><input type="radio" name="cpOri" value="auto" checked> Automática</label><label class="chk" style="margin:0"><input type="radio" name="cpOri" value="portrait"> Retrato</label><label class="chk" style="margin:0"><input type="radio" name="cpOri" value="landscape"> Paisagem</label></div>`:''}
  <div class="err" id="cpErr"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="cpOk">${modo==='pdf'?'Gerar PDF / imprimir':'Baixar Excel'}</button></div>`,{medio:true});
  document.querySelectorAll('[data-cp]').forEach(b=>b.onclick=()=>{ const k=b.dataset.cp, p=k==='*'?null:(presets.find(x=>x[0]===k)||[])[2]; document.querySelectorAll('#cpBox input').forEach(i=>i.checked=!p||p.includes(i.value)); });
  $('#cpOk').onclick=()=>{
    const ks=[...document.querySelectorAll('#cpBox input:checked')].map(i=>i.value); if(!ks.length){ $('#cpErr').textContent='Escolha ao menos uma coluna.'; return; }
    lsSet(lsKey,ks.join(',')); const usa=cols.filter(c=>ks.includes(c[0]));
    if(modo==='excel'){
      const rows=itens.map(x=>Object.fromEntries(usa.map(([k,t,f])=>[t,f(x)])));
      const wb=XLSX.utils.book_new(); const ws=XLSX.utils.json_to_sheet(rows);
      ws['!cols']=usa.map(([k,t])=>({wch:Math.min(50,Math.max(t.length+2,...rows.map(r=>String(r[t]??'').length+1)))}));
      XLSX.utils.book_append_sheet(wb,ws,arquivo.slice(0,30));
      XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([[titulo+' · Consultório Dra. Dalila Soares'],['Gerado em',new Date().toLocaleString('pt-BR')],['Total',itens.length],['Filtros',filtrosTxt]]),'Filtros');
      XLSX.writeFile(wb,`${arquivo} ${hoje()}.xlsx`); modalSujo=false; fecharModal(); return;
    }
    let ori=document.querySelector('input[name=cpOri]:checked').value; if(ori==='auto') ori=usa.length>5||ks.some(k=>largas.includes(k))?'landscape':'portrait';
    const td=(v,num)=>`<td class="${num?'n':''}">${num?(v===''||v==null?'':brl(v)):esc(String(v??''))}</td>`;
    const html=`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(arquivo)} ${hoje()}</title><style>
      @page{size:A4 ${ori};margin:12mm}
      body{font-family:"Segoe UI",system-ui,sans-serif;color:#1d2430;font-size:${usa.length>7?'9':'10.5'}pt;margin:0}
      header{display:flex;align-items:center;gap:14px;border-bottom:2px solid #173b7d;padding-bottom:8px;margin-bottom:10px}
      header img{height:34px} header h1{font-size:14pt;margin:0;color:#173b7d} header .sub{font-size:8.5pt;color:#5f6670}
      table{width:100%;border-collapse:collapse} thead{display:table-header-group}
      th{background:#eef2f8;color:#173b7d;text-align:left;font-size:8pt;text-transform:uppercase;letter-spacing:.03em;padding:5px 6px;border-bottom:1px solid #c9d3e3}
      td{padding:4px 6px;border-bottom:1px solid #e6e9ef;vertical-align:top} tr{page-break-inside:avoid} tbody tr:nth-child(even) td{background:#fafbfd}
      td:first-child{font-weight:600;white-space:nowrap} td.n,th.n{text-align:right;white-space:nowrap}
      footer{margin-top:8px;font-size:8pt;color:#8a919b}
    </style></head><body>
      <header><div style="font-weight:600;color:#2E3F75;font-size:13px;line-height:1.2">Dra. Dalila Soares<br><span style="font-size:9px;letter-spacing:.3em;color:#4D63A8">PEDIATRIA</span></div><div><h1>${esc(titulo)}</h1><div class="sub">${itens.length} registro(s) · ${esc(filtrosTxt)} · gerado em ${new Date().toLocaleString('pt-BR')}</div></div></header>
      <table><thead><tr>${usa.map(([k,t,f,num])=>`<th class="${num?'n':''}">${esc(t)}</th>`).join('')}</tr></thead>
      <tbody>${itens.map(x=>`<tr>${usa.map(([k,t,f,num])=>td(f(x),num)).join('')}</tr>`).join('')}</tbody></table>
      <footer>Consultório Dra. Dalila Soares · documento de uso interno, contém dados pessoais (LGPD)</footer></body></html>`;
    modalSujo=false; fecharModal();
    const fr=document.createElement('iframe'); fr.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
    fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close();
    const go=()=>{ fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(()=>fr.remove(),60000); };
    const img=fr.contentDocument.querySelector('img'); if(img && !img.complete){ img.onload=go; img.onerror=go; } else setTimeout(go,200);
  };
}
window.exportarClientes = (modo='pdf') => relatorioLista({modo, itens:CLI_FILTRADOS, cols:colunasCliente(),
  presets:[['contato','Contatos',COLS_PRESET.contato],['cadastro','Dados cadastrais',COLS_PRESET.cadastro],['pacientes','Responsáveis e pacientes',COLS_PRESET.pacientes],...(verFin()?[['financeiro','Financeiro',COLS_PRESET.financeiro]]:[])],
  filtrosTxt:filtrosClienteTexto(), lsKey:'fbb_cli_cols', padrao:'nome,doc,tel,cid,pacs', titulo:'Relatório de clientes', arquivo:'Clientes', largas:['end','pacs','rep']});
/* processos */
let PROC_FILTRADOS=[];
function colunasProcesso(){
  const proxEv=p=>(S.eventos||[]).filter(e=>e.processo_id===p.id&&!e.concluido&&e.data>=hoje()).sort((a,b)=>a.data.localeCompare(b.data))[0];
  return [
    ['num','Número',p=>p.numero||'sem nº'],['cli','Cliente',p=>nomeCli(p.cliente_id)],['acao','Ação / classe',p=>p.acao||''],['polo','Polo do cliente',p=>p.polo||''],
    ['parte','Parte contrária',p=>p.parte_contraria||''],['sit','Situação',p=>STATUS_PROC[p.status]||p.status||''],['sis','Sistema',p=>p.sistema||''],['trib','Tribunal',p=>p.tribunal||''],
    ['com','Comarca',p=>p.comarca||''],['vara','Juízo / vara',p=>p.vara||''],['dist','Distribuição',p=>fdata(p.distribuicao)||''],['valor','Valor da causa',p=>p.valor_causa==null?'':Number(p.valor_causa),true],
    ['etq','Etiquetas',p=>(p.etiquetas||[]).join(', ')],['sig','Segredo de justiça',p=>p.segredo?'Sim':''],['vinc','Números vinculados',p=>(p.numeros_vinculados||[]).map(v=>typeof v==='string'?v:[v.numero,v.tipo].filter(Boolean).join(' ')).join('; ')],
    ['uand','Último andamento',p=>{ const a=ultimoAnd(p.id); return a?fdata(a.data)+' · '+(a.descricao||a.tipo||''):''; }],
    ['prox','Próximo prazo/compromisso',p=>{ const e=proxEv(p); return e?fdata(e.data)+' · '+(e.titulo||''):''; }],['obs','Observações',p=>p.obs||'']];
}
function filtrosProcessoTexto(){ const P0=PF0(), nomes={status:'Situação',cliente:'Cliente',comarca:'Comarca',tribunal:'Tribunal',sistema:'Sistema',polo:'Polo',etqs:'Etiquetas',sigilo:'Sigilo',distDe:'Distribuídos de',distAte:'até',semAnd:'Sem andamento (dias)',prazo:'Prazos',numero:'Número',busca:'Busca'};
  return Object.keys(nomes).filter(k=>JSON.stringify(PF[k])!==JSON.stringify(P0[k])||k==='status').map(k=>{ let v=PF[k]; if(k==='cliente') v=nomeCli(v); else if(k==='status') v=v==='ativos'?'ativos':v===''?'todas':(STATUS_PROC[v]||v); else if(Array.isArray(v)) v=v.join(', '); else if(/^\d{4}-\d\d-\d\d$/.test(v)) v=fdata(v); return v===''?null:nomes[k]+': '+v; }).filter(Boolean).join(' · '); }
window.exportarProcessos = (modo='pdf') => relatorioLista({modo, itens:PROC_FILTRADOS, cols:colunasProcesso(),
  presets:[['basico','Básico',['num','cli','acao','sit','com']],['forum','Fórum',['num','cli','trib','com','vara','sis']],['andamento','Andamento',['num','cli','sit','uand','prox']],['partes','Partes',['num','cli','polo','parte','acao']]],
  filtrosTxt:filtrosProcessoTexto(), lsKey:'fbb_proc_cols', padrao:'num,cli,acao,sit,com', titulo:'Relatório de processos', arquivo:'Processos', largas:['vara','uand','prox','vinc','obs','parte']});
window.abrirCliente = id => { S.cliAtual=id; S.view='p_cliente'; render(); window.scrollTo(0,0); };

VIEWS.p_cliente = () => {
  const c=byId(S.clientes,S.cliAtual); if(!c){ S.view='p_clientes'; return render(); }
  const P=procsDoCli(c.id), L=S.lanc.filter(l=>l.cliente_id===c.id && l.tipo!=='transferencia');
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  const E=S.eventos.filter(e=>!e.concluido && (e.cliente_id===c.id || P.some(p=>p.id===e.processo_id))).sort((a,b)=>a.data.localeCompare(b.data));
  const K=S.contratos.filter(k=>k.cliente_id===c.id);
  const campo=(r,v)=>v?`<div class="list-item"><span class="muted" style="width:150px">${r}</span><span class="grow">${esc(v)}</span></div>`:'';
  const campoH=(r,v)=>v?`<div class="list-item"><span class="muted" style="width:150px">${r}</span><span class="grow">${v}</span></div>`:''; // valor já montado em HTML
  $('#view').innerHTML = `
  <div class="filters"><button class="btn" onclick="S.view='p_clientes';render()">‹ Clientes</button><span class="grow"></span>
    ${pode('clientes','editar')?`<button class="btn" onclick="formCliente('${c.id}')">Editar cadastro</button>`:''}
    ${pode('clientes','editar')&&(c.tipo||'PF')==='PF'&&!precisaRep(c)?`<button class="btn" onclick="formCliente(null,()=>{render();},{representante_id:'${c.id}'})">+ Paciente</button>`:''}
    ${ehDono()?`<button class="btn" onclick="S.area='fin';lsSet('fbb_area','fin');S.escopo='escritorio';formLanc(null,{tipo:'receita',cliente_id:'${c.representante_id||c.id}',descricao:'Consulta${precisaRep(c)?' · '+esc(c.nome).replace(/'/g,'')+'':''}'});render()">Lançar receita</button>`:''}</div>
  <div class="grid g2">
    <div class="card"><div style="font-size:22px;font-weight:700;line-height:1.25;margin-bottom:10px">${esc(c.nome)}${c.apelido?` <span class="muted" style="font-size:15px;font-weight:400">(${esc(c.apelido)})</span>`:''}${c.justica_gratuita?' <span class="pill neu" style="font-size:12px;vertical-align:middle">justiça gratuita</span>':''}</div><h3>Cadastro</h3>
      ${campo('CPF / CNPJ',c.documento)}${campo('RG',c.rg?(c.rg+(c.orgao_rg?' · '+c.orgao_rg:'')):'')}${campo('Nacionalidade',c.nacionalidade)}${campo('Estado civil',c.estado_civil)}${campo('Profissão',c.profissao)}
      ${campo('Nascimento',fdata(c.nascimento))}${campo('Naturalidade',[c.naturalidade,c.naturalidade_uf].filter(Boolean).join('/'))}${campoH('Filiação',[c.nome_mae?'Mãe: '+esc(c.nome_mae):'',c.nome_pai?'Pai: '+esc(c.nome_pai):''].filter(Boolean).join('<br>'))}${campoH(telsExtra(c).length?'Telefones':'Telefone',[c.telefone?'<b>'+esc(c.telefone)+'</b>':'',...telsExtra(c).map(t=>esc(t.tel)+(t.desc?' <span class="muted">('+esc(t.desc)+')</span>':''))].filter(Boolean).join('<br>'))}${campo('E-mail',c.email)}${campo('E-mail secundário',c.email2)}${campoH('Cônjuge / companheiro(a)',c.conjuge_id&&byId(S.clientes,c.conjuge_id)?`<a style="cursor:pointer;text-decoration:underline" onclick="abrirCliente('${c.conjuge_id}')">${esc(byId(S.clientes,c.conjuge_id).nome)}</a>`:esc(c.conjuge_nome||''))}${campo('Regime de bens',c.regime_bens)}${campo('Casamento / união',fdata(c.data_casamento))}${campo('PIS / NIT',c.pis_nit)}${campo('CTPS',c.ctps)}${campo('Banco',c.banco)}${campo('Chave Pix',c.chave_pix)}${campo('Como chegou',[c.origem_cliente,c.indicado_por].filter(Boolean).join(': '))}${campo('Endereço',c.endereco)}${campo('Cidade',c.cidade)}${campo('Observações',c.obs)}${campo('Monitorar publicações',c.monitorar_djen?'Sim, busca diária no DJEN pelo nome':'')}${precisaRep(c)?campoH((c.tipo||'PF')==='PJ'?'Representante (assina)':'Representante legal', c.representante_id?`<a style="cursor:pointer;text-decoration:underline" onclick="abrirCliente('${c.representante_id}')">${esc(nomeCli(c.representante_id))}</a> · ${esc(c.representante_qualidade||'')}`:'<span class="neg">não informado</span>'):''}${S.clientes.some(x=>x.representante_id===c.id)?campoH('Representa',S.clientes.filter(x=>x.representante_id===c.id).map(x=>`<a style="cursor:pointer;text-decoration:underline" onclick="abrirCliente('${x.id}')">${esc(x.nome)}</a>`).join(', ')):''}
      ${!c.cpf && !c.documento && !c.representante_id?'<p class="muted">Cadastro incompleto: preencha CPF e endereço para emitir nota fiscal.</p>':''}</div>
    <div>
      ${repDeCli(c)?`<div class="card"><h3>Responsável</h3><div class="list-item" style="cursor:pointer" onclick="abrirCliente('${repDeCli(c).id}')"><span class="grow"><b>${esc(repDeCli(c).nome)}</b>${c.representante_qualidade?' <span class="muted">('+esc(c.representante_qualidade)+')</span>':''}<br><span class="muted">${esc(repDeCli(c).documento||'sem CPF')}${repDeCli(c).telefone?' · '+esc(repDeCli(c).telefone):''}</span></span></div><p class="muted" style="font-size:12.5px;margin:8px 0 0">A nota fiscal sai em nome do responsável (tomador), com o nome do paciente na descrição.</p></div>`
        :`<div class="card"><h3>Pacientes (${pacsDoCli(c.id).length})</h3>${pacsDoCli(c.id).map(x=>`<div class="list-item" style="cursor:pointer" onclick="abrirCliente('${x.id}')"><span class="grow"><b>${esc(x.nome)}</b><br><span class="muted">${x.nascimento?fdata(x.nascimento)+' · '+idadeTxt(x.nascimento):'sem data de nascimento'}</span></span></div>`).join('')||'<div class="empty">Nenhum paciente ligado a este cadastro.</div>'}</div>`}
      ${verFin()?`<div class="card" style="margin-top:14px"><h3>Financeiro do cliente</h3>
        <div class="grid g3"><div class="kpi"><div class="lbl">Recebido</div><div class="val pos">${brl(sum(L.filter(l=>l.tipo==='receita'&&l.pago)))}</div></div>
        <div class="kpi"><div class="lbl">A receber</div><div class="val">${brl(sum(L.filter(l=>l.tipo==='receita'&&!l.pago)))}</div></div>
        <div class="kpi"><div class="lbl">Notas fiscais</div><div class="val">${L.filter(l=>l.tipo==='receita'&&l.nf_emitida).length}</div></div></div></div>`:''}
      ${false?`<div class="card" style="margin-top:14px"><h3>Contratos gerados</h3>${K.map(k=>`<div class="list-item"><span class="grow">${esc(k.modelo||'Contrato')} <span class="muted">nº ${esc(k.numero||'')} · ${fdata(k.created_at.slice(0,10))}</span></span>${k.total&&verFin()?'<b>'+brl(k.total)+'</b>':''}</div>`).join('')}</div>`:''}
    </div>
  </div>`;
};

/* ---------- representação (menor, incapaz, pessoa jurídica) ---------- */
const QUALIDADES_REP = ['sua mãe','seu pai','sua genitora','seu genitor','sua tutora','seu tutor','sua curadora','seu curador','sua guardiã','seu guardião','seu sócio-administrador','sua sócia-administradora','seu administrador','sua administradora','seu diretor','sua diretora','seu representante legal','sua representante legal'];
const idadeDe = nasc => { if(!nasc) return null; const h=new Date(), d=new Date(nasc+'T12:00'); let a=h.getFullYear()-d.getFullYear(); const m=h.getMonth()-d.getMonth(); if(m<0||(m===0&&h.getDate()<d.getDate())) a--; return a; };
const idadeTxt = nasc => { const a=idadeDe(nasc); if(a===null) return ''; if(a>=1) return a+(a===1?' ano':' anos'); const h=new Date(), d=new Date(nasc+'T12:00'); const m=(h.getFullYear()-d.getFullYear())*12+h.getMonth()-d.getMonth()-(h.getDate()<d.getDate()?1:0); return Math.max(0,m)+(m===1?' mês':' meses'); };
const ehMenor = c => c && (c.tipo||'PF')==='PF' && (idadeDe(c.nascimento)??99) < 18;
const precisaRep = c => c && ((c.tipo||'PF')==='PJ' || ehMenor(c) || c.incapaz);
/* gênero: o do cadastro; se vazio, deduz pela nacionalidade/estado civil ("brasileira") ou pelo primeiro nome */
const NOMES_M_A = /^(luca|joshua|nicola|andrea|elias|jonas|josias|tobias|matias|isaias|messias|zacarias|ezequias|iuri|juca|bola)$/i;
function generoDe(c){
  if(!c) return '';
  if(c.genero==='F'||c.genero==='M') return c.genero;
  if((c.tipo||'PF')==='PJ') return '';
  const w=((c.nacionalidade||'')+' '+(c.estado_civil||'')).toLowerCase().replace(/\p{L}+\(a\)/gu,'').match(/\p{L}+/gu)||[];
  const fem=w.some(x=>/(eira|ada|ida|úva|ana|esa|ena)$/.test(x)), mas=w.some(x=>/(eiro|ado|ido|úvo|ano|ês|eno)$/.test(x));
  if(fem && !mas) return 'F'; if(mas && !fem) return 'M';
  const pn=(c.nome||'').trim().split(/\s+/)[0]||'';
  if(/a$/i.test(pn) && !NOMES_M_A.test(pn)) return 'F';
  if(/(o|os|el|il|ir|or|ur|son|ton|el|ael|ias|eus|us|i|im|in)$/i.test(pn)) return 'M';
  return '';
}
const flex = (c,m,f,a) => { const g=generoDe(c); return g==='F'?f:g==='M'?m:a; };
/* "casado(a)", "brasileiro(a)", "professor(a)" -> forma do gênero */
function generoTexto(c, txt){
  if(!txt) return txt; const g=generoDe(c); if(!g) return txt;
  return txt.replace(/(\p{L}+)o\(a\)/gu, (_,r)=>r+(g==='F'?'a':'o')).replace(/(\p{L}+)\(a\)/gu, (_,r)=>r+(g==='F'?'a':''));
}
function qualificacaoPF(c){
  const partes=[c.nacionalidade, c.estado_civil, c.profissao].filter(Boolean).map(x=>generoTexto(c,x));
  if(c.rg) partes.push(`${flex(c,'portador','portadora','portador(a)')} da Cédula de Identidade n.º ${c.rg}${c.orgao_rg?', expedida pela '+c.orgao_rg:''}`);
  if(c.documento) partes.push(`${flex(c,'inscrito','inscrita','inscrito(a)')} no CPF sob o n.º ${c.documento}`);
  if(c.endereco) partes.push(`${flex(c,'residente e domiciliado','residente e domiciliada','residente e domiciliado(a)')} na ${c.endereco}`);
  return partes.join(', ');
}
const FEM_REP = /^(m[ãa]e|genitora|tutora|curadora|guardi[ãa]|av[óo]\b|av[óo]$|tia|irm[ãa]|madrasta|s[óo]cia|administradora|diretora|presidente|procuradora|representante legal|respons[áa]vel)/i;
function qualidadeComArtigo(q){
  q=(q||'').trim(); if(!q) return 'seu representante legal';
  if(/^(seu|sua|o|a)\s/i.test(q)) return q.replace(/^o\s/i,'seu ').replace(/^a\s/i,'sua ');
  const fem = /^(m[ãa]e|genitora|tutora|curadora|guardi[ãa]|av[óo]|tia|irm[ãa]|madrasta|s[óo]cia|administradora|diretora|procuradora)/i.test(q);
  return (fem?'sua ':'seu ')+q;
}
const MARCA='\u0001';
function qualificacao(c){
  const rep=byId(S.clientes,c.representante_id), q=qualidadeComArtigo(c.representante_qualidade);
  const repTxt = rep ? `${q}, ${MARCA}${rep.nome}${MARCA}, ${qualificacaoPF(rep)}` : '';
  if((c.tipo||'PF')==='PJ') return [`pessoa jurídica de direito privado`, c.documento?`inscrita no CNPJ sob o n.º ${c.documento}`:'', c.endereco?`com sede na ${c.endereco}`:'', rep?`neste ato representada por ${repTxt}`:''].filter(Boolean).join(', ');
  if(ehMenor(c) || c.incapaz){
    const id=idadeDe(c.nascimento), relativo = c.incapaz ? false : id>=16;
    const estado = c.incapaz ? '' : (relativo?'menor púbere':'menor impúbere');
    const partes=[c.nacionalidade, estado, c.nascimento?`${flex(c,'nascido','nascida','nascido(a)')} em ${fdata(c.nascimento)}`:'', c.documento?`${flex(c,'inscrito','inscrita','inscrito(a)')} no CPF sob o n.º ${c.documento}`:''].filter(Boolean);
    if(rep) partes.push(`neste ato ${relativo?flex(c,'assistido','assistida','assistido(a)'):flex(c,'representado','representada','representado(a)')} por ${repTxt}`);
    else if(c.endereco) partes.push(`${flex(c,'residente e domiciliado','residente e domiciliada','residente e domiciliado(a)')} na ${c.endereco}`);
    return partes.join(', ');
  }
  return qualificacaoPF(c);
}
// divide a qualificação em três partes para o nome do representante sair em negrito no Word
function qualPartes(c){ const t=qualificacao(c).split(MARCA); return {qual_a:t[0]||'', rep_nome:t[1]||'', qual_b:t[2]||''}; }
function assinatura(c){
  const rep=byId(S.clientes,c.representante_id); if(!rep || !precisaRep(c)) return c.nome;
  if((c.tipo||'PF')==='PJ') return `${c.nome}\n${rep.nome} (${qualidadeComArtigo(c.representante_qualidade).replace(/^(seu|sua) /,'')})`;
  const relativo = !c.incapaz && (idadeDe(c.nascimento)??0)>=16;
  return `${c.nome}\n${relativo?flex(c,'assistido','assistida','assistido(a)'):flex(c,'representado','representada','representado(a)')} por ${rep.nome}`;
}
window.formCliente = (id, aoSalvar, pre={}) => {
  const c = id ? byId(S.clientes,id) : {...pre, tipo:'PF',nome:'',genero:'',nacionalidade:'brasileiro(a)',estado_civil:'',profissao:'',rg:'',orgao_rg:'PCMG',documento:'',nascimento:'',telefone:'',email:'',endereco:'',cidade:'',obs:'',ativo:true};
  abrirModal(`<h3 style="display:flex;align-items:center;gap:10px">${id?'Editar':'Novo'} cliente<span style="flex:1"></span><button class="btn sm hidden" id="kPjeBtn" type="button" title="Cole o quadro de partes do PJe ou do eproc para preencher nome e CPF/CNPJ">📋 Colar do PJe</button></h3>
  <div class="s4 hidden" id="kPjeBox" style="display:none;border:1px solid var(--line);background:var(--bg);border-radius:8px;padding:10px 12px;margin-bottom:12px">
    <div class="muted" style="font-size:12.5px;margin-bottom:6px">No PJe, abra os detalhes do processo, selecione o quadro <b>Polo ativo / Polo passivo</b>, copie (Ctrl+C) e cole aqui (Ctrl+V). Depois clique na parte que é este cliente.</div>
    <textarea id="kPjeTxt" rows="4" style="width:100%" placeholder="Cole aqui o quadro de partes"></textarea>
    <div id="kPjeLista" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"></div>
  </div>
  <div class="fgrid">
    <label class="f"><span id="kDocL">CPF</span><input id="kDoc" value="${esc(c.documento||'')}" placeholder="CPF ou CNPJ" inputmode="numeric" ${id?'':'autofocus'}></label>
    <div class="s3" id="kDocSt" style="align-self:end;margin-bottom:14px;font-size:13px"></div>
    <label class="f"><span>Tipo</span><select id="kTipo"><option value="PF">Pessoa física</option><option value="PJ">Pessoa jurídica</option></select></label>
    <label class="f"><span>Gênero (para os documentos)</span><select id="kGen"><option value="">—</option><option value="F">Feminino</option><option value="M">Masculino</option></select></label>
    <label class="f s2"><span>Nome completo</span><input id="kNome" value="${esc(c.nome)}" style="font-weight:700;font-size:15px"></label>
    <label class="f"><span>Apelido / como é conhecido</span><input id="kApel" value="${esc(c.apelido||'')}"></label>
    <label class="f"><span>Nascimento</span><input id="kNasc" type="date" value="${c.nascimento||''}"></label>
    <label class="f kPF"><span>Naturalidade (cidade / UF)</span><div style="display:flex;gap:6px"><input id="kNat" value="${esc(c.naturalidade||'')}" placeholder="Ex.: Diamantina" style="flex:1;min-width:0"><select id="kNatUf" style="width:72px;flex:none" title="UF"><option value="">UF</option>${UFS.map(u=>`<option ${(c.naturalidade_uf||'')===u?'selected':''}>${u}</option>`).join('')}</select></div></label>
    <label class="f s2 kPF"><span>Nome da mãe</span><input id="kMae" value="${esc(c.nome_mae||'')}"></label>
    <label class="f s2 kPF"><span>Nome do pai</span><input id="kPai" value="${esc(c.nome_pai||'')}"></label>
    <label class="f"><span>RG</span><input id="kRg" value="${esc(c.rg||'')}"></label>
    <label class="f"><span>Órgão expedidor</span><input id="kOrg" value="${esc(c.orgao_rg||'')}" placeholder="PCMG"></label>
    <label class="f"><span>Nacionalidade</span><input id="kNac" value="${esc(c.nacionalidade||'')}" list="dlNac"><datalist id="dlNac"><option value="brasileiro"><option value="brasileira"></datalist></label>
    <label class="f"><span>Estado civil</span><select id="kEc"><option value="">—</option>${(ESTADOS_CIVIS.includes(c.estado_civil||'')||!c.estado_civil?ESTADOS_CIVIS:[c.estado_civil,...ESTADOS_CIVIS]).map(e=>`<option ${(c.estado_civil||'')===e?'selected':''}>${esc(e)}</option>`).join('')}</select></label>
    <label class="f s2 kPF kCas"><span>Cônjuge / companheiro(a) cadastrado</span><select id="kConj"><option value="">— nenhum ou não cadastrado —</option>${S.clientes.filter(x=>x.id!==id && (x.tipo||'PF')==='PF').sort((a,b)=>a.nome.localeCompare(b.nome)).map(x=>`<option value="${x.id}" ${c.conjuge_id===x.id?'selected':''}>${esc(x.nome)}</option>`).join('')}</select></label>
    <label class="f s2 kPF kCas"><span>ou nome do cônjuge (se não for cliente)</span><input id="kConjNome" value="${esc(c.conjuge_nome||'')}"></label>
    <label class="f s2 kPF kCas"><span>Regime de bens</span><input id="kRegime" list="dlRegime" value="${esc(c.regime_bens||'')}"><datalist id="dlRegime">${REGIMES_BENS.map(r=>`<option value="${r}">`).join('')}</datalist></label>
    <label class="f kPF kCas"><span>Data do casamento / união</span><input id="kDtCas" type="date" value="${c.data_casamento||''}"></label>
    <label class="f s2"><span>Profissão</span><input id="kProf" value="${esc(c.profissao||'')}"></label>
    <label class="f"><span>Telefone principal</span><input id="kTel" value="${esc(c.telefone||'')}" style="font-weight:700"></label>
    <label class="f s2"><span>E-mail</span><input id="kEmail" value="${esc(c.email||'')}"></label>
    <label class="f s2"><span>E-mail secundário</span><input id="kEmail2" value="${esc(c.email2||'')}"></label>
    <label class="chk" style="align-self:end;margin-bottom:14px"><input type="checkbox" id="kAtivo" ${c.ativo!==false?'checked':''}> Cliente ativo</label>
    <label class="chk hidden" style="align-self:end;margin-bottom:14px" title="Busca diariamente no DJEN publicações em nome deste cliente, inclusive em processos em que você ainda não está habilitado"><input type="checkbox" id="kMon" ${c.monitorar_djen?'checked':''}> Monitorar publicações</label>
    <div class="s4" style="margin:-4px 0 10px"><div id="kTels" style="display:grid;gap:6px"></div><button type="button" class="btn sm" id="kTelMais" style="margin-top:6px">+ outro telefone</button></div>
    <div class="hidden">
    <label class="f"><span>PIS / NIT</span><input id="kPis" value="${esc(c.pis_nit||'')}" inputmode="numeric"></label>
    <label class="f"><span>CTPS (número e série)</span><input id="kCtps" value="${esc(c.ctps||'')}"></label></div>
    <div class="s4 muted" style="font-size:12px;text-transform:uppercase;margin:6px 0 6px;border-top:1px solid var(--line);padding-top:10px">Atendimento</div>
    <label class="f hidden"><span>Banco</span><input id="kBanco" value="${esc(c.banco||'')}" placeholder="Ex.: Banco do Brasil"></label>
    <label class="f hidden"><span>Chave Pix</span><input id="kPix" value="${esc(c.chave_pix||'')}"></label>
    <label class="f"><span>Como chegou ao consultório</span><select id="kOrigem"><option value="">—</option>${ORIGENS_CLI.map(o=>`<option ${c.origem_cliente===o?'selected':''}>${o}</option>`).join('')}</select></label>
    <label class="f"><span>Indicado por / detalhe</span><input id="kIndic" value="${esc(c.indicado_por||'')}"></label>
    <label class="chk s4 hidden" style="margin-bottom:10px"><input type="checkbox" id="kJG" ${c.justica_gratuita?'checked':''}> Beneficiário de justiça gratuita (lembrar da declaração de hipossuficiência)</label>
    <div class="s4 muted" style="font-size:12px;text-transform:uppercase;margin:6px 0 6px;border-top:1px solid var(--line);padding-top:10px">Endereço <span id="kCepSt" style="text-transform:none;margin-left:8px">Digite o CEP para preencher o endereço.</span></div>
    <label class="f"><span>CEP</span><input id="kCep" value="${esc(c.cep||'')}" placeholder="00000-000" inputmode="numeric"></label>
    <label class="f"><span>Tipo de logradouro</span><select id="kTipoLog"><option value="">—</option>${TIPOS_LOG.map(t=>`<option ${c.tipo_logradouro===t?'selected':''}>${t}</option>`).join('')}</select></label>
    <label class="f s2"><span>Logradouro</span><input id="kLog" value="${esc(c.logradouro||'')}" placeholder="Ex.: Safira"></label>
    <label class="f"><span>Número</span><input id="kNum" value="${esc(c.numero||'')}" placeholder="s/n se não houver"></label>
    <label class="f"><span>Complemento</span><input id="kComp" value="${esc(c.complemento||'')}" placeholder="Apto, casa, sala..."></label>
    <label class="f"><span>Bairro</span><input id="kBai" value="${esc(c.bairro||'')}"></label>
    <label class="f"><span>Cidade</span><input id="kCid" value="${esc(c.cidade||'')}"></label>
    <label class="f"><span>UF</span><select id="kUf"><option value="">—</option>${UFS.map(u=>`<option ${(c.uf||'')===u?'selected':''}>${u}</option>`).join('')}</select></label>
    <div class="s2 muted" id="kEndPrev" style="font-size:12.5px;align-self:end;margin-bottom:14px"></div>
    ${c.endereco && !c.logradouro ? `<div class="s4 muted" style="font-size:12.5px;margin:-4px 0 10px">Endereço cadastrado antes: ${esc(c.endereco)}</div>`:''}
    <div class="s4" id="kRepBox" style="border:1px solid #f0d48a;background:#fffaf0;border-radius:8px;padding:10px 12px;margin-bottom:12px">
      <div id="kRepAviso" style="font-size:13px;margin-bottom:8px"></div>
      <label class="chk" id="kIncW" style="margin-bottom:8px"><input type="checkbox" id="kInc" ${c.incapaz?'checked':''}> Maior incapaz (curatela ou interdição)</label>
      <div class="fgrid"><label class="f s2"><span id="kRepL">Representante legal</span><div class="row"><select id="kRep" class="grow" style="width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:7px"><option value="">— escolha —</option>${S.clientes.filter(x=>x.id!==id && (x.tipo||'PF')==='PF').map(x=>`<option value="${x.id}" ${x.id===c.representante_id?'selected':''}>${esc(x.nome)}${x.documento?' · '+esc(x.documento):''}</option>`).join('')}</select><button class="btn sm" type="button" id="kRepNovo">Novo</button></div></label>
      <label class="f s2"><span>Qualidade (como aparece no documento)</span><input id="kRepQ" list="dlRepQ" value="${esc(c.representante_qualidade||'')}" placeholder="Ex.: sua mãe, seu sócio-administrador"><datalist id="dlRepQ">${QUALIDADES_REP.map(x=>`<option value="${x}">`).join('')}</datalist></label></div>
      <div class="muted" style="font-size:12px">O responsável é cadastrado como cliente (pessoa física), com CPF e endereço próprios: é o tomador da nota fiscal.</div></div>
    <label class="f s4"><span>Observações</span><textarea id="kObs" rows="2">${esc(c.obs||'')}</textarea></label>
  </div>
  <div class="err" id="kErr"></div>
  <div class="modal-actions">${id&&pode('clientes','excluir')?'<button class="btn danger" id="kDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="kOk">Salvar</button></div>`, {largo:true});
  $('#kTipo').value=c.tipo||'PF'; $('#kGen').value=c.genero||'';
  // cônjuge, regime e data do casamento só aparecem para casado(a) ou em união estável
  const mostraConj=()=>{ const ok=$('#kTipo').value!=='PJ' && /casad|uni[aã]o/i.test($('#kEc').value); document.querySelectorAll('#modalBox .kCas').forEach(e=>e.classList.toggle('hidden',!ok)); };
  const ajusta=()=>{ const pj=$('#kTipo').value==='PJ'; $('#kDocL').textContent = pj?'CNPJ':'CPF'; document.querySelectorAll('#modalBox .kPF').forEach(e=>e.classList.toggle('hidden',pj)); mostraConj();
    const idade=idadeDe($('#kNasc').value), menor=!pj && idade!==null && idade<18, inc=!pj && $('#kInc').checked;
    $('#kIncW').classList.toggle('hidden', pj || menor);
    const mostra = pj || menor || inc || !!$('#kRep').value;
    $('#kRepBox').style.display='block';
    $('#kRepL').textContent = pj?'Sócio / representante':'Responsável (pai, mãe, tutor)';
    $('#kRepAviso').innerHTML = pj ? '<b>Pessoa jurídica:</b> informe o sócio ou administrador que representa a empresa e assina os documentos.'
      : menor ? `<b>Paciente menor de idade (${idadeTxt($('#kNasc').value)}):</b> informe o responsável. A nota fiscal sai em nome dele.`
      : inc ? '<b>Maior incapaz:</b> informe o curador (responsável).' : 'Paciente criança: preencha a data de nascimento e escolha o responsável (pai, mãe ou outro), que é quem recebe a nota.';
    $('#kRepBox').querySelector('.fgrid').style.display = mostra?'':'none';
    $('#kRepBox').style.borderColor = mostra?'#f0d48a':'var(--line)'; $('#kRepBox').style.background = mostra?'#fffaf0':'#fafbfc';
    if(pj && !$('#kRepQ').value) $('#kRepQ').value='seu sócio-administrador'; };
  // colar quadro de partes do PJe/eproc: o sistema lê nome e CPF/CNPJ e preenche
  const semAc=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
  const lerPartes=txt=>{ const out=[]; let polo='';
    String(txt||'').split(/\r?\n/).forEach(l0=>{ const l=l0.trim(); if(!l) return;
      if(/^polo\s+(ativo|passivo)/i.test(l)){ polo=/ativo/i.test(l)?'Polo ativo':'Polo passivo'; return; }
      const m=l.match(/^(.+?)\s+-\s+(CPF|CNPJ)\s*:?\s*([\d.\/\-]{11,20})\s*(?:\(([^)]+)\))?/i) || l.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
      if(!m) return;
      const comDoc=m.length>4 && /CPF|CNPJ/i.test(m[2]||''), papel=(comDoc?m[4]:m[2])||'';
      if(/ADVOGAD|PROCURADOR|DEFENSOR|OAB/i.test(papel+' '+l)) return;
      out.push({nome:m[1].trim(), tipoDoc:comDoc?m[2].toUpperCase():'', doc:comDoc?m[3]:'', papel:papel.trim(), polo});
    });
    return out; };
  const tit=n=>n.toLowerCase().replace(/(^|\s)(\S)/g,(a,b,c)=>b+c.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g,m=>m.toLowerCase());
  // nome parecido: mesmas palavras, aceitando 1 letra de diferença em cada uma (ex.: Brant / Brandt)
  const lev=(a,b)=>{ if(Math.abs(a.length-b.length)>1) return 2; let i=0,j=0,d=0; while(i<a.length&&j<b.length){ if(a[i]===b[j]){i++;j++;continue;} if(++d>1) return 2; if(a.length>b.length) i++; else if(b.length>a.length) j++; else {i++;j++;} } return d+(a.length-i)+(b.length-j); };
  const parecido=(x,y)=>{ const A=semAc(x).split(' ').filter(w=>w.length>2), B=semAc(y).split(' ').filter(w=>w.length>2); if(!A.length||A.length!==B.length) return semAc(x)===semAc(y); return A.every((w,i)=>lev(w,B[i])<=1); };
  const aplicar=p=>{ if(!$('#kNome').value.trim()) $('#kNome').value=tit(p.nome);
    if(p.doc){ $('#kDoc').value=p.doc; $('#kTipo').value=p.tipoDoc==='CNPJ'?'PJ':'PF'; ajusta(); }
    $('#kPjeLista').innerHTML=`<span style="color:var(--ok,#0a7d24);font-weight:600;font-size:13px">✓ ${p.doc?p.tipoDoc+' de '+esc(p.nome)+' preenchido no campo '+p.tipoDoc+'. Confira e clique em Salvar.':esc(p.nome)+' não tem documento no PJe.'}</span>`;
    toast(p.doc?p.tipoDoc+' preenchido. Confira e salve.':'Esta parte não tem documento no PJe.'); };
  const pintaPje=()=>{ const P=lerPartes($('#kPjeTxt').value), atual=semAc($('#kNome').value);
    const iguais=atual?P.filter(p=>parecido(p.nome,$('#kNome').value)):[];
    if(iguais.length===1){ aplicar(iguais[0]); return; }
    $('#kPjeLista').innerHTML = (P.length?'<div style="width:100%;font-size:12.5px;font-weight:600;margin-bottom:2px">Clique na parte que é este cliente:</div>':'') + (P.length ? P.map((p,i)=>`<button type="button" class="btn${atual&&(semAc(p.nome)===atual||semAc(p.nome).startsWith(atual)||atual.startsWith(semAc(p.nome)))?' pri':''}" data-i="${i}" title="${esc(p.polo)}">${esc(p.nome)} · ${p.doc?esc(p.tipoDoc+' '+p.doc):'sem documento'}${p.papel?' · '+esc(p.papel.toLowerCase()):''}</button>`).join('') : '') + (P.length?'':($('#kPjeTxt').value.trim()?'<span class="muted" style="font-size:12.5px">Não encontrei partes no texto colado. Copie o quadro inteiro de Polo ativo / Polo passivo.</span>':''));
    $('#kPjeLista').querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>aplicar(P[+b.dataset.i])); };
  $('#kPjeBtn').onclick=()=>{ const b=$('#kPjeBox'); b.style.display=b.style.display==='none'?'':'none'; if(b.style.display==='') $('#kPjeTxt').focus(); };
  $('#kPjeTxt').addEventListener('input',pintaPje);
  $('#kTipo').onchange=ajusta; $('#kEc').addEventListener('input',mostraConj); $('#kEc').addEventListener('change',mostraConj); $('#kNasc').addEventListener('change',ajusta); $('#kInc').onchange=ajusta; $('#kRep').onchange=ajusta; ajusta();
  $('#kRepNovo').onclick=()=>{ const est=coletar(); formCliente(null, novo=>{ formCliente(id, aoSalvar); setTimeout(()=>{ restaurar(est); $('#kRep').innerHTML+= ''; if(![...$('#kRep').options].some(o=>o.value===novo.id)) $('#kRep').add(new Option(novo.nome, novo.id)); $('#kRep').value=novo.id; ajusta(); },50); }); };
  $('#kGen').onchange=()=>{ const g=$('#kGen').value, n=$('#kNac'); if(/^brasileir/.test(n.value)||!n.value) n.value = g==='F'?'brasileira':g==='M'?'brasileiro':'brasileiro(a)'; };
  $('#kTel').onblur=()=>{ $('#kTel').value=mascaraTel($('#kTel').value); };
  // telefones adicionais: um por linha, com descrição opcional (recado, WhatsApp, trabalho...)
  const addTel=(t={})=>{ const d=document.createElement('div'); d.className='row kTelX'; d.style.gap='8px';
    d.innerHTML=`<input class="kTelN" placeholder="Outro telefone" value="${esc(t.tel||'')}" style="width:190px;padding:8px 10px;border:1px solid var(--line);border-radius:7px"><input class="kTelD" placeholder="Descrição (ex.: recado, WhatsApp, trabalho)" value="${esc(t.desc||'')}" style="flex:1;max-width:380px;padding:8px 10px;border:1px solid var(--line);border-radius:7px"><button type="button" class="btn sm" title="Remover">✕</button>`;
    d.querySelector('.kTelN').onblur=e=>{ e.target.value=mascaraTel(e.target.value); }; d.querySelector('button').onclick=()=>d.remove(); $('#kTels').appendChild(d); return d; };
  telsExtra(c).forEach(addTel);
  $('#kTelMais').onclick=()=>addTel().querySelector('.kTelN').focus();
  const prev=()=>{ $('#kEndPrev').textContent = 'Nos documentos: ' + (montarEndereco(lerEnd()) || '—'); };
  ['kTipoLog','kLog','kNum','kComp','kBai','kCid','kUf','kCep'].forEach(i=>{ $('#'+i).addEventListener('input',prev); $('#'+i).addEventListener('change',prev); });
  const buscaCep=async()=>{ const d=$('#kCep').value.replace(/\D/g,''); if(d.length!==8) return; $('#kCep').value=d.slice(0,5)+'-'+d.slice(5); $('#kCepSt').textContent='Buscando CEP...';
    try{ const r=await fetch('https://viacep.com.br/ws/'+d+'/json/').then(x=>x.json());
      if(r.erro){ $('#kCepSt').textContent='CEP não encontrado. Preencha à mão.'; return; }
      let log=r.logradouro||'', tipo=''; const m=TIPOS_LOG.find(t=>log.toLowerCase().startsWith(t.toLowerCase()+' ')); if(m){ tipo=m; log=log.slice(m.length+1); }
      if(tipo) $('#kTipoLog').value=tipo; if(log) $('#kLog').value=log; if(r.bairro) $('#kBai').value=r.bairro; if(r.localidade) $('#kCid').value=r.localidade; if(r.uf) $('#kUf').value=r.uf;
      if(!$('#kComp').value && r.complemento) $('#kComp').value='';
      $('#kCepSt').textContent = log ? 'Endereço preenchido. Informe o número.' : 'CEP geral da cidade: informe logradouro e bairro.'; prev(); $(log?'#kNum':'#kLog').focus();
    }catch(e){ $('#kCepSt').textContent='Não foi possível consultar o CEP. Preencha à mão.'; } };
  $('#kCep').addEventListener('blur',buscaCep); $('#kCep').addEventListener('input',()=>{ if($('#kCep').value.replace(/\D/g,'').length===8) buscaCep(); });
  prev();
  // CPF/CNPJ primeiro: confere os dígitos, avisa se já existe cliente com o mesmo número e, se for CNPJ, preenche com os dados públicos da Receita
  let docOk=true, docDup=null, cnpjBuscado='';
  const buscaCnpj=async d=>{ const st=$('#kDocSt');
    st.insertAdjacentHTML('beforeend',' <span class="muted" id="kCnpjSt">Buscando dados do CNPJ na Receita...</span>');
    try{ const r=await fetch('https://brasilapi.com.br/api/cnpj/v1/'+d); if(!r.ok) throw new Error(r.status); const j=await r.json();
      const vazio=s=>!$(s).value.trim(), poe=(s,v)=>{ if(v && vazio(s)) $(s).value=v; };
      poe('#kNome', j.razao_social); poe('#kEmail', (j.email||'').toLowerCase());
      if(j.ddd_telefone_1 && vazio('#kTel')) $('#kTel').value=mascaraTel(j.ddd_telefone_1);
      if(j.cep && vazio('#kCep')) $('#kCep').value=String(j.cep).replace(/\D/g,'').replace(/^(\d{5})(\d{3})$/,'$1-$2');
      const tl=TIPOS_LOG.find(t=>t.toLowerCase()===(j.descricao_tipo_de_logradouro||'').toLowerCase()); if(tl && !$('#kTipoLog').value) $('#kTipoLog').value=tl;
      poe('#kLog', tit(j.logradouro||'')); poe('#kNum', j.numero==='SN'?'s/n':j.numero); poe('#kComp', tit(j.complemento||'')); poe('#kBai', tit(j.bairro||'')); poe('#kCid', tit(j.municipio||''));
      if(j.uf && !$('#kUf').value) $('#kUf').value=j.uf; prev();
      const sit=(j.descricao_situacao_cadastral||'').toUpperCase();
      $('#kCnpjSt').outerHTML = sit && sit!=='ATIVA' ? ` <span class="neg">Situação na Receita: ${esc(sit)}.</span> <span class="muted">Dados preenchidos, confira.</span>` : ' <span class="muted">Dados da Receita preenchidos (razão social e endereço). Confira.</span>';
    }catch(e){ const x=$('#kCnpjSt'); if(x) x.textContent='Não foi possível consultar o CNPJ agora. Preencha à mão.'; } };
  const checaDoc=async final=>{ const d=soDigitos($('#kDoc').value), st=$('#kDocSt'); docOk=true; docDup=null;
    if(!d){ st.innerHTML='<span class="muted">Comece pelo CPF ou CNPJ: o sistema confere o número e avisa se o cliente já está cadastrado.</span>'; return; }
    if(d.length!==11 && d.length!==14){ if(final){ docOk=false; st.innerHTML='<span class="neg">Número incompleto: CPF tem 11 dígitos e CNPJ, 14.</span>'; } else st.textContent=''; return; }
    const pj=d.length===14; if($('#kTipo').value!==(pj?'PJ':'PF')){ $('#kTipo').value=pj?'PJ':'PF'; ajusta(); }
    const t=tipoDoc(d);
    if(t==='invalido'){ docOk=false; st.innerHTML=`<span class="neg">✕ ${pj?'CNPJ':'CPF'} inválido: os dígitos não conferem. Confira o número.</span>`; return; }
    const dup=clienteComDoc(S.clientes,d,id);
    if(dup){ docDup=dup; st.innerHTML=`<span class="neg">⚠ Este ${t.toUpperCase()} já está cadastrado para <b>${esc(dup.nome)}</b>.</span> <button type="button" class="btn sm" id="kDupAbrir">Abrir esse cadastro</button>`;
      $('#kDupAbrir').onclick=()=>{ modalSujo=false; fecharModal(); abrirCliente(dup.id); }; return; }
    st.innerHTML=`<span style="color:var(--ok)">✓ ${t.toUpperCase()} válido</span>`;
    if(final && t==='cnpj' && !id && cnpjBuscado!==d){ cnpjBuscado=d; await buscaCnpj(d); }
    if(final && t==='cpf' && cpfBuscado!==d && !$('#kNome').value.trim()){ cpfBuscado=d; await buscaCpf(d); } };
  // CPF: o nome completo vem da Receita, pela mesma consulta que o Emissor Nacional faz (acesso com o certificado do consultório)
  let cpfBuscado='';
  const buscaCpf=async d=>{ $('#kDocSt').insertAdjacentHTML('beforeend',' <span class="muted" id="kCpfSt">Buscando o nome na Receita...</span>');
    try{ const r=await chamaNfse({acao:'consultar_cpf',cpf:d}); const x=$('#kCpfSt');
      if(r.nome && !$('#kNome').value.trim()){ $('#kNome').value=r.nome; if(x) x.outerHTML=' <span class="muted">Nome preenchido pela Receita. Confira.</span>'; }
      else if(x) x.remove();
    }catch(e){ const x=$('#kCpfSt'); if(x){ x.className='neg'; x.textContent=' '+e.message; } } };
  $('#kDoc').addEventListener('input',()=>checaDoc(false));
  $('#kDoc').addEventListener('blur',()=>{ $('#kDoc').value=mascaraDoc($('#kDoc').value); checaDoc(true); });
  checaDoc(false);
  function coletar(){ const o={}; document.querySelectorAll('#modalBox input, #modalBox select, #modalBox textarea').forEach(e=>{ if(e.id) o[e.id]= e.type==='checkbox'?e.checked:e.value; }); return o; }
  function restaurar(o){ Object.entries(o).forEach(([k,v])=>{ const e=document.getElementById(k); if(!e) return; if(e.type==='checkbox') e.checked=v; else e.value=v; }); }
  $('#kOk').onclick = async () => {
    const row={representante_id:$('#kRep').value||null, representante_qualidade:$('#kRepQ').value.trim()||null, incapaz:$('#kTipo').value==='PF' && $('#kInc').checked, tipo:$('#kTipo').value,genero:$('#kGen').value||null,nome:$('#kNome').value.trim(),documento:mascaraDoc($('#kDoc').value.trim())||null,nascimento:$('#kNasc').value||null,rg:$('#kRg').value.trim()||null,orgao_rg:$('#kOrg').value.trim()||null,
      apelido:$('#kApel').value.trim()||null,email2:$('#kEmail2').value.trim()||null,conjuge_id:$('#kTipo').value==='PF'?($('#kConj').value||null):null,conjuge_nome:$('#kConjNome').value.trim()||null,regime_bens:$('#kRegime').value.trim()||null,data_casamento:$('#kDtCas').value||null,pis_nit:$('#kPis').value.trim()||null,ctps:$('#kCtps').value.trim()||null,banco:$('#kBanco').value.trim()||null,chave_pix:$('#kPix').value.trim()||null,origem_cliente:$('#kOrigem').value||null,indicado_por:$('#kIndic').value.trim()||null,justica_gratuita:$('#kJG').checked,
      nacionalidade:$('#kNac').value.trim()||null,naturalidade:$('#kNat').value.trim()||null,naturalidade_uf:$('#kNatUf').value||null,nome_mae:$('#kMae').value.trim()||null,nome_pai:$('#kPai').value.trim()||null,estado_civil:$('#kEc').value.trim()||null,profissao:$('#kProf').value.trim()||null,telefone:mascaraTel($('#kTel').value.trim())||null,telefones_extra:[...document.querySelectorAll('#kTels .kTelX')].map(d=>({tel:mascaraTel(d.querySelector('.kTelN').value.trim()),desc:d.querySelector('.kTelD').value.trim()})).filter(t=>t.tel),email:$('#kEmail').value.trim()||null,
      ...lerEnd(), ativo:$('#kAtivo').checked,monitorar_djen:$('#kMon').checked,obs:$('#kObs').value.trim()||null};
    row.endereco = montarEndereco(row) || (c.endereco && !row.logradouro ? c.endereco : null);
    if(!row.nome){ $('#kErr').textContent='Informe o nome.'; return; }
    if(precisaRep(row) && !row.representante_id && !$('#kOk').dataset.ok){ $('#kErr').innerHTML = (row.tipo==='PJ'?'Pessoa jurídica':'Paciente menor ou incapaz')+' sem responsável: a nota fiscal não poderá ser emitida até informar. Clique em Salvar de novo para salvar assim mesmo.'; $('#kOk').dataset.ok='1'; return; }
    // CPF/CNPJ: número precisa ser válido e não pode existir em outro cliente (o banco também impede)
    if(row.documento && tipoDoc(row.documento)==='invalido'){ checaDoc(true); $('#kErr').textContent='CPF/CNPJ inválido: confira o número antes de salvar.'; $('#kDoc').focus(); return; }
    const dup=clienteComDoc(S.clientes,row.documento,id);
    if(dup){ checaDoc(true); $('#kErr').innerHTML='Não é possível salvar: já existe cliente cadastrado com este CPF/CNPJ (<b>'+esc(dup.nome)+'</b>).'; toast('CPF/CNPJ já cadastrado para '+dup.nome+'.'); return; }
    let novo;
    if(id){ await q(sb.from('clientes').update(row).eq('id',id)); Object.assign(c,row); novo=c; }
    else { const d=await q(sb.from('clientes').insert(row).select()); S.clientes.push(d[0]); novo=d[0]; }
    S.clientes.sort((a,b)=>a.nome.localeCompare(b.nome));
    fecharModal(); toast('Cliente salvo.');
    if(aoSalvar) aoSalvar(novo); else render();
  };
  if(id&&$('#kDel')) $('#kDel').onclick=()=>confirmar('Excluir este cliente? Os processos dele também serão excluídos. Os lançamentos financeiros continuam, sem o vínculo. Se ele apenas encerrou o atendimento, prefira desmarcar "Cliente ativo".', async()=>{
    await q(sb.from('clientes').delete().eq('id',id));
    S.clientes=S.clientes.filter(x=>x.id!==id); const pids=S.processos.filter(p=>p.cliente_id===id).map(p=>p.id);
    S.processos=S.processos.filter(p=>p.cliente_id!==id); S.andamentos=S.andamentos.filter(a=>!pids.includes(a.processo_id));
    S.lanc.forEach(l=>{ if(l.cliente_id===id){l.cliente_id=null;l.processo_id=null;} });
    S.view='p_clientes'; render(); });
};

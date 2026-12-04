/* ================= PAINÉIS PERSONALIZÁVEIS ================= */
const PREF = {};
async function carregarPrefs(){ try{ const r=await sb.from('preferencias').select('chave,valor'); if(!r.error) r.data.forEach(x=>PREF[x.chave]=x.valor); }catch(e){} }
function lerPref(k){ if(k in PREF) return PREF[k]; try{ return JSON.parse(lsGet('fbb_pref_'+k,'null')); }catch(e){ return null; } }
async function salvarPref(k,v){ PREF[k]=v; lsSet('fbb_pref_'+k, JSON.stringify(v)); try{ await sb.from('preferencias').upsert({user_id:S.user.id, chave:k, valor:v, updated_at:new Date().toISOString()}); }catch(e){} }
const WIDGETS = {};      // WIDGETS[grupo][id] = {t, tam:'kpi'|'card'|'full', f:(cfg)=>html, depois?:(cfg,el)=>void}
const PAINEL_PADRAO = {};
const CUSTOM = {};       // CUSTOM[grupo] = {render(cfg), form(cfg)->html, ler()->cfg, ir(cfg)}
const grupoPainel = nome => nome==='proc' ? 'proc' : 'fin';
let painelSeq = 0;
function painelRender(nome){
  const g=grupoPainel(nome), W=WIDGETS[g];
  let cfg = lerPref('painel_'+nome) || PAINEL_PADRAO[nome];
  // os cartões saíram do quadro de saldos: garante o quadro próprio dos cartões logo depois dele
  if(cfg.some(c=>c.id==='saldos'&&c.on!==false) && !cfg.some(c=>c.id==='cartoes_lim')){ cfg=cfg.slice(); cfg.splice(cfg.findIndex(c=>c.id==='saldos')+1,0,{id:'cartoes_lim'}); }
  const itens = cfg.filter(c=>c.on!==false).map(c=>({c, w: c.custom ? CUSTOM[g].widget(c) : W[c.id]})).filter(x=>x.w && (!x.w.ok || x.w.ok()));
  const span = t => t==='card' ? 'grid-column:span 2' : t==='full' ? 'grid-column:1/-1' : '';
  $('#view').innerHTML = `${S.area==='fin'?avisoPrevistos():''}<div class="row no-print" style="margin-bottom:10px"><span class="grow"></span><button class="btn sm" onclick="personalizarPainel('${nome}')">⚙ Personalizar painel</button></div>
  <div class="grid g4" id="painelGrid">${itens.map((x,i)=>{ const tam=x.c.tam||x.w.tam, clic=x.w.ir&&tam==='kpi'; return `<div class="card ${tam==='kpi'?'kpi':''}" id="pw${i}" style="${span(tam)};${clic?'cursor:pointer':''}" ${clic?`onclick="if(!event.target.closest('button,a,input'))painelIr('${nome}',${i})"`:''}>${x.w.f(x.c)}</div>`; }).join('') || '<div class="card empty" style="grid-column:1/-1">Painel vazio. Clique em "Personalizar painel" para escolher o que aparece.</div>'}</div>`;
  window._painelItens = itens;
  itens.forEach((x,i)=>{ if(x.w.depois) x.w.depois(x.c, $('#pw'+i)); });
}
window.painelIr = (nome,i) => { const x=window._painelItens[i]; if(x?.w.ir) x.w.ir(x.c); };
window.personalizarPainel = nome => {
  const g=grupoPainel(nome), W=WIDGETS[g];
  let cfg = JSON.parse(JSON.stringify(lerPref('painel_'+nome) || PAINEL_PADRAO[nome]));
  Object.keys(W).forEach(id=>{ if(!cfg.some(c=>c.id===id)) cfg.push({id, on:false}); });
  cfg = cfg.filter(c=>c.custom || (W[c.id] && (!W[c.id].ok || W[c.id].ok())));
  const TAM = {kpi:'Número', card:'Médio', full:'Largura total'};
  abrirModal(`<h3>Personalizar painel</h3>
  <p class="muted" style="margin-top:-6px">Marque o que quer ver, mude a ordem com as setas e crie indicadores próprios.</p>
  <div id="ppLista" style="max-height:52vh;overflow:auto;border:1px solid var(--line);border-radius:8px"></div>
  <div class="row" style="margin-top:10px"><button class="btn" id="ppNovo">+ Novo indicador</button><span class="grow"></span><button class="btn" id="ppPadrao">Restaurar padrão</button></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="ppOk">Salvar</button></div>`);
  const nomeW = c => c.custom ? (c.titulo||'Indicador') : W[c.id].t;
  const pinta = () => { $('#ppLista').innerHTML = cfg.map((c,i)=>{ const w=c.custom?null:W[c.id]; const tam=c.tam||(w?w.tam:'kpi');
    return `<div class="list-item" style="padding:7px 10px"><input type="checkbox" data-on="${i}" ${c.on!==false?'checked':''}><span class="grow">${esc(nomeW(c))}${c.custom?' <span class="pill neu">meu indicador</span>':''}</span>
    <select data-tam="${i}" style="padding:3px 6px">${Object.entries(TAM).filter(([k])=>c.custom||w?.tam!=='kpi'||k==='kpi').map(([k,v])=>`<option value="${k}" ${tam===k?'selected':''}>${v}</option>`).join('')}</select>
    <button class="btn sm" data-up="${i}" ${i?'':'disabled'}>↑</button><button class="btn sm" data-dn="${i}" ${i<cfg.length-1?'':'disabled'}>↓</button>
    ${c.custom?`<button class="btn sm" data-ed="${i}">Editar</button><button class="btn sm danger" data-rm="${i}">✕</button>`:''}</div>`; }).join('');
    const L=$('#ppLista');
    L.querySelectorAll('[data-on]').forEach(b=>b.onchange=()=>{ cfg[+b.dataset.on].on=b.checked; });
    L.querySelectorAll('[data-tam]').forEach(b=>b.onchange=()=>{ cfg[+b.dataset.tam].tam=b.value; });
    L.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{ const i=+b.dataset.up; [cfg[i-1],cfg[i]]=[cfg[i],cfg[i-1]]; pinta(); });
    L.querySelectorAll('[data-dn]').forEach(b=>b.onclick=()=>{ const i=+b.dataset.dn; [cfg[i+1],cfg[i]]=[cfg[i],cfg[i+1]]; pinta(); });
    L.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{ cfg.splice(+b.dataset.rm,1); pinta(); });
    L.querySelectorAll('[data-ed]').forEach(b=>b.onclick=()=>editarIndicador(+b.dataset.ed));
  };
  const editarIndicador = i => {
    const atual = i==null ? {custom:true, on:true, tam:'kpi'} : cfg[i];
    const box=$('#ppLista'); box.innerHTML = `<div style="padding:12px"><h3 style="margin-top:0">${i==null?'Novo':'Editar'} indicador</h3>${CUSTOM[g].form(atual, nome)}
      <div class="row" style="margin-top:8px"><span class="grow"></span><button class="btn" id="ciVolta">Voltar</button><button class="btn pri" id="ciOk">${i==null?'Adicionar':'Aplicar'}</button></div><div class="err" id="ciErr"></div></div>`;
    if(CUSTOM[g].ligar) CUSTOM[g].ligar(atual);
    $('#ciVolta').onclick=pinta;
    $('#ciOk').onclick=()=>{ const novo=Object.assign({custom:true,on:true,tam:atual.tam||'kpi'}, CUSTOM[g].ler()); if(!novo.titulo){ $('#ciErr').textContent='Dê um nome ao indicador.'; return; } if(i==null) cfg.unshift(novo); else cfg[i]=Object.assign(cfg[i],novo); pinta(); };
  };
  $('#ppNovo').onclick=()=>editarIndicador(null);
  $('#ppPadrao').onclick=()=>{ cfg=JSON.parse(JSON.stringify(PAINEL_PADRAO[nome])).concat(cfg.filter(c=>c.custom).map(c=>Object.assign(c,{on:false}))); Object.keys(W).forEach(id=>{ if(!cfg.some(c=>c.id===id)) cfg.push({id,on:false}); }); pinta(); };
  $('#ppOk').onclick=async()=>{ await salvarPref('painel_'+nome, cfg); fecharModal(); toast('Painel salvo.'); render(); };
  pinta();
};
const kpiHtml = (lbl,val,sub='',cls='') => `<div class="lbl">${esc(lbl)}</div><div class="val ${cls}">${val}</div>${sub?`<div class="sub">${sub}</div>`:''}`;
const msHtml = (id, opts, sel=[]) => `<details class="ms" style="display:inline-block"><summary>${sel.length?sel.length+' selecionado(s)':'Todos'}</summary><div class="ms-box" id="${id}">${opts.map(([v,t])=>`<label><input type="checkbox" value="${esc(v)}" ${sel.includes(v)?'checked':''}> ${esc(t)}</label>`).join('')}</div></details>`;
const msLer = id => [...document.querySelectorAll('#'+id+' input:checked')].map(x=>x.value);

/* ---------- widgets do financeiro ---------- */
const PER_IND = {mes:'Mês selecionado', mesant:'Mês anterior', tri:'Trimestre', ano:'Ano', '12m':'Últimos 12 meses', tudo:'Todo o período', prox30:'Vencendo nos próximos 30 dias', prox7:'Vencendo nos próximos 7 dias'};
function finBase(){
  const L = lancE().filter(l=>l.tipo!=='transferencia'); const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  const doMes=L.filter(l=>ym(l.data)===S.mes), rec=doMes.filter(l=>l.tipo==='receita'), desp=doMes.filter(l=>l.tipo==='despesa');
  const pend=L.filter(l=>!l.pago), venc=pend.filter(l=>(l.vencimento||l.data)<hoje());
  const contas=contasE().filter(c=>c.ativo && c.tipo!=='cartao');
  return {L,sum,doMes,rec,desp,pend,venc,contas};
}
WIDGETS.fin = {
  saldo:{t:'Saldo em contas',tam:'kpi',f:()=>{ const {contas}=finBase(); const s=contas.reduce((a,c)=>a+saldoConta(c),0); const {pend,sum}=finBase(); const proj=s+sum(pend.filter(l=>l.tipo==='receita'))-sum(pend.filter(l=>l.tipo==='despesa'&&byId(S.contas,l.conta_id)?.tipo!=='cartao')); return kpiHtml('Saldo em contas',brl(s),'após receber e pagar o pendente: '+brl(proj),s<0?'neg':''); }},
  rec_mes:{t:'Receitas do mês',tam:'kpi',f:()=>{ const {rec,sum}=finBase(); return kpiHtml('Receitas do mês',brl(sum(rec)),brl(sum(rec.filter(l=>l.pago)))+' recebido'); }, ir:()=>{ relLimpar('lanc'); LF.tipo='receita'; S.view='lancamentos'; render(); }},
  desp_mes:{t:'Despesas do mês',tam:'kpi',f:()=>{ const {desp,sum}=finBase(); return kpiHtml('Despesas do mês',brl(sum(desp)),brl(sum(desp.filter(l=>l.pago)))+' pago'); }, ir:()=>{ relLimpar('lanc'); LF.tipo='despesa'; S.view='lancamentos'; render(); }},
  // resultado do mês: o que de fato entrou menos o que saiu; o previsto (incluindo o que ainda vai entrar/sair) fica embaixo
  res_mes:{t:'Resultado do mês',tam:'kpi',f:()=>{ const {L,rec,desp,sum}=finBase(); const noMes=l=>l.pago && ym(l.data_pagamento||l.data)===S.mes;
    const real=sum(L.filter(l=>l.tipo==='receita'&&noMes(l)))-sum(L.filter(l=>l.tipo==='despesa'&&noMes(l))), prev=sum(rec)-sum(desp);
    return kpiHtml('Resultado do mês',brl(real),'realizado · previsto '+brl(prev),real<0?'neg':'pos'); }},
  a_receber:{t:'Total a receber',tam:'kpi',f:()=>{ const {pend,sum}=finBase(); return kpiHtml('Total a receber',brl(sum(pend.filter(l=>l.tipo==='receita')))); }, ir:()=>{ relLimpar('pend'); PDF.tipo='receita'; S.view='pendentes'; render(); }},
  a_pagar:{t:'Total a pagar',tam:'kpi',f:()=>{ const {pend,sum}=finBase(); return kpiHtml('Total a pagar',brl(sum(pend.filter(l=>l.tipo==='despesa')))); }, ir:()=>{ relLimpar('pend'); PDF.tipo='despesa'; S.view='pendentes'; render(); }},
  vencidos:{t:'Vencidos',tam:'kpi',f:()=>{ const {venc,sum}=finBase(); return kpiHtml('Vencidos',venc.length,brl(sum(venc)),venc.length?'neg':''); }, ir:()=>{ relLimpar('pend'); PDF.sit='vencido'; S.view='pendentes'; render(); }},
  graf_fluxo:{t:'Gráfico: receitas e despesas, 12 meses',tam:'card',f:()=>`<h3>Receitas e despesas, últimos 12 meses</h3><div class="chart-box"><canvas></canvas></div>`, depois:(c,el)=>{
    const {L,sum}=finBase(); const meses=[]; for(let i=11;i>=0;i--) meses.push(ym(addMeses(S.mes+'-01',-i)));
    graficos.push(new Chart(el.querySelector('canvas'),{type:'bar',data:{labels:meses.map(m=>MES_C[+m.slice(5)-1]+'/'+m.slice(2,4)),datasets:[
      {label:'Receitas',data:meses.map(m=>sum(L.filter(l=>l.tipo==='receita'&&ym(l.data)===m))),backgroundColor:CORES[0],borderRadius:4,borderSkipped:'bottom',maxBarThickness:16},
      {label:'Despesas',data:meses.map(m=>sum(L.filter(l=>l.tipo==='despesa'&&ym(l.data)===m))),backgroundColor:CORES[1],borderRadius:4,borderSkipped:'bottom',maxBarThickness:16}]},options:optsBar()})); }},
  graf_cat:{t:'Gráfico: despesas do mês por categoria',tam:'card',f:()=>`<h3>Despesas do mês por categoria</h3><div class="chart-box"><canvas></canvas></div>`, depois:(c,el)=>graficoCat(el,'despesa')},
  graf_cat_rec:{t:'Gráfico: receitas do mês por categoria',tam:'card',f:()=>`<h3>Receitas do mês por categoria</h3><div class="chart-box"><canvas></canvas></div>`, depois:(c,el)=>graficoCat(el,'receita')},
  prox_venc:{t:'Lista: próximos vencimentos',tam:'card',f:()=>{ const {pend}=finBase(); const prox=pend.filter(l=>(l.vencimento||l.data)>=hoje()).sort((a,b)=>(a.vencimento||a.data).localeCompare(b.vencimento||b.data)).slice(0,8); return `<h3>Próximos vencimentos</h3>${prox.length?prox.map(itemPend).join(''):'<div class="empty">Nada pendente.</div>'}`; }},
  lista_venc:{t:'Lista: vencidos',tam:'card',f:()=>{ const {venc}=finBase(); return `<h3 class="${venc.length?'neg':''}">Vencidos</h3>${venc.slice(0,10).map(itemPend).join('')||'<div class="empty">Nada vencido.</div>'}`; }},
  saldos:{t:'Lista: saldos por conta',tam:'card',f:()=>{ const cs=contasE().filter(c=>c.ativo&&c.tipo!=='cartao'); const tot=cs.reduce((a,c)=>a+saldoConta(c),0);
    return `<h3>Saldos por conta</h3>${cs.map(c=>`<div class="list-item"><span class="grow">${esc(c.nome)} <span class="muted">· ${tipoContaNome(c.tipo)}</span></span><b class="${saldoConta(c)<0?'neg':''}">${brl(saldoConta(c))}</b></div>`).join('') || '<div class="empty">Cadastre suas contas em "Contas e categorias".</div>'}
    ${cs.length>1?`<div class="list-item" style="border-top:2px solid var(--line)"><span class="grow"><b>Total</b></span><b class="${tot<0?'neg':''}">${brl(tot)}</b></div>`:''}`; }},
  cartoes_lim:{t:'Lista: cartões de crédito',tam:'card',f:()=>{ const cs=contasE().filter(c=>c.ativo&&c.tipo==='cartao'); return `<h3>Cartões de crédito</h3>${cs.map(c=>{ const u=limiteUsado(c), L=Number(c.limite)||0, pct=L?Math.min(100,Math.max(0,u/L*100)):0;
      const tot=m=>Math.max(0,itensFatura(c,m).filter(l=>!l.pago).reduce((a,l)=>a+(l.tipo==='despesa'?1:-1)*Number(l.valor),0));
      const mA=mesFatura(c,hoje()), mF=ym(addMeses(mA+'-01',-1)), fechada=vencFatura(c,mF)>=hoje()?tot(mF):0;
      const info=(fechada?`fechada ${brl(fechada)} vence ${fdata(vencFatura(c,mF)).slice(0,5)} · `:'')+`atual ${brl(tot(mA))} vence ${fdata(vencFatura(c,mA)).slice(0,5)}`;
      return `<div class="list-item" style="display:block"><div class="row"><span class="grow"><b>${esc(c.nome)}</b><br><span class="muted" style="font-size:12px">fatura ${info}</span></span><span>${linhaCartao(c)}</span></div>${L?`<div style="height:6px;background:#e6e8ec;border-radius:4px;margin-top:6px"><div style="height:6px;width:${pct}%;background:${pct>85?'#c62828':'var(--accent)'};border-radius:4px"></div></div><div class="muted" style="font-size:12px;margin-top:3px">Limite total ${brl(L)}</div>`:''}</div>`; }).join('')||'<div class="empty">Nenhum cartão cadastrado.</div>'}`; }, ir:()=>{ S.view='cartoes'; render(); }},
  atraso_cli:{t:'Lista: clientes em atraso',tam:'card',ok:()=>S.escopo==='escritorio',f:()=>{ const {venc}=finBase(); const por={}; venc.filter(l=>l.tipo==='receita').forEach(l=>{ const k=l.cliente_id||'—'; por[k]=(por[k]||0)+Number(l.valor); });
    return `<h3>Clientes em atraso</h3>${Object.entries(por).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([id,v])=>`<div class="list-item"><span class="grow">${esc(id==='—'?'Sem cliente':nomeCli(id))}</span><b class="neg">${brl(v)}</b></div>`).join('')||'<div class="empty">Ninguém em atraso.</div>'}`; }},
};
function graficoCat(el, tipo){
  const {doMes}=finBase(); const por={}; doMes.filter(l=>l.tipo===tipo).forEach(l=>{ const k=nomeCat(l.categoria_id)||'Sem categoria'; por[k]=(por[k]||0)+Number(l.valor); });
  let pares=Object.entries(por).sort((a,b)=>b[1]-a[1]);
  if(pares.length>8){ const resto=pares.slice(7).reduce((s,p)=>s+p[1],0); pares=pares.slice(0,7).concat([['Outras',resto]]); }
  if(!pares.length){ el.querySelector('.chart-box').innerHTML=`<div class="empty">Sem ${tipo==='receita'?'receitas':'despesas'} neste mês.</div>`; return; }
  graficos.push(new Chart(el.querySelector('canvas'),{type:'doughnut',data:{labels:pares.map(p=>p[0]),datasets:[{data:pares.map(p=>p[1]),backgroundColor:pares.map((p,i)=>p[0]==='Outras'&&i===7?OUTROS:CORES[i]),borderColor:'#fff',borderWidth:2}]},
    options:{maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'right',labels:{boxWidth:10,color:'#5f6670'}},tooltip:{callbacks:{label:c=>' '+c.label+': '+brl(c.raw)}}}}}));
}
const PADRAO_FIN = ['saldo','rec_mes','desp_mes','res_mes','a_receber','a_pagar','vencidos','graf_fluxo','graf_cat','prox_venc','saldos','cartoes_lim'].map(id=>({id}));
PAINEL_PADRAO.pessoal = PADRAO_FIN; PAINEL_PADRAO.escritorio = PADRAO_FIN.concat([{id:'atraso_cli'}]);
function finFiltrar(c){
  let L=lancE().filter(l=>l.tipo!=='transferencia'); const h=hoje();
  if(c.tipo) L=L.filter(l=>l.tipo===c.tipo);
  if(c.sit==='pago') L=L.filter(l=>l.pago); else if(c.sit==='aberto') L=L.filter(l=>!l.pago); else if(c.sit==='vencido') L=L.filter(l=>!l.pago&&(l.vencimento||l.data)<h);
  if(c.cats?.length) L=L.filter(l=>c.cats.includes(l.categoria_id||'∅'));
  if(c.clis?.length) L=L.filter(l=>c.clis.includes(l.cliente_id||'∅'));
  if(c.busca){ const b=c.busca.toLowerCase(); L=L.filter(l=>(l.descricao+' '+nomeFav(l.favorecido_id)).toLowerCase().includes(b)); }
  let de,ate;
  if(c.per==='prox30'||c.per==='prox7'){ de=h; ate=addDias(h, c.per==='prox30'?30:7); L=L.filter(l=>{ const d=l.vencimento||l.data; return d>=de&&d<=ate; }); }
  else { [de,ate]=periodoPreset(c.per||'mes'); L=L.filter(l=>l.data>=de&&l.data<=ate); }
  return {L,de,ate};
}
CUSTOM.fin = {
  widget: c => ({ t:c.titulo, tam:c.tam||'kpi',
    f: c2 => { const {L}=finFiltrar(c2); const tam=c2.tam||'kpi'; const tot=L.reduce((s,l)=>s+(c2.tipo?1:(l.tipo==='receita'?1:-1))*Number(l.valor),0);
      const val = c2.medida==='qtd' ? L.length : brl(tot);
      if(tam==='kpi') return kpiHtml(c2.titulo, val, (c2.medida==='qtd'?brl(tot):L.length+' lançamento(s)')+' · '+PER_IND[c2.per||'mes'].toLowerCase(), c2.medida!=='qtd'&&tot<0?'neg':'');
      const arr=L.slice().sort((a,b)=>(a.vencimento||a.data).localeCompare(b.vencimento||b.data));
      return `<h3>${esc(c2.titulo)} · ${val}</h3>${arr.slice(0,12).map(l=>l.pago?`<div class="list-item"><span class="grow">${esc(l.descricao)}<br><span class="muted">${fdata(l.data)}${l.cliente_id?' · '+esc(nomeCli(l.cliente_id)):''}</span></span><b>${brl(l.valor)}</b></div>`:itemPend(l)).join('')||'<div class="empty">Nada.</div>'}${arr.length>12?`<div class="muted" style="padding:6px 0">e mais ${arr.length-12}…</div>`:''}`; },
    ir: c2 => { relLimpar('lanc'); const {de,ate}=finFiltrar(c2); Object.assign(LF,{tipo:c2.tipo||'',sit:c2.sit||'',cats:c2.cats||[],clis:c2.clis||[],busca:c2.busca||'',preset:'pers',de,ate,regime:(c2.per||'').startsWith('prox')?'vencimento':'competencia'}); S.view='lancamentos'; render(); } }),
  form: (c) => { const cats=S.categorias.filter(x=>x.escopo===S.escopo).sort((a,b)=>a.nome.localeCompare(b.nome)).map(x=>[x.id,(x.tipo==='receita'?'↑ ':'↓ ')+x.nome]).concat([['∅','Sem categoria']]);
    return `<div class="fgrid">
    <label class="f s2"><span>Nome do indicador</span><input id="ciT" value="${esc(c.titulo||'')}" placeholder="Ex.: Gastos com combustível no ano"></label>
    <label class="f"><span>O que somar</span><select id="ciTipo"><option value="">Receitas menos despesas</option><option value="receita" ${c.tipo==='receita'?'selected':''}>Receitas</option><option value="despesa" ${c.tipo==='despesa'?'selected':''}>Despesas</option></select></label>
    <label class="f"><span>Situação</span><select id="ciSit"><option value="">Todas</option><option value="pago" ${c.sit==='pago'?'selected':''}>Pagos / recebidos</option><option value="aberto" ${c.sit==='aberto'?'selected':''}>Em aberto</option><option value="vencido" ${c.sit==='vencido'?'selected':''}>Vencidos</option></select></label>
    <label class="f"><span>Período</span><select id="ciPer">${Object.entries(PER_IND).map(([k,v])=>`<option value="${k}" ${(c.per||'mes')===k?'selected':''}>${v}</option>`).join('')}</select></label>
    <label class="f"><span>Mostrar</span><select id="ciMed"><option value="valor">Valor total</option><option value="qtd" ${c.medida==='qtd'?'selected':''}>Quantidade de lançamentos</option></select></label>
    <div class="f"><span style="display:block;font-size:12.5px;color:var(--ink2);margin-bottom:4px">Categorias</span>${msHtml('ciCats',cats,c.cats||[])}</div>
    ${S.escopo==='escritorio'?`<div class="f"><span style="display:block;font-size:12.5px;color:var(--ink2);margin-bottom:4px">Clientes</span>${msHtml('ciClis',S.clientes.map(x=>[x.id,x.nome]),c.clis||[])}</div>`:''}
    <label class="f s2"><span>Contendo o texto (opcional)</span><input id="ciBusca" value="${esc(c.busca||'')}" placeholder="Ex.: Posto, aluguel"></label></div>`; },
  ler: () => ({titulo:$('#ciT').value.trim(), tipo:$('#ciTipo').value, sit:$('#ciSit').value, per:$('#ciPer').value, medida:$('#ciMed').value, cats:msLer('ciCats'), clis:$('#ciClis')?msLer('ciClis'):[], busca:$('#ciBusca').value.trim()}),
};
VIEWS.painel = () => painelRender(S.escopo);

function optsBar(){
  return {maintainAspectRatio:false,interaction:{mode:'index',intersect:false},
    plugins:{legend:{position:'top',align:'end',labels:{boxWidth:10,color:'#5f6670'}},tooltip:{callbacks:{label:c=>' '+c.dataset.label+': '+brl(c.raw)}}},
    scales:{x:{grid:{display:false},ticks:{color:'#8a9099'}},y:{grid:{color:'#eef0f3'},border:{display:false},ticks:{color:'#8a9099',callback:v=>v>=1000?(v/1000).toLocaleString('pt-BR')+' mil':v}}}};
}
function itemPend(l){
  const st=statusL(l);
  return `<div class="list-item"><span class="pill ${st.cls}">${st.t}</span><span class="grow">${esc(l.descricao)}${sufParc(l)}<br><span class="muted">${fdata(l.vencimento||l.data)}${l.favorecido_id?' · '+esc(nomeFav(l.favorecido_id)):''}${l.cliente_id?' · '+esc(nomeCli(l.cliente_id)):''}</span></span><b>${brl(l.valor)}</b>${btnBoleto(l)}${ehCompraCartao(l)?'':`<button class="btn sm" onclick="baixar('${l.id}')">Baixar</button>`}<button class="btn sm" onclick="formLanc('${l.id}')">Editar</button></div>`;
}
/* ---------- BOLETOS EFÍ (só receitas do Consultório, só o dono) ---------- */
const ST_BOL = {new:'Novo',waiting:'Aguardando pagamento',link:'Aguardando',paid:'Pago',settled:'Pago (baixa manual)',identified:'Pago',unpaid:'Não pago',canceled:'Cancelado',expired:'Expirado',refunded:'Devolvido',contested:'Contestado'};
const bolAtivo = l => l.efi_charge_id && !['canceled','expired'].includes(l.boleto_status);
function btnBoleto(l){ return ''; // consultório: sem boletos Efí
  if(S.papel!=='dono' || l.escopo!=='escritorio' || l.tipo!=='receita' || (l.pago && !l.efi_charge_id)) return '';
  return bolAtivo(l) ? `<button class="btn sm" style="border-color:#2e7d32;color:#2e7d32" onclick="event.stopPropagation();boletoMenu('${l.id}')" title="${ST_BOL[l.boleto_status]||l.boleto_status||''}">Boleto ✓</button>`
    : `<button class="btn sm" onclick="event.stopPropagation();boletoMenu('${l.id}')">Boleto</button>`;
}
async function efiChamar(acao, id){
  const {data:{session}} = await sb.auth.getSession();
  const r = await fetch(SUPABASE_URL+'/functions/v1/efi',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:SUPABASE_ANON_KEY},body:JSON.stringify({acao,lancamento_id:id})});
  const d = await r.json().catch(()=>({erro:'Resposta inválida do servidor ('+r.status+').'}));
  if(!r.ok || d.erro) throw new Error(d.erro||('Erro '+r.status));
  return d;
}
async function efiCarne(ids){
  const {data:{session}} = await sb.auth.getSession();
  const r = await fetch(SUPABASE_URL+'/functions/v1/efi',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token,apikey:SUPABASE_ANON_KEY},body:JSON.stringify({acao:'carne',lancamento_ids:ids})});
  const d = await r.json().catch(()=>({erro:'Resposta inválida do servidor ('+r.status+').'}));
  if(!r.ok || d.erro) throw new Error(d.erro||('Erro '+r.status));
  return d;
}
const parcelasCarne = l => l.grupo_id ? S.lanc.filter(x=>x.grupo_id===l.grupo_id && x.escopo==='escritorio' && x.tipo==='receita' && !x.pago && !bolAtivo(x)).sort((a,b)=>(a.vencimento||a.data).localeCompare(b.vencimento||b.data)) : [];
window.carneMenu = id => {
  const l=byId(S.lanc,id), P=parcelasCarne(l), c=byId(S.clientes,l.cliente_id);
  abrirModal(`<h3>Emitir carnê · ${esc(c?.nome||'')}</h3>
  <p class="muted" style="margin-top:-6px">Todas as parcelas marcadas saem num carnê só, em um PDF. Na Efí, as parcelas do carnê têm o mesmo valor e vencem todo mês no mesmo dia da primeira; os vencimentos dos lançamentos são ajustados ao que a Efí gerar.</p>
  <div style="border:1px solid var(--line);border-radius:8px;max-height:44vh;overflow:auto">${P.map(x=>`<label class="list-item" style="cursor:pointer"><input type="checkbox" data-cid="${x.id}" checked><span class="grow">${esc(x.descricao)} <span class="muted">(${x.parcela}/${x.total_parcelas})</span><br><span class="muted">vence ${fdata(x.vencimento||x.data)}</span></span><b>${brl(x.valor)}</b></label>`).join('')}</div>
  <p class="muted" style="font-size:12.5px">Multa de 10% e juros de 1% ao mês pro rata die após cada vencimento.</p>
  <div class="err" id="cnErr"></div>
  <div class="modal-actions"><button class="btn" onclick="boletoMenu('${id}')">Voltar</button><button class="btn pri" id="cnOk">Emitir carnê</button></div>`);
  $('#cnOk').onclick=async()=>{ const ids=[...document.querySelectorAll('[data-cid]:checked')].map(x=>x.dataset.cid);
    if(ids.length<2){ $('#cnErr').textContent='Marque ao menos 2 parcelas.'; return; }
    const sel=ids.map(i=>byId(S.lanc,i)); if(new Set(sel.map(x=>Number(x.valor).toFixed(2))).size>1){ $('#cnErr').textContent='As parcelas marcadas têm valores diferentes. No carnê da Efí todas precisam ter o mesmo valor; desmarque a diferente (ex.: a entrada) e emita boleto avulso para ela.'; return; }
    $('#cnOk').disabled=true; $('#cnOk').textContent='Emitindo...';
    try{ const d=await efiCarne(ids); for(const i of ids) await recarregarLanc(i); toast('Carnê emitido com '+d.parcelas+' parcelas'+(d.ambiente==='homologacao'?' (TESTE)':'')+'.'); boletoMenu(id); render(); boletoMenu(id); }
    catch(e){ $('#cnErr').textContent=e.message; $('#cnOk').disabled=false; $('#cnOk').textContent='Emitir carnê'; } };
};
async function recarregarLanc(id){ const d=await q(sb.from('lancamentos').select('*').eq('id',id)); const i=S.lanc.findIndex(x=>x.id===id); if(d[0]&&i>=0) S.lanc[i]=d[0]; return d[0]; }
window.boletoMenu = id => {
  const l=byId(S.lanc,id), c=byId(S.clientes,l.cliente_id);
  const pinta = () => { const l=byId(S.lanc,id); const at=bolAtivo(l);
    abrirModal(`<h3>Boleto · ${esc(l.descricao)}${l.total_parcelas>1?` (${l.parcela}/${l.total_parcelas})`:''}</h3>
    <div class="list-item"><span class="grow">Cliente<br><b>${esc(c?.nome||'sem cliente')}</b>${c?.documento?' · '+esc(c.documento):''}</span><span>Valor<br><b>${brl(l.valor)}</b></span><span>Vencimento<br><b>${fdata(l.vencimento||l.data)}</b></span></div>
    ${at?`<div class="card" style="margin:12px 0;background:#f6f9f7">
      <div style="margin-bottom:6px">Situação: <b>${ST_BOL[l.boleto_status]||l.boleto_status}</b></div>
      ${l.boleto_linha?`<label class="f"><span>Linha digitável</span><div class="row"><input readonly value="${esc(l.boleto_linha)}" class="grow" style="font-family:monospace"><button class="btn" onclick="copiar('${esc(l.boleto_linha)}')">Copiar</button></div></label>`:''}
      ${l.boleto_pix?`<label class="f"><span>Pix copia e cola</span><div class="row"><input readonly value="${esc(l.boleto_pix)}" class="grow"><button class="btn" onclick="copiar(this.previousElementSibling.value)">Copiar</button></div></label>`:''}
      <div class="row">${l.boleto_carne_pdf?`<a class="btn pri" target="_blank" rel="noopener" href="${esc(l.boleto_carne_pdf)}">Abrir carnê completo</a>`:''}${l.boleto_pdf?`<a class="btn" target="_blank" rel="noopener" href="${esc(l.boleto_pdf)}">${l.efi_carnet_id?'PDF desta parcela':'Abrir PDF'}</a>`:''}${l.boleto_link?`<a class="btn" target="_blank" rel="noopener" href="${esc(l.boleto_link)}">Abrir link do boleto</a> <button class="btn" onclick="copiar('${esc(l.boleto_link)}')">Copiar link</button>`:''}</div></div>`
    :`<p class="muted">Será emitido pela Efí com multa de 10% e juros de 1% ao mês pro rata die após o vencimento. ${l.boleto_status==='canceled'?'O boleto anterior foi cancelado.':''}</p>`}
    <div class="err" id="bErr"></div>
    <div class="modal-actions">${at&&['new','waiting','unpaid','link'].includes(l.boleto_status)?`<button class="btn danger" id="bCanc" style="margin-right:auto">Cancelar ${l.efi_carnet_id?'esta parcela':'boleto'}</button>`:''}
      <button class="btn" onclick="fecharModal()">Fechar</button>
      ${at?'<button class="btn" id="bAtu">Atualizar situação</button>':`${parcelasCarne(l).length>1?`<button class="btn" onclick="carneMenu('${id}')">Emitir carnê (${parcelasCarne(l).length} parcelas)</button>`:''}<button class="btn pri" id="bEmit">Emitir boleto${parcelasCarne(l).length>1?' só desta':''}</button>`}</div>`);
    const trava=(b,t)=>{ b.disabled=true; b.textContent=t; };
    if($('#bEmit')) $('#bEmit').onclick=async()=>{ trava($('#bEmit'),'Emitindo...'); try{ const d=await efiChamar('emitir',id); await recarregarLanc(id); toast('Boleto emitido'+(d.ambiente==='homologacao'?' (ambiente de TESTE da Efí)':'')+'.'); pinta(); }catch(e){ $('#bErr').textContent=e.message; $('#bEmit').disabled=false; $('#bEmit').textContent='Emitir boleto'; } };
    if($('#bAtu')) $('#bAtu').onclick=async()=>{ trava($('#bAtu'),'Consultando...'); try{ await efiChamar('consultar',id); await recarregarLanc(id); pinta(); render(); boletoMenu(id); }catch(e){ $('#bErr').textContent=e.message; } };
    if($('#bCanc')) $('#bCanc').onclick=()=>confirmar('Cancelar este boleto na Efí? Ele deixa de poder ser pago.',async()=>{ try{ await efiChamar('cancelar',id); await recarregarLanc(id); toast('Boleto cancelado.'); render(); }catch(e){ toast(e.message); } });
  };
  pinta();
};
function difTxt(l){
  if(l.valor_original==null) return '';
  const d=Math.round((Number(l.valor)-Number(l.valor_original))*100)/100; if(Math.abs(d)<0.005) return '';
  return `<br><span style="font-size:11.5px" class="${d>0?'neg':'pos'}">previsto ${brl(l.valor_original)} · ${d>0?'+':'−'}${brl(Math.abs(d))}</span>`;
}
const tipoContaNome = t => ({corrente:'Conta corrente',poupanca:'Poupança',carteira:'Dinheiro',investimento:'Investimento',cartao:'Cartão de crédito'}[t]||t);

/* ---------- LANÇAMENTOS ---------- */
VIEWS.lancamentos = () => {
  const {L} = relDados(LF);
  const sum=t=>L.filter(l=>l.tipo===t).reduce((s,l)=>s+Number(l.valor),0);
  const acr = L.filter(l=>l.tipo==='despesa'&&l.valor_original!=null&&Number(l.valor)>Number(l.valor_original)).reduce((s,l)=>s+Number(l.valor)-Number(l.valor_original),0);
  const aberto = L.filter(l=>!l.pago&&l.tipo!=='transferencia').reduce((s,l)=>s+Number(l.valor),0);
  const foras = lancE().filter(l=>!dataValida(l.data)||(l.vencimento&&!dataValida(l.vencimento)));
  $('#view').innerHTML = painelFiltros('lanc') + `
  ${foras.length?`<div class="card no-print" style="border-color:#f3c1c1;margin-bottom:14px"><h3 class="neg">${foras.length} lançamento(s) com data fora do normal (antes de 2000)</h3>${foras.map(l=>`<div class="list-item"><span class="grow">${esc(l.descricao)}${sufParc(l)}<br><span class="muted">data ${fdata(l.data)} · vencimento ${fdata(l.vencimento)}</span></span><b>${brl(l.valor)}</b><button class="btn sm pri" onclick="formLanc('${l.id}')">Corrigir</button></div>`).join('')}</div>`:''}
  <div class="grid g4" style="margin-bottom:14px">
    ${(()=>{ const pg=t=>L.filter(l=>l.tipo===t&&l.pago).reduce((a,l)=>a+Number(l.valor),0), real=pg('receita')-pg('despesa'), prev=sum('receita')-sum('despesa');
      return `<div class="card kpi"><div class="lbl">Receitas</div><div class="val">${brl(sum('receita'))}</div><div class="sub">${brl(pg('receita'))} recebido</div></div>
    <div class="card kpi"><div class="lbl">Despesas</div><div class="val">${brl(sum('despesa'))}</div><div class="sub">${brl(pg('despesa'))} pago${acr>0.004?` · ${brl(acr)} em acréscimos`:''}</div></div>
    <div class="card kpi"><div class="lbl">Saldo realizado</div><div class="val ${real<0?'neg':'pos'}">${brl(real)}</div><div class="sub">recebido − pago · previsto ${brl(prev)}</div></div>`; })()}
    <div class="card kpi"><div class="lbl">Em aberto</div><div class="val">${brl(aberto)}</div><div class="sub">${L.length} lançamento(s) no filtro</div></div>
  </div>
  <div class="card" style="padding:0"><div class="tbl-wrap">${tabelaLanc(L)}</div></div>`;
};
function tabelaLanc(L){
  if(!L.length) return '<div class="empty">Nenhum lançamento.</div>';
  return `<table><thead><tr><th>Data</th><th>Descrição</th><th>Favorecido</th><th>Categoria</th><th>Conta</th><th>Vencimento</th><th>Situação</th><th class="num">Valor</th><th class="no-print"></th></tr></thead><tbody>
  ${L.map(l=>{ const st=statusL(l); const sinal=l.tipo==='receita'?'':l.tipo==='despesa'?'−':'⇄ ';
    return `<tr style="cursor:pointer" ondblclick="formLanc('${l.id}')"><td>${fdata(l.data)}</td><td><a style="cursor:pointer;color:inherit" onclick="formLanc('${l.id}')">${esc(l.descricao)}</a>${sufParc(l)}${l.cliente_id?`<br><span class="muted">${esc(nomeCli(l.cliente_id))}</span>`:''}</td><td>${esc(nomeFav(l.favorecido_id))}</td>
    <td>${l.tipo==='transferencia'?`<span class="muted">${entreAreas(l)?'Entre Pessoal e Consultório':'Transferência'}</span>`:esc(nomeCat(l.categoria_id))}</td>
    <td>${esc(nomeContaA(l.conta_id))}${l.tipo==='transferencia'?' → '+esc(nomeContaA(l.conta_destino_id)):''}</td>
    <td>${fdata(l.vencimento)}</td><td><span class="pill ${l.tipo==='transferencia'?'neu':st.cls}">${l.tipo==='transferencia'?'Transferência':st.t}</span></td>
    <td class="num ${l.tipo==='receita'?'pos':''}">${sinal}${brl(l.valor)}${difTxt(l)}</td>
    <td class="num no-print">${btnBoleto(l)} ${!l.pago&&!ehCompraCartao(l)?`<button class="btn sm" onclick="baixar('${l.id}')">Baixar</button> `:''}<button class="btn sm" onclick="formLanc('${l.id}')">Editar</button></td></tr>`; }).join('')}
  </tbody></table>`;
}

/* ---------- PENDENTES ---------- */
VIEWS.pendentes = () => {
  PDF.transf=false; if(!['aberto','vencido'].includes(PDF.sit)) PDF.sit='aberto';
  const L = relDados(PDF).L.filter(l=>!l.pago && l.tipo!=='transferencia');
  const venc = L.filter(l=>(l.vencimento||l.data)<hoje());
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  const bloco=(tit,arr)=>`<div class="card"><h3>${tit} · ${brl(sum(arr))}</h3>${arr.length?arr.map(itemPend).join(''):'<div class="empty">Nada aqui.</div>'}</div>`;
  $('#view').innerHTML = painelFiltros('pend') + `
  ${venc.length?`<div class="card" style="border-color:#f3c1c1;margin-bottom:14px"><h3 class="neg">Vencidos · ${brl(sum(venc))}</h3>${venc.map(itemPend).join('')}</div>`:''}
  <div class="grid g2">${bloco('A receber',L.filter(l=>l.tipo==='receita'&&!venc.includes(l)))}${bloco('A pagar',L.filter(l=>l.tipo==='despesa'&&!venc.includes(l)))}</div>`;
};

/* ---------- CARTÕES ---------- */
let CART_ABA='fatura';
const FTF0 = () => ({per:'mes', fde:'', fate:'', cde:'', cate:'', cartao:'', busca:'', cat:'', fav:'', tipo:'', sit:'', vmin:'', vmax:''});
/* meses de fatura cobertos pelo período escolhido (padrão: o mês do topo) */
function mesesFatura(){
  const m=S.mes, add=(x,n)=>ym(addMeses(x+'-01',n)); let a=m, b=m;
  if(FTF.per==='prox3') b=add(m,2); else if(FTF.per==='ult3') a=add(m,-2); else if(FTF.per==='ult6') a=add(m,-5); else if(FTF.per==='ult12') a=add(m,-11);
  else if(FTF.per==='ano'){ a=m.slice(0,4)+'-01'; b=m.slice(0,4)+'-12'; } else if(FTF.per==='pers'){ a=FTF.fde||m; b=FTF.fate||a; if(b<a){ const t=a; a=b; b=t; } }
  else if(FTF.per==='tudo'){ // da fatura mais antiga à mais recente com lançamentos nos cartões
    const fs=[]; S.lanc.forEach(l=>{ const c=byId(S.contas,l.conta_id); if(c?.tipo==='cartao' && l.tipo!=='transferencia') fs.push(mesFatura(c,l.data)); });
    if(fs.length){ fs.sort(); a=fs[0]; b=fs[fs.length-1]; } }
  const out=[]; let x=a; while(x<=b && out.length<240){ out.push(x); x=add(x,1); } return out;
}
const FTF = FTF0();
const filtraFat = L => L.filter(l=>{
  if(FTF.tipo==='compras' && l.tipo!=='despesa') return false; if(FTF.tipo==='estornos' && l.tipo!=='receita') return false;
  if(FTF.cde && l.data<FTF.cde) return false; if(FTF.cate && l.data>FTF.cate) return false;
  if(FTF.cat && (l.categoria_id||'∅')!==FTF.cat) return false;
  if(FTF.fav && (l.favorecido_id||'∅')!==FTF.fav) return false;
  const pv=l.previsto&&!l.pago;
  if(FTF.sit==='conf' && pv) return false; if(FTF.sit==='prev' && !pv) return false;
  if(FTF.sit==='parc' && !(l.total_parcelas>1)) return false; if(FTF.sit==='fixo' && !l.recorrente) return false;
  if(FTF.vmin!=='' && Number(l.valor)<Number(FTF.vmin)) return false; if(FTF.vmax!=='' && Number(l.valor)>Number(FTF.vmax)) return false;
  if(FTF.busca){ const b=FTF.busca.toLowerCase(); if(!(l.descricao+' '+nomeFav(l.favorecido_id)+' '+nomeCat(l.categoria_id)).toLowerCase().includes(b)) return false; }
  return true; });
function filtrosFatura(cartoes){
  const sel=(k,ops)=>`<select onchange="FTF.${k}=this.value;render()">${ops.map(([v,t])=>`<option value="${v}" ${FTF[k]===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
  const ids=cartoes.map(c=>c.id), Lm=S.lanc.filter(l=>ids.includes(l.conta_id)&&l.tipo!=='transferencia');
  const cats=[...new Set(Lm.map(l=>l.categoria_id).filter(Boolean))].map(id=>[id,nomeCat(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
  const favs=[...new Set(Lm.map(l=>l.favorecido_id).filter(Boolean))].map(id=>[id,nomeFav(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
  const P0=FTF0(), ativos=Object.keys(P0).filter(k=>!['busca','fde','fate'].includes(k)&&FTF[k]!==P0[k]).length;
  const lab=t=>`<span class="muted" style="font-size:12.5px;min-width:120px">${t}</span>`;
  const avanc=`<div class="card no-print" style="margin-bottom:14px;display:grid;gap:10px">
    <div class="filters" style="margin:0">${lab('Período das faturas')}<select onchange="FTF.per=this.value;if(this.value==='pers'&&!FTF.fde){FTF.fde=S.mes;FTF.fate=S.mes;}render()">${[['mes','Mês selecionado no topo'],['prox3','Este e os 2 próximos meses'],['ult3','Últimos 3 meses'],['ult6','Últimos 6 meses'],['ult12','Últimos 12 meses'],['ano','Ano inteiro'],['tudo','Todo o período'],['pers','Personalizado']].map(([v,t])=>`<option value="${v}" ${FTF.per===v?'selected':''}>${t}</option>`).join('')}</select>
      ${FTF.per==='pers'?`<span class="muted">de</span><input type="month" value="${FTF.fde}" onchange="FTF.fde=this.value;render()"><span class="muted">até</span><input type="month" value="${FTF.fate}" onchange="FTF.fate=this.value;render()">`:`<span class="muted" style="font-size:12.5px">${(()=>{const M=mesesFatura();return M.length>1?nomeFat(M[0])+' a '+nomeFat(M[M.length-1]):nomeFat(M[0]);})()}${FTF.per==='tudo'?'':' (use ‹ › no topo para mover)'}</span>`}</div>
    <div class="filters" style="margin:0">${lab('Data da compra')}<input type="date" value="${FTF.cde}" onchange="FTF.cde=this.value;render()"><span class="muted">até</span><input type="date" value="${FTF.cate}" onchange="FTF.cate=this.value;render()"></div>
    <div class="filters" style="margin:0">${lab('Cartão e tipo')}${sel('cartao',[['','Todos os cartões'],...cartoes.map(c=>[c.id,c.nome])])}${sel('tipo',[['','Compras e estornos'],['compras','Só compras'],['estornos','Só estornos']])}</div>
    <div class="filters" style="margin:0">${lab('Classificação')}${sel('cat',[['','Todas as categorias'],...cats,['∅','Sem categoria']])}${sel('fav',[['','Todos os estabelecimentos'],...favs,['∅','Sem estabelecimento']])}</div>
    <div class="filters" style="margin:0">${lab('Situação e valor')}${sel('sit',[['','Confirmados e previstos'],['conf','Só confirmados'],['prev','Só previstos'],['parc','Só parceladas'],['fixo','Só fixos mensais']])}
      <span class="muted">Valor de</span><input type="number" step="0.01" placeholder="mín." value="${FTF.vmin}" onchange="FTF.vmin=this.value;render()" style="width:110px"><span class="muted">a</span><input type="number" step="0.01" placeholder="máx." value="${FTF.vmax}" onchange="FTF.vmax=this.value;render()" style="width:110px">
      <span class="grow"></span>${ativos||FTF.busca?`<button class="btn sm" onclick="Object.assign(FTF,FTF0());render()">Limpar filtros</button>`:''}</div></div>`;
  return `<div class="filters no-print"><input id="ftB" placeholder="Buscar descrição, estabelecimento, categoria..." value="${esc(FTF.busca)}" style="min-width:260px">
    <span class="grow"></span><button class="btn" onclick="exportarFatura('excel')">Exportar Excel</button><button class="btn" onclick="exportarFatura('pdf')">PDF / imprimir</button></div>
  ${caixaFiltros('fat', avanc, ativos)}`;
}
window.exportarFatura = modo => {
  const cartoes=contasE().filter(c=>c.tipo==='cartao'&&c.ativo&&(!FTF.cartao||c.id===FTF.cartao)); const L=[];
  const meses=mesesFatura();
  cartoes.forEach(c=>filtraFat(S.lanc.filter(l=>l.conta_id===c.id && l.tipo!=='transferencia' && meses.includes(mesFatura(c,l.data))).map(l=>({...l,_c:c,_fat:mesFatura(c,l.data)}))).sort((a,b)=>a._fat.localeCompare(b._fat)||a.data.localeCompare(b.data)).forEach(l=>L.push(l)));
  const sitT=l=>(l.tipo==='receita'?'Estorno · ':'')+(l.pago?'Fatura paga':(l.previsto?'Previsto (não confirmado)':'Confirmado'));
  const ftxt=[meses.length>1?'Faturas de '+nomeFat(meses[0])+' a '+nomeFat(meses[meses.length-1]):'Fatura de '+MESES[+meses[0].slice(5)-1]+' de '+meses[0].slice(0,4), FTF.cde||FTF.cate?'Compras de '+(fdata(FTF.cde)||'início')+' a '+(fdata(FTF.cate)||'hoje'):'', FTF.tipo==='compras'?'Só compras':FTF.tipo==='estornos'?'Só estornos':'', FTF.cartao?'Cartão: '+nomeContaA(FTF.cartao):'Todos os cartões', FTF.cat?'Categoria: '+(FTF.cat==='∅'?'sem categoria':nomeCat(FTF.cat)):'', FTF.fav?'Estabelecimento: '+(FTF.fav==='∅'?'sem':nomeFav(FTF.fav)):'',
    {conf:'Só confirmados',prev:'Só previstos',parc:'Só parceladas',fixo:'Só fixos mensais'}[FTF.sit]||'', FTF.vmin||FTF.vmax?'Valor '+(FTF.vmin?'de '+brl(+FTF.vmin):'')+(FTF.vmax?' até '+brl(+FTF.vmax):''):'', FTF.busca?'Busca: '+FTF.busca:''].filter(Boolean);
  relatorioLista({modo, itens:L, cols:[['fat','Fatura',l=>nomeFat(l._fat)],['cart','Cartão',l=>l._c.nome],['data','Data da compra',l=>fdata(l.data)],['desc','Descrição',l=>l.descricao+(l.recorrente?' (fixo mensal)':l.total_parcelas>1?` (${l.parcela}/${l.total_parcelas})`:'')],
      ['fav','Estabelecimento',l=>nomeFav(l.favorecido_id)],['cat','Categoria',l=>nomeCat(l.categoria_id)],['sit','Situação',sitT],['obs','Observações',l=>l.obs&&!l.obs.startsWith('fatura:')?l.obs:''],['valor','Valor',l=>(l.tipo==='receita'?-1:1)*Number(l.valor),true]],
    presets:[['simples','Simples',['data','desc','valor']],['completo','Completo',['fat','cart','data','desc','fav','cat','sit','valor']]],
    filtrosTxt:ftxt, lsKey:'fbb_fat_cols', padrao:'fat,cart,data,desc,cat,sit,valor', titulo:'Fatura do cartão de crédito', arquivo:'Fatura', largas:['obs']});
};
const CRF0 = () => ({cartao:'', per:'', de:'', ate:'', cde:'', cate:'', cat:'', fav:'', sit:'', parc:'', tipo:'', vmin:'', vmax:'', busca:''});
const CRF = Object.assign(CRF0(), {agr:'fatura'});
VIEWS.cartoes = () => {
  const cartoes = contasE().filter(c=>c.tipo==='cartao' && c.ativo);
  if(!cartoes.length){ $('#view').innerHTML='<div class="card empty">Nenhum cartão cadastrado. Cadastre em "Contas e categorias", com tipo "Cartão de crédito".</div>'; return; }
  const abas=`<div class="seg no-print" style="margin-bottom:14px">${[['fatura','Fatura do mês'],['relatorio','Relatório do cartão']].map(([k,t])=>`<button class="${CART_ABA===k?'on':''}" onclick="CART_ABA='${k}';render()">${t}</button>`).join('')}</div>`;
  if(CART_ABA==='relatorio'){ $('#view').innerHTML = abas + relCartao(cartoes); ligarRelCartao(); return; }
  const filtrado = Object.keys(FTF0()).some(k=>!['per'].includes(k)&&FTF[k]!==FTF0()[k]);
  const meses=mesesFatura(), multi=meses.length>1, mIni=meses[0], mFim=meses[meses.length-1];
  const sg=l=>l.tipo==='receita'?-1:1, vl=l=>sg(l)*Number(l.valor);
  $('#view').innerHTML = abas + avisoPrevistos() + filtrosFatura(cartoes) + cartoes.filter(c=>!FTF.cartao||c.id===FTF.cartao).map(c=>{
    const todos = S.lanc.filter(l=>l.conta_id===c.id && l.tipo!=='transferencia' && meses.includes(mesFatura(c,l.data))).map(l=>({...l,_fat:mesFatura(c,l.data)}))
      .sort((a,b)=>a._fat.localeCompare(b._fat)||a.data.localeCompare(b.data));
    const ehPv=l=>l.previsto&&!l.pago;
    const L = filtraFat(todos);
    const totPrevAll = todos.filter(ehPv).reduce((s,l)=>s+vl(l),0);
    const prevs = L.filter(ehPv), conf = L.filter(l=>!ehPv(l));
    const totPrev = prevs.reduce((s,l)=>s+vl(l),0);
    const total = todos.filter(l=>!ehPv(l)).reduce((s,l)=>s+vl(l),0);
    const pago = S.lanc.filter(l=>l.tipo==='transferencia' && l.conta_destino_id===c.id && meses.some(m=>l.obs===('fatura:'+m))).reduce((s,l)=>s+Number(l.valor),0);
    const usado = -saldoConta(c);
    const venc = vencFatura(c,mIni);
    const linha = (l,cinza) => `<tr${cinza?' style="color:#8a8f98"':''}>${multi?`<td>${nomeFat(l._fat)}</td>`:''}<td>${fdata(l.data)}</td><td>${esc(l.descricao)}${sufParc(l)}${l.tipo==='receita'?' <span class="pill ok" style="font-size:11px;padding:1px 7px">estorno</span>':''}${l.favorecido_id?`<br><span class="muted" style="font-size:12px">${esc(nomeFav(l.favorecido_id))}</span>`:''}</td><td>${esc(nomeCat(l.categoria_id))}</td><td class="num">${brl(vl(l))}</td><td class="num"><button class="btn sm" onclick="formLanc('${l.id}')">Editar</button></td></tr>`;
    const nc = multi?4:3;
    return `<div class="card" style="margin-bottom:14px">
      <div class="row" style="margin-bottom:10px"><h3 class="grow" style="margin:0">${esc(c.nome)}</h3>
        <span class="muted">Fecha dia ${c.dia_fechamento||'?'}${multi?'':` · vence ${fdata(venc)}`}</span>
        ${multi?'':pago>=total-0.005&&total>0?'<span class="pill ok">Fatura paga</span>':total>0?`<button class="btn sm pri" onclick="pagarFatura('${c.id}',${total-pago})">Pagar fatura</button>`:''}</div>
      <div class="grid g3" style="margin-bottom:10px">
        <div class="kpi"><div class="lbl">${multi?`Faturas de ${nomeFat(mIni)} a ${nomeFat(mFim)}`:`Fatura de ${MESES[+mIni.slice(5)-1]}${mIni.slice(0,4)!==ym(hoje()).slice(0,4)?' '+mIni.slice(0,4):''}`}</div><div class="val">${brl(total)}</div>${pago?`<div class="sub">${brl(pago)} pago</div>`:''}${totPrevAll?`<div class="sub" style="color:#9a6700">+ ${brl(totPrevAll)} previsto, não confirmado (${brl(total+totPrevAll)} com previstos)</div>`:''}</div>
        <div class="kpi"><div class="lbl">Limite usado (hoje)</div><div class="val">${brl(usado)}</div></div>
        <div class="kpi"><div class="lbl">Limite disponível (hoje)</div><div class="val">${c.limite?brl(c.limite-usado):'—'}</div></div>
      </div>
      ${L.length?`<table><thead><tr>${multi?'<th>Fatura</th>':''}<th>Data</th><th>Descrição</th><th>Categoria</th><th class="num">Valor</th><th></th></tr></thead><tbody>${conf.map(l=>linha(l,false)).join('')}
        ${conf.length?`<tr><td colspan="${nc}"><b>Total confirmado${filtrado?' (filtrado)':''}</b></td><td class="num"><b>${brl(conf.reduce((s,l)=>s+vl(l),0))}</b></td><td></td></tr>`:''}
        ${prevs.length?`<tr><td colspan="${nc+2}" style="background:#fff8ec;color:#9a6700;font-weight:600;font-size:12.5px">Previstos, ainda não confirmados (fora do total da fatura e do limite)</td></tr>
        ${prevs.map(l=>linha(l,true)).join('')}
        <tr style="color:#9a6700"><td colspan="${nc}"><b>Total previsto${filtrado?' (filtrado)':''}</b></td><td class="num"><b>${brl(totPrev)}</b></td><td></td></tr>`:''}</tbody></table>`:(todos.length?'<div class="empty">Nenhum lançamento atende aos filtros.</div>':`<div class="empty">Sem compras ${multi?'nessas faturas':'nesta fatura'}.</div>`)}
    </div>`;
  }).join('');
  { const b=$('#ftB'); if(b) b.oninput=()=>{ clearTimeout(b._t); b._t=setTimeout(()=>{ FTF.busca=b.value; render(); const n=$('#ftB'); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },300); }; }
};

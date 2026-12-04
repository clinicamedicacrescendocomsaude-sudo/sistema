/* ===== Relatório do cartão: compras por fatura, categoria ou mês da compra ===== */
function comprasCartao(cartoes){
  const ids=CRF.cartao?[CRF.cartao]:cartoes.map(c=>c.id);
  let L=S.lanc.filter(l=>ids.includes(l.conta_id) && l.tipo!=='transferencia').map(l=>{ const c=byId(S.contas,l.conta_id); return {...l,_c:c,_fat:mesFatura(c,l.data)}; });
  if(CRF.per!=='tudo'){ if(CRF.de) L=L.filter(l=>l._fat>=CRF.de); if(CRF.ate) L=L.filter(l=>l._fat<=CRF.ate); }
  if(CRF.cat) L=L.filter(l=>(l.categoria_id||'∅')===CRF.cat);
  if(CRF.cde) L=L.filter(l=>l.data>=CRF.cde); if(CRF.cate) L=L.filter(l=>l.data<=CRF.cate);
  if(CRF.fav) L=L.filter(l=>(l.favorecido_id||'∅')===CRF.fav);
  const ehPrev=l=>l.previsto&&!l.pago;
  if(CRF.sit==='prev') L=L.filter(ehPrev); else L=L.filter(l=>!ehPrev(l));
  if(CRF.sit==='aberta') L=L.filter(l=>!l.pago); else if(CRF.sit==='paga') L=L.filter(l=>l.pago);
  if(CRF.parc==='sim') L=L.filter(l=>l.total_parcelas>1); else if(CRF.parc==='nao') L=L.filter(l=>!(l.total_parcelas>1));
  if(CRF.tipo==='compras') L=L.filter(l=>l.tipo==='despesa'); else if(CRF.tipo==='estornos') L=L.filter(l=>l.tipo==='receita');
  if(CRF.vmin!=='') L=L.filter(l=>Number(l.valor)>=Number(CRF.vmin)); if(CRF.vmax!=='') L=L.filter(l=>Number(l.valor)<=Number(CRF.vmax));
  if(CRF.busca){ const b=CRF.busca.toLowerCase(); L=L.filter(l=>(l.descricao+' '+nomeFav(l.favorecido_id)+' '+(l.obs||'')).toLowerCase().includes(b)); }
  return L.sort((a,b)=>a._fat.localeCompare(b._fat)||a.data.localeCompare(b.data));
}
const valCart = l => (l.tipo==='receita'?-1:1)*Number(l.valor);
const nomeFat = m => m ? MESES[+m.slice(5)-1].slice(0,3)+'/'+m.slice(0,4) : '';
function relCartao(cartoes){
  if(!CRF.de){ CRF.de=ym(addMeses(S.mes+'-01',-5)); CRF.ate=S.mes; }
  const L=comprasCartao(cartoes), tot=L.reduce((a,l)=>a+valCart(l),0);
  const meses=[...new Set(L.map(l=>l._fat))]; const media=meses.length?tot/meses.length:0;
  const g={}; L.forEach(l=>{ const k=CRF.agr==='categoria'?nomeCat(l.categoria_id):CRF.agr==='cartao'?l._c.nome:CRF.agr==='compra'?nomeFat(ym(l.data)):nomeFat(l._fat); const o=g[k]=g[k]||{k,q:0,v:0,ord:CRF.agr==='fatura'?l._fat:CRF.agr==='compra'?ym(l.data):''}; o.q++; o.v+=valCart(l); });
  let G=Object.values(g); G.sort((CRF.agr==='fatura'||CRF.agr==='compra')?(a,b)=>a.ord.localeCompare(b.ord):(a,b)=>b.v-a.v);
  const cats=catsE('despesa');
  const sel=(k,opts)=>`<select onchange="CRF.${k}=this.value;render()">${opts.map(([v,t])=>`<option value="${esc(v)}" ${CRF[k]===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
  const favs=[...new Set(S.lanc.filter(l=>cartoes.some(c=>c.id===l.conta_id)&&l.favorecido_id).map(l=>l.favorecido_id))].map(id=>[id,nomeFav(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
  const P0=CRF0(), ativos=Object.keys(P0).filter(k=>!['de','ate'].includes(k)&&CRF[k]!==P0[k]).length;
  const lab=t=>`<span class="muted" style="font-size:12.5px;min-width:120px">${t}</span>`;
  const avanc=`<div class="card no-print" style="margin-bottom:14px;display:grid;gap:10px">
    <div class="filters" style="margin:0">${lab('Cartão e período')}${sel('cartao',[['','Todos os cartões'],...cartoes.map(c=>[c.id,c.nome])])}
      ${sel('per',[['','Faturas de um período'],['tudo','Todo o período']])}${CRF.per==='tudo'?'':`<span class="muted">de</span><input type="month" value="${CRF.de}" onchange="CRF.de=this.value;render()"><span class="muted">até</span><input type="month" value="${CRF.ate}" onchange="CRF.ate=this.value;render()">`}</div>
    <div class="filters" style="margin:0">${lab('Data da compra')}<input type="date" value="${CRF.cde}" onchange="CRF.cde=this.value;render()"><span class="muted">até</span><input type="date" value="${CRF.cate}" onchange="CRF.cate=this.value;render()"></div>
    <div class="filters" style="margin:0">${lab('Classificação')}${sel('cat',[['','Todas as categorias'],...cats.map(c=>[c.id,c.nome]),['∅','Sem categoria']])}${sel('fav',[['','Todos os estabelecimentos'],...favs,['∅','Sem estabelecimento']])}${sel('tipo',[['','Compras e estornos'],['compras','Só compras'],['estornos','Só estornos']])}</div>
    <div class="filters" style="margin:0">${lab('Situação e valor')}${sel('sit',[['','Fatura aberta ou paga'],['aberta','Só faturas em aberto'],['paga','Só faturas pagas'],['prev','Só previstos (não confirmados)']])}${sel('parc',[['','Parceladas e à vista'],['sim','Só parceladas'],['nao','Só à vista']])}
      <span class="muted">Valor de</span><input type="number" step="0.01" placeholder="mín." value="${CRF.vmin}" onchange="CRF.vmin=this.value;render()" style="width:110px"><span class="muted">a</span><input type="number" step="0.01" placeholder="máx." value="${CRF.vmax}" onchange="CRF.vmax=this.value;render()" style="width:110px">
      <span class="grow"></span>${ativos?`<button class="btn sm" onclick="Object.assign(CRF,CRF0(),{agr:CRF.agr});render()">Limpar filtros</button>`:''}</div></div>`;
  return `<div class="filters no-print"><input id="crB" placeholder="Buscar descrição, estabelecimento..." value="${esc(CRF.busca)}" style="min-width:240px">
    <span class="muted">Agrupar por</span>${sel('agr',[['fatura','Fatura'],['categoria','Categoria'],['compra','Mês da compra'],['cartao','Cartão']])}
    <span class="muted" style="font-size:12.5px">${L.length} lançamento(s)</span>
    <span class="grow"></span><button class="btn" onclick="exportarCartao('excel')">Exportar Excel</button><button class="btn" onclick="exportarCartao('pdf')">PDF / imprimir</button></div>
  ${caixaFiltros('cart', avanc, ativos)}
  <div class="grid g3" style="margin-bottom:14px">
    <div class="card kpi"><div class="lbl">Total no período</div><div class="val">${brl(tot)}</div><div class="sub">${L.length} lançamento(s)</div></div>
    <div class="card kpi"><div class="lbl">Média por fatura</div><div class="val">${brl(media)}</div><div class="sub">${meses.length} fatura(s)</div></div>
    <div class="card kpi"><div class="lbl">Maior ${CRF.agr==='categoria'?'categoria':CRF.agr==='cartao'?'cartão':'mês'}</div><div class="val">${G.length?brl(Math.max(...G.map(x=>x.v))):'—'}</div><div class="sub">${G.length?esc(G.slice().sort((a,b)=>b.v-a.v)[0].k):''}</div></div>
  </div>
  <div class="grid g2" style="margin-bottom:14px">
    <div class="card" style="padding:0"><div style="padding:16px 18px 0"><h3>Por ${{fatura:'fatura',categoria:'categoria',compra:'mês da compra',cartao:'cartão'}[CRF.agr]}</h3></div><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>${{fatura:'Fatura',categoria:'Categoria',compra:'Mês',cartao:'Cartão'}[CRF.agr]}</th><th class="num">Qtd.</th><th class="num">Valor</th><th class="num">%</th></tr></thead><tbody>
      ${G.map(x=>`<tr><td><b>${esc(x.k)}</b></td><td class="num">${x.q}</td><td class="num">${brl(x.v)}</td><td class="num muted">${tot?(x.v/tot*100).toFixed(1).replace('.',','):'0'}%</td></tr>`).join('')||'<tr><td colspan="4" class="empty">Sem compras no período.</td></tr>'}
      ${G.length?`<tr><td><b>Total</b></td><td class="num"><b>${L.length}</b></td><td class="num"><b>${brl(tot)}</b></td><td></td></tr>`:''}</tbody></table></div></div>
    <div class="card"><h3>Evolução das faturas</h3><div class="chart-box"><canvas id="chCart"></canvas></div></div>
  </div>
  <div class="card" style="padding:0"><div style="padding:16px 18px 0"><h3>Compras (${L.length})</h3></div><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Fatura</th><th>Data da compra</th><th>Descrição</th><th>Categoria</th>${CRF.cartao?'':'<th>Cartão</th>'}<th>Situação</th><th class="num">Valor</th></tr></thead><tbody>
    ${L.map(l=>`<tr style="cursor:pointer" onclick="formLanc('${l.id}')"><td>${nomeFat(l._fat)}</td><td>${fdata(l.data)}</td><td>${esc(l.descricao)}${sufParc(l)}${l.favorecido_id?`<br><span class="muted">${esc(nomeFav(l.favorecido_id))}</span>`:''}</td><td>${esc(nomeCat(l.categoria_id))}</td>${CRF.cartao?'':`<td>${esc(l._c.nome)}</td>`}<td><span class="pill ${l.pago?'ok':'wait'}">${l.pago?'Fatura paga':'Na fatura'}</span></td><td class="num ${l.tipo==='receita'?'pos':''}">${l.tipo==='receita'?'estorno −':''}${brl(l.valor)}</td></tr>`).join('')||'<tr><td colspan="7" class="empty">Nenhuma compra com esses filtros.</td></tr>'}
  </tbody></table></div></div>`;
}
function ligarRelCartao(){
  const b=$('#crB'); if(b) b.oninput=()=>{ clearTimeout(b._t); b._t=setTimeout(()=>{ CRF.busca=b.value; render(); const n=$('#crB'); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },300); };
  const cartoes=contasE().filter(c=>c.tipo==='cartao'&&c.ativo), L=comprasCartao(cartoes);
  const ms=[]; let m=CRF.de||S.mes; while(m<=(CRF.ate||S.mes) && ms.length<60){ ms.push(m); m=ym(addMeses(m+'-01',1)); }
  const el=$('#chCart'); if(el && ms.length) graficos.push(new Chart(el,{type:'bar',data:{labels:ms.map(nomeFat),datasets:[{label:'Fatura',data:ms.map(k=>L.filter(l=>l._fat===k).reduce((a,l)=>a+valCart(l),0)),backgroundColor:CORES[1],borderRadius:4,borderSkipped:'bottom',maxBarThickness:22}]},options:optsBar()}));
}
window.exportarCartao = modo => {
  const cartoes=contasE().filter(c=>c.tipo==='cartao'&&c.ativo), L=comprasCartao(cartoes);
  const ftxt=[CRF.cartao?'Cartão: '+nomeContaA(CRF.cartao):'Todos os cartões',(CRF.per==='tudo'?'Todo o período':'Faturas de '+nomeFat(CRF.de)+' a '+nomeFat(CRF.ate)),CRF.cat?'Categoria: '+(CRF.cat==='∅'?'sem categoria':nomeCat(CRF.cat)):'',CRF.fav?'Estabelecimento: '+(CRF.fav==='∅'?'sem':nomeFav(CRF.fav)):'',CRF.cde||CRF.cate?'Compras de '+(fdata(CRF.cde)||'início')+' a '+(fdata(CRF.cate)||'hoje'):'',CRF.sit?(CRF.sit==='paga'?'Faturas pagas':'Faturas em aberto'):'',CRF.parc?(CRF.parc==='sim'?'Só parceladas':'Só à vista'):'',CRF.tipo?(CRF.tipo==='compras'?'Só compras':'Só estornos'):'',CRF.vmin!==''||CRF.vmax!==''?'Valor '+(CRF.vmin||'0')+' a '+(CRF.vmax||'∞'):'',CRF.busca?'Busca: '+CRF.busca:''].filter(Boolean).join(' · ');
  relatorioLista({modo, itens:L, cols:[['fat','Fatura',l=>nomeFat(l._fat)],['data','Data da compra',l=>fdata(l.data)],['desc','Descrição',l=>l.descricao+(l.total_parcelas>1?` (${l.parcela}/${l.total_parcelas})`:'')],
      ['fav','Estabelecimento',l=>nomeFav(l.favorecido_id)],['cat','Categoria',l=>nomeCat(l.categoria_id)],['cart','Cartão',l=>l._c.nome],['sit','Situação',l=>l.pago?'Fatura paga':'Na fatura'],['obs','Observações',l=>l.obs||''],['valor','Valor',l=>valCart(l),true]],
    presets:[['simples','Simples',['fat','data','desc','valor']],['completo','Completo',['fat','data','desc','fav','cat','cart','valor']]],
    filtrosTxt:ftxt, lsKey:'fbb_cart_cols', padrao:'fat,data,desc,cat,valor', titulo:'Relatório do cartão de crédito', arquivo:'Cartao', largas:['obs']});
};
/* quando o total pago cobre a fatura, as compras dela passam a "Pago" */
function itensFatura(c, mes){ return S.lanc.filter(l=>l.conta_id===c.id && l.tipo!=='transferencia' && mesFatura(c,l.data)===mes && !(l.previsto && !l.pago)); }
function faturaQuitada(c, mes){
  const it=itensFatura(c,mes); const total=it.reduce((s,l)=>s+(l.tipo==='despesa'?1:-1)*Number(l.valor),0);
  const pago=S.lanc.filter(l=>l.tipo==='transferencia' && l.conta_destino_id===c.id && l.obs===('fatura:'+mes)).reduce((s,l)=>s+Number(l.valor),0);
  return total>0 && pago>=total-0.005;
}
async function quitarFatura(c, mes, dataPg){
  if(!faturaQuitada(c,mes)) return 0;
  const abertos=itensFatura(c,mes).filter(l=>!l.pago); if(!abertos.length) return 0;
  const upd={pago:true,data_pagamento:dataPg,previsto:false};
  await q(sb.from('lancamentos').update(upd).in('id',abertos.map(l=>l.id))); abertos.forEach(l=>Object.assign(l,upd));
  return abertos.length;
}
window.pagarFatura = (cartaoId, valor) => {
  const c = byId(S.contas,cartaoId);
  const origens = contasE().filter(x=>x.tipo!=='cartao'&&x.ativo);
  abrirModal(`<h3>Pagar fatura · ${esc(c.nome)}</h3>
    <label class="f"><span>Pagar com a conta</span><select id="pfConta">${origens.map(o=>`<option value="${o.id}">${esc(o.nome)}</option>`).join('')}</select></label>
    <div class="fgrid"><label class="f"><span>Valor</span><input id="pfValor" type="number" step="0.01" value="${valor.toFixed(2)}"></label>
    <label class="f"><span>Data do pagamento</span><input id="pfData" type="date" value="${hoje()}"></label></div>
    <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="pfOk">Confirmar pagamento</button></div>`);
  $('#pfOk').onclick = async () => {
    if(!origens.length){ toast('Cadastre uma conta corrente antes.'); return; }
    const d=$('#pfData').value;
    const row = {escopo:S.escopo,tipo:'transferencia',descricao:'Pagamento fatura '+c.nome,valor:Number($('#pfValor').value),data:d,vencimento:d,pago:true,data_pagamento:d,conta_id:$('#pfConta').value,conta_destino_id:c.id,obs:'fatura:'+S.mes};
    const ins = await q(sb.from('lancamentos').insert(row).select()); S.lanc=ins.concat(S.lanc);
    const r = await quitarFatura(c, S.mes, d);
    fecharModal(); toast(r?'Fatura paga. '+r+' compra(s) quitada(s).':'Pagamento registrado. A fatura ainda tem saldo em aberto.'); render();
  };
};

/* ---------- ORÇAMENTO ---------- */
VIEWS.orcamento = () => {
  const cats = catsE('despesa');
  const gasto = id => lancE().filter(l=>l.tipo==='despesa'&&l.categoria_id===id&&ym(l.data)===S.mes).reduce((s,l)=>s+Number(l.valor),0);
  const comOrc = cats.filter(c=>c.orcamento_mensal>0);
  const totO = comOrc.reduce((s,c)=>s+Number(c.orcamento_mensal),0), totG = comOrc.reduce((s,c)=>s+gasto(c.id),0);
  $('#view').innerHTML = `
  <div class="grid g3" style="margin-bottom:14px">
    <div class="card kpi"><div class="lbl">Orçado no mês</div><div class="val">${brl(totO)}</div></div>
    <div class="card kpi"><div class="lbl">Gasto nas categorias orçadas</div><div class="val">${brl(totG)}</div></div>
    <div class="card kpi"><div class="lbl">Disponível</div><div class="val ${totO-totG<0?'neg':'pos'}">${brl(totO-totG)}</div></div>
  </div>
  <div class="card"><h3>Por categoria <span class="muted" style="font-weight:400">· defina o limite mensal no campo à direita</span></h3>
  ${cats.map(c=>{ const g=gasto(c.id), o=Number(c.orcamento_mensal)||0, p=o?Math.min(100,g/o*100):0;
    return `<div class="list-item" style="display:block"><div class="row"><span class="grow"><b>${esc(c.nome)}</b> <span class="muted">${brl(g)}${o?' de '+brl(o):''}</span>${o&&g>o?' <span class="pill late">Estourou '+brl(g-o)+'</span>':''}</span>
      <input type="number" step="0.01" placeholder="Limite" value="${o||''}" style="width:120px;padding:5px 8px;border:1px solid var(--line);border-radius:6px" onchange="salvarOrc('${c.id}',this.value)"></div>
      ${o?`<div class="bar ${g>o?'over':''}"><i style="width:${p}%"></i></div>`:''}</div>`; }).join('')}
  </div>`;
};
window.salvarOrc = async (id,v) => { const val = v===''?null:Number(v); await q(sb.from('categorias').update({orcamento_mensal:val}).eq('id',id)); byId(S.categorias,id).orcamento_mensal=val; VIEWS.orcamento(); toast('Orçamento salvo.'); };

/* ---------- METAS ---------- */
VIEWS.metas = () => {
  const M = S.metas.filter(m=>m.escopo===S.escopo);
  $('#view').innerHTML = `<div class="filters"><button class="btn pri" onclick="formMeta()">+ Nova meta</button></div>
  <div class="grid g3">${M.map(m=>{ const p=Math.min(100,m.valor_atual/m.valor_alvo*100);
    let mensal=''; if(m.prazo && m.valor_atual<m.valor_alvo){ const [y1,m1]=hoje().split('-').map(Number),[y2,m2]=m.prazo.split('-').map(Number); const n=Math.max(1,(y2-y1)*12+(m2-m1)); mensal=`Guardar ${brl((m.valor_alvo-m.valor_atual)/n)} por mês até ${fdata(m.prazo)}`; }
    return `<div class="card"><h3>${esc(m.nome)}</h3><div class="kpi"><div class="val">${brl(m.valor_atual)}</div><div class="sub">de ${brl(m.valor_alvo)} · ${p.toFixed(0)}%</div></div><div class="bar"><i style="width:${p}%"></i></div><p class="muted" style="font-size:12.5px">${mensal}</p><div class="row"><button class="btn sm" onclick="aportar('${m.id}')">Registrar aporte</button><button class="btn sm" onclick="formMeta('${m.id}')">Editar</button></div></div>`; }).join('') || '<div class="card empty">Nenhuma meta ainda.</div>'}</div>`;
};
window.formMeta = id => {
  const m = id?byId(S.metas,id):{nome:'',valor_alvo:'',valor_atual:0,prazo:''};
  abrirModal(`<h3>${id?'Editar':'Nova'} meta</h3>
  <label class="f"><span>Nome</span><input id="mNome" value="${esc(m.nome)}"></label>
  <div class="fgrid"><label class="f"><span>Valor alvo</span><input id="mAlvo" type="number" step="0.01" value="${m.valor_alvo}"></label>
  <label class="f"><span>Já guardado</span><input id="mAtual" type="number" step="0.01" value="${m.valor_atual}"></label>
  <label class="f s2"><span>Prazo</span><input id="mPrazo" type="date" value="${m.prazo||''}"></label></div>
  <div class="modal-actions">${id?`<button class="btn danger" id="mDel" style="margin-right:auto">Excluir</button>`:''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="mOk">Salvar</button></div>`);
  $('#mOk').onclick = async () => {
    const row={escopo:S.escopo,nome:$('#mNome').value.trim(),valor_alvo:Number($('#mAlvo').value),valor_atual:Number($('#mAtual').value)||0,prazo:$('#mPrazo').value||null};
    if(!row.nome||!row.valor_alvo){ toast('Preencha nome e valor alvo.'); return; }
    if(id){ await q(sb.from('metas').update(row).eq('id',id)); Object.assign(m,row); } else { const d=await q(sb.from('metas').insert(row).select()); S.metas.push(...d); }
    fecharModal(); render();
  };
  if(id) $('#mDel').onclick = () => confirmar('Excluir esta meta?', async()=>{ await q(sb.from('metas').delete().eq('id',id)); S.metas=S.metas.filter(x=>x.id!==id); render(); });
};
window.aportar = id => {
  const m=byId(S.metas,id);
  abrirModal(`<h3>Aporte em ${esc(m.nome)}</h3><label class="f"><span>Valor (use negativo para retirada)</span><input id="apV" type="number" step="0.01"></label>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="apOk">Salvar</button></div>`);
  $('#apOk').onclick = async()=>{ const v=Number(m.valor_atual)+Number($('#apV').value||0); await q(sb.from('metas').update({valor_atual:v}).eq('id',id)); m.valor_atual=v; fecharModal(); render(); };
};

/* ---------- HONORÁRIOS ---------- */
const NAT = {contratual:'Contratual',exito:'Êxito',sucumbencia:'Sucumbência',consulta:'Consulta'};
VIEWS.honorarios = () => {
  const H = lancE().filter(l=>l.tipo==='receita' && l.natureza_honorario);
  const doMes = H.filter(l=>ym(l.data)===S.mes);
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  const recebMes = H.filter(l=>l.pago && ym(l.data_pagamento||l.data)===S.mes);
  const aberto = H.filter(l=>!l.pago), venc = aberto.filter(l=>(l.vencimento||l.data)<hoje());
  // inadimplência por cliente
  const porCli={}; venc.forEach(l=>{ const k=l.cliente_id||'—'; porCli[k]=porCli[k]||{v:0,n:0,mais:l.vencimento||l.data}; porCli[k].v+=Number(l.valor); porCli[k].n++; if((l.vencimento||l.data)<porCli[k].mais) porCli[k].mais=l.vencimento||l.data; });
  const porNat = Object.keys(NAT).map(k=>[NAT[k], sum(recebMes.filter(l=>l.natureza_honorario===k))]);
  $('#view').innerHTML = `
  <div class="filters"><button class="btn pri" onclick="formLanc(null,{tipo:'receita',natureza_honorario:'contratual'})">+ Novo honorário</button></div>
  <div class="grid g4">
    <div class="card kpi"><div class="lbl">Recebido no mês</div><div class="val pos">${brl(sum(recebMes))}</div></div>
    <div class="card kpi"><div class="lbl">Previsto no mês</div><div class="val">${brl(sum(doMes))}</div></div>
    <div class="card kpi"><div class="lbl">Carteira a receber</div><div class="val">${brl(sum(aberto))}</div><div class="sub">${aberto.length} parcela(s)</div></div>
    <div class="card kpi"><div class="lbl">Em atraso</div><div class="val ${venc.length?'neg':''}">${brl(sum(venc))}</div><div class="sub">${Object.keys(porCli).length} cliente(s)</div></div>
  </div>
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h3>Recebido no mês por natureza</h3>${porNat.map(([n,v])=>`<div class="list-item"><span class="grow">${n}</span><b>${brl(v)}</b></div>`).join('')}</div>
    <div class="card"><h3>Clientes em atraso</h3>${Object.entries(porCli).sort((a,b)=>b[1].v-a[1].v).map(([id,o])=>`<div class="list-item"><span class="grow">${esc(id==='—'?'Sem cliente':nomeCli(id))}<br><span class="muted">${o.n} parcela(s) · desde ${fdata(o.mais)}</span></span><b class="neg">${brl(o.v)}</b></div>`).join('')||'<div class="empty">Ninguém em atraso.</div>'}</div>
  </div>
  <div class="card" style="margin-top:14px;padding:0"><div style="padding:16px 18px 0"><h3>Honorários com vencimento ou data neste mês</h3></div><div class="tbl-wrap">${tabelaHon(H.filter(l=>ym(l.vencimento||l.data)===S.mes))}</div></div>`;
};
function tabelaHon(L){
  if(!L.length) return '<div class="empty">Nenhum honorário neste mês.</div>';
  L.sort((a,b)=>(a.vencimento||a.data).localeCompare(b.vencimento||b.data));
  return `<table><thead><tr><th>Vencimento</th><th>Cliente</th><th>Processo</th><th>Natureza</th><th>Descrição</th><th>Situação</th><th class="num">Valor</th><th></th></tr></thead><tbody>${L.map(l=>{const st=statusL(l); const p=byId(S.processos,l.processo_id);
    return `<tr><td>${fdata(l.vencimento||l.data)}</td><td>${esc(nomeCli(l.cliente_id))}</td><td>${esc(p?.numero||'')}</td><td>${NAT[l.natureza_honorario]}</td><td>${esc(l.descricao)}${sufParc(l)}</td><td><span class="pill ${st.cls}">${st.t}</span></td><td class="num">${brl(l.valor)}</td><td class="num">${btnBoleto(l)} ${!l.pago&&!ehCompraCartao(l)?`<button class="btn sm" onclick="baixar('${l.id}')">Baixar</button> `:''}<button class="btn sm" onclick="formLanc('${l.id}')">Editar</button></td></tr>`;}).join('')}</tbody></table>`;
}

/* ---------- CUSTAS ---------- */
VIEWS.custas = () => {
  const C = lancE().filter(l=>l.tipo==='despesa' && l.reembolsavel);
  const abertas = C.filter(l=>!l.reembolsado);
  const porCli={}; abertas.forEach(l=>{ const k=l.cliente_id||'—'; (porCli[k]=porCli[k]||[]).push(l); });
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  $('#view').innerHTML = `
  <div class="filters"><button class="btn pri" onclick="formLanc(null,{tipo:'despesa',reembolsavel:true})">+ Nova custa adiantada</button></div>
  <div class="grid g3" style="margin-bottom:14px"><div class="card kpi"><div class="lbl">A reembolsar pelos clientes</div><div class="val">${brl(sum(abertas))}</div><div class="sub">${abertas.length} lançamento(s)</div></div></div>
  ${Object.entries(porCli).map(([id,arr])=>`<div class="card" style="margin-bottom:14px"><div class="row" style="margin-bottom:8px"><h3 class="grow" style="margin:0">${esc(id==='—'?'Sem cliente':nomeCli(id))} · ${brl(sum(arr))}</h3><button class="btn sm pri" onclick="reembolsar('${id}')">Registrar reembolso de tudo</button></div>
    <table><tbody>${arr.map(l=>`<tr><td>${fdata(l.data)}</td><td>${esc(l.descricao)}</td><td class="num">${brl(l.valor)}</td><td class="num"><button class="btn sm" onclick="reembolsar(null,'${l.id}')">Reembolsado</button></td></tr>`).join('')}</tbody></table></div>`).join('') || '<div class="card empty">Nenhuma custa pendente de reembolso.</div>'}`;
};
window.reembolsar = (cliId, lancId) => {
  const alvo = lancId ? [byId(S.lanc,lancId)] : lancE().filter(l=>l.tipo==='despesa'&&l.reembolsavel&&!l.reembolsado&&((l.cliente_id||'—')===cliId));
  const total = alvo.reduce((s,l)=>s+Number(l.valor),0);
  const contas = contasE().filter(c=>c.tipo!=='cartao'&&c.ativo);
  const catR = catsE('receita').find(c=>/reembolso/i.test(c.nome));
  abrirModal(`<h3>Registrar reembolso · ${brl(total)}</h3>
  <p class="muted">Será lançada uma receita de reembolso e as custas serão marcadas como reembolsadas.</p>
  <div class="fgrid"><label class="f"><span>Conta que recebeu</span><select id="rbConta">${contas.map(c=>`<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label>
  <label class="f"><span>Data</span><input type="date" id="rbData" value="${hoje()}"></label></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="rbOk">Confirmar</button></div>`);
  $('#rbOk').onclick = async () => {
    const d=$('#rbData').value, cli=alvo[0].cliente_id;
    const vinc=S.lanc.filter(x=>x.reembolso_de && alvo.some(a=>a.id===x.reembolso_de) && !x.pago);
    if(vinc.length){ const u={pago:true,data_pagamento:d,conta_id:$('#rbConta').value||null}; await q(sb.from('lancamentos').update(u).in('id',vinc.map(x=>x.id))); vinc.forEach(x=>Object.assign(x,u)); }
    const semRec=alvo.filter(a=>!S.lanc.some(x=>x.reembolso_de===a.id)); const totalNovo=semRec.reduce((s,l)=>s+Number(l.valor),0);
    if(!totalNovo){ await q(sb.from('lancamentos').update({reembolsado:true}).in('id',alvo.map(l=>l.id))); alvo.forEach(l=>l.reembolsado=true); fecharModal(); toast('Reembolso registrado.'); render(); return; }
    const rec = {escopo:'escritorio',tipo:'receita',descricao:'Reembolso de custas'+(cli?' · '+nomeCliPuro(cli):''),valor:totalNovo,data:d,vencimento:d,pago:true,data_pagamento:d,conta_id:$('#rbConta').value||null,categoria_id:catR?.id||null,cliente_id:cli};
    const ins = await q(sb.from('lancamentos').insert(rec).select());
    await q(sb.from('lancamentos').update({reembolsado:true}).in('id',alvo.map(l=>l.id)));
    alvo.forEach(l=>l.reembolsado=true); S.lanc=ins.concat(S.lanc);
    fecharModal(); toast('Reembolso registrado.'); render();
  };
};

/* ---------- SÓCIOS ---------- */
let socioPeriodo='mes';
VIEWS.socios = () => {
  const ano=S.mes.slice(0,4);
  const noPer = d => d && (socioPeriodo==='mes' ? ym(d)===S.mes : d.slice(0,4)===ano);
  const L = lancE().filter(l=>l.pago && l.tipo!=='transferencia' && noPer(l.data_pagamento||l.data));
  const rec=L.filter(l=>l.tipo==='receita').reduce((s,l)=>s+Number(l.valor),0);
  const desp=L.filter(l=>l.tipo==='despesa').reduce((s,l)=>s+Number(l.valor),0);
  const res=rec-desp, totPct=S.socios.reduce((s,x)=>s+Number(x.percentual),0);
  $('#view').innerHTML = `
  <div class="filters"><div class="seg"><button class="${socioPeriodo==='mes'?'on':''}" onclick="socioPeriodo='mes';VIEWS.socios()">Mês</button><button class="${socioPeriodo==='ano'?'on':''}" onclick="socioPeriodo='ano';VIEWS.socios()">Ano ${ano}</button></div><span class="grow"></span><button class="btn" onclick="formSocio()">+ Sócio</button></div>
  <div class="grid g3" style="margin-bottom:14px">
    <div class="card kpi"><div class="lbl">Receitas recebidas</div><div class="val">${brl(rec)}</div></div>
    <div class="card kpi"><div class="lbl">Despesas pagas</div><div class="val">${brl(desp)}</div></div>
    <div class="card kpi"><div class="lbl">Resultado a distribuir</div><div class="val ${res<0?'neg':'pos'}">${brl(res)}</div><div class="sub">regime de caixa</div></div>
  </div>
  <div class="card"><h3>Divisão ${Math.abs(totPct-100)>0.01&&S.socios.length?`<span class="pill late">percentuais somam ${totPct}%</span>`:''}</h3>
  ${S.socios.map(s=>`<div class="list-item"><span class="grow"><b>${esc(s.nome)}</b> <span class="muted">${Number(s.percentual).toLocaleString('pt-BR')}%</span></span><b>${brl(res*s.percentual/100)}</b><button class="btn sm" onclick="formSocio('${s.id}')">Editar</button></div>`).join('') || '<div class="empty">Cadastre os sócios e seus percentuais.</div>'}</div>`;
};
window.formSocio = id => {
  const s = id?byId(S.socios,id):{nome:'',percentual:50};
  abrirModal(`<h3>${id?'Editar':'Novo'} sócio</h3><div class="fgrid"><label class="f"><span>Nome</span><input id="sNome" value="${esc(s.nome)}"></label><label class="f"><span>Percentual (%)</span><input id="sPct" type="number" step="0.01" value="${s.percentual}"></label></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="sDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="sOk">Salvar</button></div>`);
  $('#sOk').onclick = async()=>{ const row={nome:$('#sNome').value.trim(),percentual:Number($('#sPct').value)}; if(!row.nome){toast('Informe o nome.');return;}
    if(id){ await q(sb.from('socios').update(row).eq('id',id)); Object.assign(s,row);} else { const d=await q(sb.from('socios').insert(row).select()); S.socios.push(...d);} fecharModal(); render(); };
  if(id) $('#sDel').onclick=()=>confirmar('Excluir este sócio?',async()=>{ await q(sb.from('socios').delete().eq('id',id)); S.socios=S.socios.filter(x=>x.id!==id); render(); });
};

/* ---------- CLIENTES ---------- */
VIEWS.clientes = () => {
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  $('#view').innerHTML = `<div class="filters"><input id="cBusca" placeholder="Buscar cliente..." style="min-width:240px"><span class="grow"></span><button class="btn pri" onclick="formCliente()">+ Novo cliente</button></div>
  <div class="card" style="padding:0"><div class="tbl-wrap"><table><thead><tr><th>Cliente</th><th>Contato</th><th>Processos</th><th class="num">Recebido</th><th class="num">A receber</th><th></th></tr></thead><tbody id="cBody"></tbody></table></div></div>`;
  const pintar = () => {
    const b=($('#cBusca').value||'').toLowerCase();
    const C=S.clientes.filter(c=>c.nome.toLowerCase().includes(b)||(c.documento||'').includes(b));
    $('#cBody').innerHTML = C.map(c=>{ const H=S.lanc.filter(l=>l.cliente_id===c.id&&l.tipo==='receita'); const P=S.processos.filter(p=>p.cliente_id===c.id);
      return `<tr><td><b>${esc(c.nome)}</b>${c.documento?`<br><span class="muted">${esc(c.documento)}</span>`:''}</td><td>${esc(c.telefone||'')}${c.email?'<br>'+esc(c.email):''}</td><td>${P.map(p=>esc(p.numero||p.descricao)).join('<br>')||'<span class="muted">—</span>'}</td><td class="num">${brl(sum(H.filter(l=>l.pago)))}</td><td class="num">${brl(sum(H.filter(l=>!l.pago)))}</td><td class="num"><button class="btn sm" onclick="formCliente('${c.id}')">Editar</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">Nenhum cliente.</td></tr>';
  };
  $('#cBusca').oninput=pintar; pintar();
};
window.formCliente = id => {
  const c = id?byId(S.clientes,id):{nome:'',documento:'',telefone:'',email:'',obs:''};
  const P = id?S.processos.filter(p=>p.cliente_id===id):[];
  abrirModal(`<h3>${id?'Editar':'Novo'} cliente</h3>
  <div class="fgrid"><label class="f s2"><span>Nome</span><input id="cNome" value="${esc(c.nome)}"></label>
  <label class="f"><span>CPF / CNPJ</span><input id="cDoc" value="${esc(c.documento||'')}"></label>
  <label class="f"><span>Telefone</span><input id="cTel" value="${esc(c.telefone||'')}"></label>
  <label class="f s2"><span>E-mail</span><input id="cEmail" value="${esc(c.email||'')}"></label>
  <label class="f s2"><span>Processos (um por linha: número · descrição)</span><textarea id="cProc" rows="3">${P.map(p=>(p.numero||'')+(p.descricao?' · '+p.descricao:'')).join('\n')}</textarea></label>
  <label class="f s2"><span>Observações</span><textarea id="cObs" rows="2">${esc(c.obs||'')}</textarea></label></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="cDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="cOk">Salvar</button></div>`);
  $('#cOk').onclick = async()=>{
    const row={nome:$('#cNome').value.trim(),documento:$('#cDoc').value.trim(),telefone:$('#cTel').value.trim(),email:$('#cEmail').value.trim(),obs:$('#cObs').value.trim()};
    if(!row.nome){toast('Informe o nome.');return;}
    if(row.documento && tipoDoc(row.documento)==='invalido'){ toast('CPF/CNPJ inválido: confira o número.'); return; }
    const dupDoc=clienteComDoc(S.clientes,row.documento,id); if(dupDoc){ toast('Já existe cliente cadastrado com este CPF/CNPJ: '+dupDoc.nome); return; }
    let cid=id;
    if(id){ await q(sb.from('clientes').update(row).eq('id',id)); Object.assign(c,row);} else { const d=await q(sb.from('clientes').insert(row).select()); S.clientes.push(d[0]); cid=d[0].id; }
    // sincroniza processos: mantém os que continuam, cria novos, remove os apagados
    const linhas=$('#cProc').value.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>{ const [n,...r]=s.split('·'); return {numero:n.trim(),descricao:r.join('·').trim()||null}; });
    const manter=[]; const novos=[];
    linhas.forEach(li=>{ const ex=P.find(p=>p.numero===li.numero); if(ex){ manter.push(ex.id); if(ex.descricao!==li.descricao){ sb.from('processos').update({descricao:li.descricao}).eq('id',ex.id).then(()=>{}); ex.descricao=li.descricao; } } else novos.push({...li,cliente_id:cid}); });
    const remover=P.filter(p=>!manter.includes(p.id)).map(p=>p.id);
    if(remover.length){ await q(sb.from('processos').delete().in('id',remover)); S.processos=S.processos.filter(p=>!remover.includes(p.id)); }
    const repetidos=novos.filter(n=>processoComNumero(S.processos,n.numero,null)); if(repetidos.length){ toast('Já cadastrado, não incluído: '+repetidos.map(n=>n.numero).join(', ')); }
    const incluir=novos.filter(n=>!repetidos.includes(n));
    if(incluir.length){ const d=await q(sb.from('processos').insert(incluir).select()); S.processos.push(...d); }
    S.clientes.sort((a,b)=>a.nome.localeCompare(b.nome)); fecharModal(); render();
  };
  if(id) $('#cDel').onclick=()=>confirmar('Excluir este cliente e seus processos? Os lançamentos continuam, sem o vínculo.',async()=>{ await q(sb.from('clientes').delete().eq('id',id)); S.clientes=S.clientes.filter(x=>x.id!==id); S.processos=S.processos.filter(p=>p.cliente_id!==id); S.lanc.forEach(l=>{ if(l.cliente_id===id){l.cliente_id=null;l.processo_id=null;} }); render(); });
};

/* ---------- FAVORECIDOS ---------- */
VIEWS.favorecidos = () => {
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  $('#view').innerHTML = `<div class="filters"><input id="fvBusca" placeholder="Buscar..." style="min-width:240px"><span class="grow"></span><button class="btn pri" onclick="formFav()">+ Novo favorecido</button></div>
  <div class="card" style="padding:0"><div class="tbl-wrap"><table><thead><tr><th>Nome</th><th>Contato</th><th>Chave Pix</th><th class="num">Pago a ele</th><th class="num">Recebido dele</th><th class="num">Em aberto</th><th></th></tr></thead><tbody id="fvBody"></tbody></table></div></div>`;
  const pintar=()=>{ const b=($('#fvBusca').value||'').toLowerCase();
    $('#fvBody').innerHTML = favsE().filter(f=>f.nome.toLowerCase().includes(b)).map(f=>{ const L=S.lanc.filter(l=>l.favorecido_id===f.id);
      return `<tr><td><b>${esc(f.nome)}</b>${f.documento?`<br><span class="muted">${esc(f.documento)}</span>`:''}</td><td>${esc(f.telefone||'')}</td><td>${esc(f.chave_pix||'')}</td><td class="num">${brl(sum(L.filter(l=>l.tipo==='despesa'&&l.pago)))}</td><td class="num">${brl(sum(L.filter(l=>l.tipo==='receita'&&l.pago)))}</td><td class="num">${brl(sum(L.filter(l=>!l.pago&&l.tipo!=='transferencia')))}</td><td class="num"><button class="btn sm" onclick="relLimpar('lanc');LF.favs=['${f.id}'];LF.preset='tudo';S.view='lancamentos';render()">Lançamentos</button> <button class="btn sm" onclick="formFav('${f.id}')">Editar</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">Nenhum favorecido. Eles também são cadastrados automaticamente ao digitar um nome novo no lançamento.</td></tr>'; };
  $('#fvBusca').oninput=pintar; pintar();
};
window.formFav = id => {
  const f = id?byId(S.favorecidos,id):{nome:'',documento:'',telefone:'',chave_pix:'',obs:''};
  abrirModal(`<h3>${id?'Editar':'Novo'} favorecido</h3>
  <div class="fgrid"><label class="f s2"><span>Nome</span><input id="fvNome" value="${esc(f.nome)}"></label>
  <label class="f"><span>CPF / CNPJ</span><input id="fvDoc" value="${esc(f.documento||'')}"></label>
  <label class="f"><span>Telefone</span><input id="fvTel" value="${esc(f.telefone||'')}"></label>
  <label class="f s2"><span>Chave Pix / dados bancários</span><input id="fvPix" value="${esc(f.chave_pix||'')}"></label>
  <label class="f s2"><span>Observações</span><textarea id="fvObs" rows="2">${esc(f.obs||'')}</textarea></label></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="fvDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="fvOk">Salvar</button></div>`);
  $('#fvOk').onclick=async()=>{ const row={escopo:S.escopo,nome:$('#fvNome').value.trim(),documento:$('#fvDoc').value.trim()||null,telefone:$('#fvTel').value.trim()||null,chave_pix:$('#fvPix').value.trim()||null,obs:$('#fvObs').value.trim()||null};
    if(!row.nome){toast('Informe o nome.');return;}
    if(id){ await q(sb.from('favorecidos').update(row).eq('id',id)); Object.assign(f,row);} else { const d=await q(sb.from('favorecidos').insert(row).select()); S.favorecidos.push(...d);} fecharModal(); render(); };
  if(id) $('#fvDel').onclick=()=>confirmar('Excluir este favorecido? Os lançamentos continuam, sem o vínculo.',async()=>{ await q(sb.from('favorecidos').delete().eq('id',id)); S.favorecidos=S.favorecidos.filter(x=>x.id!==id); S.lanc.forEach(l=>{ if(l.favorecido_id===id) l.favorecido_id=null; }); render(); });
};

/* ---------- RELATÓRIOS ---------- */
const novoFiltro = (extra={}) => Object.assign({ preset:'mes', de:'', ate:'', regime:'vencimento', escopo:'atual', tipo:'', sit:'', cats:[], contas:[], favs:[], clis:[], procs:[], nat:'', busca:'', vmin:'', vmax:'', parc:'', nf:'', agrupar:'categoria', transf:false, ordem:'data' }, extra);
const FILTRO_PADRAO = {rel:{}, lanc:{transf:true, ordem:'data_desc'}, pend:{preset:'tudo', regime:'vencimento', sit:'aberto', ordem:'data'}};
const RF = novoFiltro();
const LF = novoFiltro(FILTRO_PADRAO.lanc);
const PDF = novoFiltro(FILTRO_PADRAO.pend);
const FILTROS = {rel:RF, lanc:LF, pend:PDF};
const VIEW_DO = {rel:'relatorios', lanc:'lancamentos', pend:'pendentes'};
function nFiltros(ctx){ const F=FILTROS[ctx], P=novoFiltro(FILTRO_PADRAO[ctx]); let n=0;
  ['tipo','sit','nat','busca','vmin','vmax','parc'].forEach(k=>{ if(F[k]!==P[k]) n++; });
  ['cats','contas','favs','clis','procs'].forEach(k=>{ if(F[k].length) n++; }); if(F.nf) n++;
  if(F.escopo!=='atual') n++; if(F.preset!==P.preset) n++; return n; }
function periodoPreset(p, F=RF){
  const h=hoje(), m=S.mes, y=m.slice(0,4), fimMes=x=>{ const [a,b]=x.split('-').map(Number); return x+'-'+String(new Date(a,b,0).getDate()).padStart(2,'0'); };
  switch(p){
    case 'mes': return [m+'-01', fimMes(m)];
    case 'mesant': { const a=ym(addMeses(m+'-01',-1)); return [a+'-01', fimMes(a)]; }
    case 'tri': { const q=Math.floor((+m.slice(5)-1)/3)*3+1, ini=y+'-'+String(q).padStart(2,'0'); return [ini+'-01', fimMes(ym(addMeses(ini+'-01',2)))]; }
    case 'sem': { const ini=+m.slice(5)<=6?y+'-01':y+'-07'; return [ini+'-01', fimMes(ym(addMeses(ini+'-01',5)))]; }
    case 'ano': return [y+'-01-01', y+'-12-31'];
    case '12m': return [ym(addMeses(m+'-01',-11))+'-01', fimMes(m)];
    case 'tudo': return ['2000-01-01','2100-12-31'];
    default: return [F.de||m+'-01', F.ate||fimMes(m)];
  }
}
const SIT = {pago:'Pagos / recebidos', aberto:'Em aberto', vencido:'Vencidos', acrescimo:'Pagos com acréscimo', desconto:'Pagos a menor'};
const AGR = {categoria:'Categoria', favorecido:'Favorecido / pagador', cliente:'Cliente', conta:'Conta', mes:'Mês', tipo:'Tipo', situacao:'Situação', natureza:'Natureza do honorário', escopo:'Pessoal x Consultório', dre:'DRE (receitas e despesas por categoria)'};
function relDados(RF=FILTROS.rel){
  const [de,ate]=periodoPreset(RF.preset, RF); RF.de=de; RF.ate=ate;
  const ref = l => RF.regime==='caixa' ? (l.pago?(l.data_pagamento||l.data):null) : RF.regime==='vencimento' ? (l.vencimento||l.data) : l.data;
  const escs = RF.escopo==='ambos' ? ['pessoal','escritorio'] : [S.escopo];
  let L = S.lanc.filter(l=>escs.includes(l.escopo) || (entreAreas(l) && escs.includes(escConta(l.conta_destino_id))));
  if(!RF.transf) L=L.filter(l=>l.tipo!=='transferencia');
  L = L.filter(l=>{ const d=ref(l); return d && d>=de && d<=ate; });
  if(RF.tipo) L=L.filter(l=>l.tipo===RF.tipo);
  if(RF.sit==='pago') L=L.filter(l=>l.pago);
  if(RF.sit==='aberto') L=L.filter(l=>!l.pago);
  if(RF.sit==='vencido') L=L.filter(l=>!l.pago && (l.vencimento||l.data)<hoje());
  if(RF.sit==='acrescimo') L=L.filter(l=>l.valor_original!=null && Number(l.valor)>Number(l.valor_original));
  if(RF.sit==='desconto') L=L.filter(l=>l.valor_original!=null && Number(l.valor)<Number(l.valor_original));
  if(RF.cats.length) L=L.filter(l=>RF.cats.includes(l.categoria_id||'∅'));
  if(RF.contas.length) L=L.filter(l=>RF.contas.includes(l.conta_id||'∅')||RF.contas.includes(l.conta_destino_id));
  if(RF.favs.length) L=L.filter(l=>RF.favs.includes(l.favorecido_id||'∅'));
  if(RF.clis.length) L=L.filter(l=>RF.clis.includes(l.cliente_id||'∅'));
  if(RF.nat) L=L.filter(l=>RF.nat==='∅' ? !l.natureza_honorario : l.natureza_honorario===RF.nat);
  if(RF.procs.length) L=L.filter(l=>RF.procs.includes(l.processo_id||'∅'));
  if(RF.vmin!=='') L=L.filter(l=>Number(l.valor)>=Number(RF.vmin));
  if(RF.vmax!=='') L=L.filter(l=>Number(l.valor)<=Number(RF.vmax));
  if(RF.parc==='sim') L=L.filter(l=>l.total_parcelas>1); else if(RF.parc==='nao') L=L.filter(l=>!(l.total_parcelas>1));
  if(RF.nf==='pend') L=L.filter(nfPendente);
  if(RF.busca){ const b=RF.busca.toLowerCase(); L=L.filter(l=>(l.descricao+' '+(l.obs||'')+' '+nomeFav(l.favorecido_id)+' '+nomeCli(l.cliente_id)+' '+(byId(S.processos,l.processo_id)?.numero||'')).toLowerCase().includes(b)); }
  const o = RF.ordem;
  L.sort((a,b)=> o==='valor' ? Number(b.valor)-Number(a.valor) : o==='desc' ? a.descricao.localeCompare(b.descricao) : o==='data_desc' ? (ref(b)||'').localeCompare(ref(a)||'') : (ref(a)||'').localeCompare(ref(b)||''));
  return {L, ref, de, ate, escs};
}
function chaveGrupo(l, ref){
  switch(RF.agrupar){
    case 'favorecido': return [l.favorecido_id||'∅', nomeFav(l.favorecido_id)||'Sem favorecido'];
    case 'cliente': return [l.cliente_id||'∅', nomeCli(l.cliente_id)||'Sem cliente'];
    case 'conta': return [l.conta_id||'∅', nomeConta(l.conta_id)||'Sem conta'];
    case 'mes': { const m=ym(ref(l)); return [m, MESES[+m.slice(5)-1]+' '+m.slice(0,4)]; }
    case 'tipo': return [l.tipo, {receita:'Receitas',despesa:'Despesas',transferencia:'Transferências'}[l.tipo]];
    case 'situacao': { const s=statusL(l); return [s.t, s.t]; }
    case 'natureza': return [l.natureza_honorario||'∅', NAT[l.natureza_honorario]||'Não é honorário'];
    case 'escopo': return [l.escopo, l.escopo==='pessoal'?'Pessoal':'Consultório'];
    default: return [l.categoria_id||'∅', l.tipo==='transferencia'?'Transferências':nomeCat(l.categoria_id)];
  }
}
function multiSel(key, rotulo, opts, ctx='rel'){
  const sel=FILTROS[ctx][key];
  return `<details class="ms"><summary>${rotulo}${sel.length?` <b>(${sel.length})</b>`:''}</summary><div class="ms-box">
    <input placeholder="Filtrar..." oninput="this.parentElement.querySelectorAll('label').forEach(x=>x.style.display=x.textContent.toLowerCase().includes(this.value.toLowerCase())?'':'none')">
    ${opts.map(([v,t])=>`<label><input type="checkbox" value="${v}" ${sel.includes(v)?'checked':''} onchange="msToggle('${ctx}','${key}','${v}',this.checked)"> ${esc(t)}</label>`).join('')}
    ${sel.length?`<button class="btn sm" style="margin-top:6px" onclick="FILTROS['${ctx}']['${key}']=[];VIEWS[VIEW_DO['${ctx}']]()">Limpar</button>`:''}</div></details>`;
}
window.msToggle=(ctx,k,v,on)=>{ const F=FILTROS[ctx]; F[k]=on?[...new Set([...F[k],v])]:F[k].filter(x=>x!==v); relAtualizar(ctx); };
let relTimer; function relAtualizar(ctx='rel'){ clearTimeout(relTimer); relTimer=setTimeout(()=>{
  const abertos=[...document.querySelectorAll('details.ms')].map(d=>d.open), foco=document.activeElement, fid=foco?.dataset?.fid, pos=foco?.selectionStart;
  if(['mes','mesant','tri','sem','ano','12m'].includes(FILTROS[ctx].preset)===$('#periodoBox').classList.contains('hidden')) render(); else VIEWS[VIEW_DO[ctx]]();
  document.querySelectorAll('details.ms').forEach((d,i)=>{ if(abertos[i]) d.open=true; });
  if(fid){ const n=document.querySelector(`[data-fid="${fid}"]`); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos); }catch(e){} } }
},250); }
window.relSet=(k,v,ctx='rel')=>{ const F=FILTROS[ctx]; F[k]=v; if(k==='de'||k==='ate') F.preset='pers'; relAtualizar(ctx); };
window.relDrill=(k)=>{
  const map={categoria:'cats',favorecido:'favs',cliente:'clis',conta:'contas'}[RF.agrupar];
  if(map){ RF[map]=[k]; }
  else if(RF.agrupar==='mes'){ const [a,b]=k.split('-').map(Number); RF.preset='pers'; RF.de=k+'-01'; RF.ate=k+'-'+String(new Date(a,b,0).getDate()).padStart(2,'0'); }
  else if(RF.agrupar==='tipo'){ RF.tipo=k; }
  else if(RF.agrupar==='natureza'){ RF.nat=k; }
  else if(RF.agrupar==='escopo'){ RF.escopo='atual'; S.escopo=k; lsSet('fbb_escopo',k); }
  render(); document.getElementById('relDet')?.scrollIntoView({behavior:'smooth'});
};
function relResumoTexto(de,ate,RF=FILTROS.rel){
  const p=[`Período ${fdata(de)} a ${fdata(ate)}`, `regime de ${RF.regime==='caixa'?'caixa (data do pagamento)':RF.regime==='vencimento'?'vencimento':'competência'}`, RF.escopo==='ambos'?'Pessoal + Consultório':(S.escopo==='pessoal'?'Pessoal':'Consultório')];
  if(RF.tipo) p.push({receita:'só receitas',despesa:'só despesas',transferencia:'só transferências'}[RF.tipo]);
  if(RF.sit) p.push(SIT[RF.sit]);
  if(RF.cats.length) p.push('categorias: '+RF.cats.map(c=>c==='∅'?'sem categoria':nomeCat(c)).join(', '));
  if(RF.favs.length) p.push('favorecidos: '+RF.favs.map(c=>c==='∅'?'sem favorecido':nomeFav(c)).join(', '));
  if(RF.clis.length) p.push('clientes: '+RF.clis.map(c=>c==='∅'?'sem cliente':nomeCli(c)).join(', '));
  if(RF.contas.length) p.push('contas: '+RF.contas.map(c=>c==='∅'?'sem conta':nomeConta(c)).join(', '));
  if(RF.nat) p.push('honorário: '+(NAT[RF.nat]||'não é honorário'));
  if(RF.procs.length) p.push('processos: '+RF.procs.map(c=>c==='∅'?'sem processo':(byId(S.processos,c)?.numero||'processo')).join(', '));
  if(RF.vmin!==''||RF.vmax!=='') p.push('valor '+(RF.vmin!==''?'a partir de '+brl(RF.vmin):'')+(RF.vmin!==''&&RF.vmax!==''?' e ':'')+(RF.vmax!==''?'até '+brl(RF.vmax):''));
  if(RF.parc) p.push(RF.parc==='sim'?'só parcelados':'só à vista');
  if(RF.nf==='pend') p.push('só com NF pendente');
  if(RF.busca) p.push(`busca "${RF.busca}"`);
  return p.join(' · ');
}
function painelFiltros(ctx){
  const RF=FILTROS[ctx]; const de=RF.de, ate=RF.ate; const escs = RF.escopo==='ambos' ? ['pessoal','escritorio'] : [S.escopo];
  const ambos = RF.escopo==='ambos', temEsc = escs.includes('escritorio');
  const catsOpt = S.categorias.filter(c=>escs.includes(c.escopo)).sort((a,b)=>a.tipo.localeCompare(b.tipo)||a.nome.localeCompare(b.nome)).map(c=>[c.id,(c.tipo==='receita'?'↑ ':'↓ ')+c.nome+(ambos?` (${c.escopo==='pessoal'?'P':'E'})`:'')]).concat([['∅','Sem categoria']]);
  const contasOpt = S.contas.filter(c=>escs.includes(c.escopo)).map(c=>[c.id,c.nome]).concat([['∅','Sem conta']]);
  const favsOpt = S.favorecidos.filter(c=>escs.includes(c.escopo)).sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>[c.id,c.nome]).concat([['∅','Sem favorecido']]);
  const clisOpt = S.clientes.map(c=>[c.id,nomeCliExib(c)]).concat([['∅','Sem cliente']]);
  const procsOpt = S.processos.map(p=>[p.id,(p.numero||'sem número')+' · '+nomeCli(p.cliente_id)]).sort((a,b)=>a[1].localeCompare(b[1])).concat([['∅','Sem processo']]);
  const pend = ctx==='pend';
  return caixaFiltros(ctx, `  <div class="card no-print" style="margin-bottom:14px">
    <div class="filters" style="margin-bottom:8px">
      <select onchange="relSet('preset',this.value,'${ctx}')">${[['mes','Mês selecionado'],['mesant','Mês anterior'],['tri','Trimestre'],['sem','Semestre'],['ano','Ano'],['12m','Últimos 12 meses'],['tudo','Todo o período'],['pers','Personalizado']].map(([v,t])=>`<option value="${v}" ${RF.preset===v?'selected':''}>${t}</option>`).join('')}</select>
      <input type="date" value="${de}" onchange="relSet('de',this.value,'${ctx}')" title="De"> <span class="muted">a</span> <input type="date" value="${ate}" onchange="relSet('ate',this.value,'${ctx}')" title="Até">
      <select onchange="relSet('regime',this.value,'${ctx}')" title="Qual data conta"><option value="vencimento" ${RF.regime==='vencimento'?'selected':''}>Pelo vencimento</option><option value="competencia" ${RF.regime==='competencia'?'selected':''}>Pela data (competência)</option><option value="caixa" ${RF.regime==='caixa'?'selected':''}>Pelo pagamento (caixa)</option></select>
      <select class="hidden" onchange="relSet('escopo',this.value,'${ctx}')"><option value="atual" ${RF.escopo==='atual'?'selected':''}>Só ${S.escopo==='pessoal'?'Pessoal':'Consultório'}</option><option value="ambos" ${ambos?'selected':''}>Pessoal + Consultório</option></select>
    </div>
    <div class="filters" style="margin-bottom:8px">
      <select onchange="relSet('tipo',this.value,'${ctx}')"><option value="">Receitas e despesas</option><option value="receita" ${RF.tipo==='receita'?'selected':''}>Só receitas</option><option value="despesa" ${RF.tipo==='despesa'?'selected':''}>Só despesas</option><option value="transferencia" ${RF.tipo==='transferencia'?'selected':''}>Só transferências</option></select>
      <select onchange="relSet('sit',this.value,'${ctx}')"><option value="">Qualquer situação</option>${Object.entries(SIT).filter(([v])=>!pend||['aberto','vencido'].includes(v)).map(([v,t])=>`<option value="${v}" ${RF.sit===v?'selected':''}>${t}</option>`).join('')}</select>
      ${multiSel('cats','Categorias',catsOpt,ctx)}
      ${multiSel('favs','Favorecidos / pagadores',favsOpt,ctx)}
      ${multiSel('contas','Contas',contasOpt,ctx)}
      ${temEsc?multiSel('clis','Clientes',clisOpt,ctx):''}
      ${false?`<select onchange="relSet('nat',this.value,'${ctx}')"><option value="">Honorários: todos</option>${Object.entries(NAT).map(([v,t])=>`<option value="${v}" ${RF.nat===v?'selected':''}>Honorário ${t.toLowerCase()}</option>`).join('')}<option value="∅" ${RF.nat==='∅'?'selected':''}>Não é honorário</option></select>`:''}
      ${false?multiSel('procs','Processos',procsOpt,ctx):''}
      <span class="muted">Valor de</span><input type="number" step="0.01" min="0" data-fid="vmin-${ctx}" value="${RF.vmin}" placeholder="mín." style="width:95px" onchange="relSet('vmin',this.value,'${ctx}')"><span class="muted">a</span><input type="number" step="0.01" min="0" data-fid="vmax-${ctx}" value="${RF.vmax}" placeholder="máx." style="width:95px" onchange="relSet('vmax',this.value,'${ctx}')">
      <select onchange="relSet('parc',this.value,'${ctx}')"><option value="">Parcelados e à vista</option><option value="sim" ${RF.parc==='sim'?'selected':''}>Só parcelados</option><option value="nao" ${RF.parc==='nao'?'selected':''}>Só à vista</option></select>
      ${temEsc?`<select onchange="relSet('nf',this.value,'${ctx}')" title="Receitas declaradas, já recebidas, sem nota fiscal emitida"><option value="">Com e sem NF pendente</option><option value="pend" ${RF.nf==='pend'?'selected':''}>Só NF pendente</option></select>`:''}
      <input data-fid="busca-${ctx}" placeholder="Buscar descrição, favorecido, cliente..." value="${esc(RF.busca)}" oninput="FILTROS['${ctx}'].busca=this.value;relAtualizar('${ctx}')" style="min-width:240px">
      ${pend?'':`<label class="chk" style="margin:0"><input type="checkbox" ${RF.transf?'checked':''} onchange="relSet('transf',this.checked,'${ctx}')"> Incluir transferências</label>`}
    </div>
    <div class="filters" style="margin-bottom:0">
      ${ctx==='rel'?`<span class="muted">Agrupar por</span>
      <select onchange="relSet('agrupar',this.value,'rel')">${Object.entries(AGR).filter(([k])=>k!=='natureza'&&(temEsc||k!=='cliente')).filter(([k])=>ambos||k!=='escopo').map(([v,t])=>`<option value="${v}" ${RF.agrupar===v?'selected':''}>${t}</option>`).join('')}</select>`:`<span class="muted">Ordenar</span>
      <select onchange="relSet('ordem',this.value,'${ctx}')"><option value="data_desc" ${RF.ordem==='data_desc'?'selected':''}>Mais recentes primeiro</option><option value="data" ${RF.ordem==='data'?'selected':''}>Mais antigos primeiro</option><option value="valor" ${RF.ordem==='valor'?'selected':''}>Maior valor</option><option value="desc" ${RF.ordem==='desc'?'selected':''}>Descrição (A-Z)</option></select>`}
      <span class="grow"></span>
      <button class="btn" onclick="relLimpar('${ctx}')">Limpar filtros</button>
      <button class="btn" onclick="exportarRelatorio('${ctx}')">Exportar Excel</button>
      <button class="btn" onclick="window.print()">PDF / imprimir</button>
    </div>
  </div>`, nFiltros(ctx)) + `
  <p class="muted" style="margin:0 0 12px;font-size:12.5px">${esc(relResumoTexto(de,ate,RF))}</p>`;
}
VIEWS.relatorios = () => {
  const {L, ref, de, ate, escs} = relDados();
  const sum=a=>a.reduce((s,l)=>s+Number(l.valor),0);
  const rec=L.filter(l=>l.tipo==='receita'), desp=L.filter(l=>l.tipo==='despesa');
  const tR=sum(rec), tD=sum(desp);
  const aberto=L.filter(l=>!l.pago&&l.tipo!=='transferencia'), venc=aberto.filter(l=>(l.vencimento||l.data)<hoje());
  const acr=desp.filter(l=>l.valor_original!=null&&Number(l.valor)>Number(l.valor_original)).reduce((s,l)=>s+Number(l.valor)-Number(l.valor_original),0);
  const desc=L.filter(l=>l.valor_original!=null&&Number(l.valor)<Number(l.valor_original)).reduce((s,l)=>s+Number(l.valor_original)-Number(l.valor),0);
  const ambos = RF.escopo==='ambos';
  const catsOpt = S.categorias.filter(c=>escs.includes(c.escopo)).sort((a,b)=>a.tipo.localeCompare(b.tipo)||a.nome.localeCompare(b.nome)).map(c=>[c.id,(c.tipo==='receita'?'↑ ':'↓ ')+c.nome+(ambos?` (${c.escopo==='pessoal'?'P':'E'})`:'')]).concat([['∅','Sem categoria']]);
  const contasOpt = S.contas.filter(c=>escs.includes(c.escopo)).map(c=>[c.id,c.nome]).concat([['∅','Sem conta']]);
  const favsOpt = S.favorecidos.filter(c=>escs.includes(c.escopo)).sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>[c.id,c.nome]).concat([['∅','Sem favorecido']]);
  const clisOpt = S.clientes.map(c=>[c.id,nomeCliExib(c)]).concat([['∅','Sem cliente']]);
  const temEsc = escs.includes('escritorio');

  // agrupamento
  const grupos={}; L.forEach(l=>{ const [k,n]=chaveGrupo(l,ref); const g=grupos[k]=grupos[k]||{k,n,q:0,r:0,d:0,ab:0}; g.q++; if(l.tipo==='receita') g.r+=Number(l.valor); else if(l.tipo==='despesa') g.d+=Number(l.valor); if(!l.pago&&l.tipo!=='transferencia') g.ab+=Number(l.valor); });
  let G=Object.values(grupos); G.sort(RF.agrupar==='mes'?(a,b)=>a.k.localeCompare(b.k):(a,b)=>(b.r+b.d)-(a.r+a.d));
  const tabAgr = RF.agrupar==='dre' ? relDRE(L,tR,tD) : `<table id="tblAgr"><thead><tr><th>${AGR[RF.agrupar]}</th><th class="num">Qtd.</th><th class="num">Receitas</th><th class="num">Despesas</th><th class="num">Saldo</th><th class="num">Em aberto</th><th class="num">% das despesas</th></tr></thead><tbody>
    ${G.map(g=>`<tr style="cursor:pointer" onclick="relDrill('${esc(g.k)}')" title="Clique para filtrar"><td><b>${esc(g.n)}</b></td><td class="num">${g.q}</td><td class="num">${g.r?brl(g.r):''}</td><td class="num">${g.d?brl(g.d):''}</td><td class="num ${g.r-g.d<0?'neg':'pos'}">${brl(g.r-g.d)}</td><td class="num">${g.ab?brl(g.ab):''}</td><td class="num muted">${tD&&g.d?(g.d/tD*100).toFixed(1).replace('.',',')+'%':''}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nada no período com esses filtros.</td></tr>'}
    ${G.length?`<tr><td><b>Total</b></td><td class="num"><b>${L.length}</b></td><td class="num"><b>${brl(tR)}</b></td><td class="num"><b>${brl(tD)}</b></td><td class="num ${tR-tD<0?'neg':'pos'}"><b>${brl(tR-tD)}</b></td><td class="num"><b>${brl(sum(aberto))}</b></td><td></td></tr>`:''}
  </tbody></table>`;

  $('#view').innerHTML = painelFiltros('rel') + `
  <div class="grid g4">
    ${(()=>{ const pR=rec.filter(l=>l.pago).reduce((a,l)=>a+Number(l.valor),0), pD=desp.filter(l=>l.pago).reduce((a,l)=>a+Number(l.valor),0), real=pR-pD;
      return `<div class="card kpi"><div class="lbl">Receitas</div><div class="val">${brl(tR)}</div><div class="sub">${brl(pR)} recebido · ${rec.length} lançamento(s)</div></div>
    <div class="card kpi"><div class="lbl">Despesas</div><div class="val">${brl(tD)}</div><div class="sub">${brl(pD)} pago · ${desp.length} lançamento(s)</div></div>
    <div class="card kpi"><div class="lbl">Resultado realizado</div><div class="val ${real<0?'neg':'pos'}">${brl(real)}</div><div class="sub">recebido − pago · previsto ${brl(tR-tD)}</div></div>`; })()}
    <div class="card kpi"><div class="lbl">Em aberto</div><div class="val">${brl(sum(aberto))}</div><div class="sub ${venc.length?'neg':''}">${venc.length?brl(sum(venc))+' vencido':'nada vencido'}</div></div>
  </div>
  ${acr>0.004||desc>0.004?`<div class="grid g2" style="margin-top:14px"><div class="card kpi"><div class="lbl">Acréscimos pagos (juros/multas)</div><div class="val neg">${brl(acr)}</div></div><div class="card kpi"><div class="lbl">Descontos / valores a menor</div><div class="val pos">${brl(desc)}</div></div></div>`:''}
  <div class="grid g2" style="margin-top:14px">
    <div class="card"><h3>Evolução no período</h3><div class="chart-box"><canvas id="chRelFluxo"></canvas></div></div>
    <div class="card"><h3>Despesas por ${RF.agrupar==='dre'?'categoria':AGR[RF.agrupar].toLowerCase()}</h3><div class="chart-box"><canvas id="chRelPizza"></canvas></div></div>
  </div>
  ${htmlFluxo(fluxoDoRelatorio(RF, de, ate, escs))}
  <div class="card" style="margin-top:14px;padding:0"><div style="padding:16px 18px 0"><h3>${RF.agrupar==='dre'?'Demonstrativo de resultado':'Resumo por '+AGR[RF.agrupar].toLowerCase()} <span class="muted no-print" style="font-weight:400">${RF.agrupar!=='dre'?'· clique numa linha para filtrar':''}</span></h3></div><div class="tbl-wrap" style="max-height:none">${tabAgr}</div></div>
  <div class="card" style="margin-top:14px;padding:0" id="relDet"><div style="padding:16px 18px 0" class="row"><h3 class="grow">Todos os lançamentos (${L.length})</h3>
    <select class="no-print" onchange="relSet('ordem',this.value)" style="padding:5px 8px;border:1px solid var(--line);border-radius:6px;margin-bottom:12px"><option value="data" ${RF.ordem==='data'?'selected':''}>Ordenar por data</option><option value="valor" ${RF.ordem==='valor'?'selected':''}>Por valor</option><option value="desc" ${RF.ordem==='desc'?'selected':''}>Por descrição</option></select></div>
    <div class="tbl-wrap" style="max-height:none">${relTabela(L,ref,ambos)}</div></div>`;

  // gráfico de evolução (mês a mês, ou ano a ano se o período for longo)
  const datasL=L.map(l=>ref(l)).filter(Boolean).sort();
  const meses=[]; let cur=ym(RF.preset==='tudo'&&datasL.length?datasL[0]:de); const fim=ym(RF.preset==='tudo'&&datasL.length?datasL[datasL.length-1]:ate); let guard=0; while(cur<=fim && guard<400){ meses.push(cur); cur=ym(addMeses(cur+'-01',1)); guard++; }
  const porAno = meses.length>24;
  const chaves = porAno ? [...new Set(L.map(l=>ref(l).slice(0,4)))].sort() : meses;
  const kOf = l => porAno ? ref(l).slice(0,4) : ym(ref(l));
  if(RF.preset==='tudo' && !porAno){ const usados=new Set(L.map(kOf)); while(chaves.length && !usados.has(chaves[0])) chaves.shift(); while(chaves.length && !usados.has(chaves[chaves.length-1])) chaves.pop(); }
  if(chaves.length && L.length){
    graficos.push(new Chart($('#chRelFluxo'),{type:'bar',data:{labels:chaves.map(k=>porAno?k:MES_C[+k.slice(5)-1]+'/'+k.slice(2,4)),datasets:[
      {label:'Receitas',data:chaves.map(k=>sum(rec.filter(l=>kOf(l)===k))),backgroundColor:CORES[0],borderRadius:4,borderSkipped:'bottom',maxBarThickness:18},
      {label:'Despesas',data:chaves.map(k=>sum(desp.filter(l=>kOf(l)===k))),backgroundColor:CORES[1],borderRadius:4,borderSkipped:'bottom',maxBarThickness:18}]},options:optsBar()}));
  } else $('#chRelFluxo').parentElement.innerHTML='<div class="empty">Sem dados.</div>';
  const agrP = RF.agrupar==='dre' ? 'categoria' : RF.agrupar;
  const pz={}; desp.forEach(l=>{ const ag=RF.agrupar; RF.agrupar=agrP; const [,n]=chaveGrupo(l,ref); RF.agrupar=ag; pz[n]=(pz[n]||0)+Number(l.valor); });
  let pares=Object.entries(pz).sort((a,b)=>b[1]-a[1]); if(agrP==='mes') pares.sort((a,b)=>0);
  if(pares.length>8){ const resto=pares.slice(7).reduce((s,p)=>s+p[1],0); pares=pares.slice(0,7).concat([['Outros',resto]]); }
  if(pares.length){
    graficos.push(new Chart($('#chRelPizza'),{type:'doughnut',data:{labels:pares.map(p=>p[0]),datasets:[{data:pares.map(p=>p[1]),backgroundColor:pares.map((p,i)=>i===7?OUTROS:CORES[i]),borderColor:'#fff',borderWidth:2}]},
      options:{maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'right',labels:{boxWidth:10,color:'#5f6670'}},tooltip:{callbacks:{label:c=>' '+c.label+': '+brl(c.raw)+' ('+(c.raw/tD*100).toFixed(1).replace('.',',')+'%)'}}}}}));
  } else $('#chRelPizza').parentElement.innerHTML='<div class="empty">Sem despesas no filtro.</div>';
};
/* ===== Fluxo de caixa: saldo inicial + entradas − saídas = saldo final, só o que foi pago/recebido ===== */
/* filtros de conteúdo (categoria, cliente, situação etc.): com eles ativos, o fluxo mostra só o movimento filtrado, sem saldo de conta */
const relFiltroConteudo = RF => !!(RF.tipo||(RF.sit&&RF.sit!=='pago')||RF.cats.length||RF.favs.length||RF.clis.length||RF.nat||RF.procs.length||RF.vmin!==''||RF.vmax!==''||RF.parc||RF.nf||RF.busca);
function fluxoDoRelatorio(RF, de, ate, escs){
  const Lc = relDados({...RF, regime:'caixa', sit: RF.sit==='aberto'||RF.sit==='vencido' ? RF.sit : ''}).L;
  const Lp = relDados({...RF, regime:'vencimento', sit: RF.sit==='pago' ? 'pago' : 'aberto'}).L.filter(l=>!l.pago);
  return fluxoCaixa(RF.preset==='tudo'?null:de, ate, escs, RF.contas.filter(x=>x!=='∅'), {Lc, Lp, conteudo:relFiltroConteudo(RF)});
}
function fluxoCaixa(de, ate, escs, contasSel, filt=null){
  let contas=S.contas.filter(c=>escs.includes(c.escopo) && c.tipo!=='cartao');
  if(contasSel && contasSel.length) contas=contas.filter(c=>contasSel.includes(c.id));
  const ids=new Set(contas.map(c=>c.id));
  const mov=[]; // {d, conta, v, interno, l}
  const base = filt ? (filt.conteudo ? filt.Lc : S.lanc) : S.lanc;
  for(const l of base){
    if(!l.pago) continue; const d=l.data_pagamento||l.data; if(!d) continue; const v=Number(l.valor);
    if(l.tipo==='transferencia'){
      const a=ids.has(l.conta_id), b=ids.has(l.conta_destino_id), interno=a&&b;
      if(a) mov.push({d,conta:l.conta_id,v:-v,interno,l}); if(b) mov.push({d,conta:l.conta_destino_id,v:v,interno,l});
    } else if(ids.has(l.conta_id)) mov.push({d,conta:l.conta_id,v:l.tipo==='receita'?v:-v,interno:false,l});
  }
  const semSaldo = !!(filt && filt.conteudo);
  const ini0=Object.fromEntries(contas.map(c=>[c.id,semSaldo?0:(Number(c.saldo_inicial)||0)]));
  if(!de){ const ds=mov.map(m=>m.d).sort(); de=ds[0]||hoje(); }
  const porConta=contas.map(c=>{ const ms=mov.filter(m=>m.conta===c.id); const antes=ms.filter(m=>m.d<de).reduce((a,m)=>a+m.v,0);
    const per=ms.filter(m=>m.d>=de&&m.d<=ate); const ent=per.filter(m=>m.v>0).reduce((a,m)=>a+m.v,0), sai=-per.filter(m=>m.v<0).reduce((a,m)=>a+m.v,0);
    const si=ini0[c.id]+antes; return {c,si,ent,sai,sf:si+ent-sai}; });
  const tot=porConta.reduce((a,x)=>({si:a.si+x.si,ent:a.ent+x.ent,sai:a.sai+x.sai,sf:a.sf+x.sf}),{si:0,ent:0,sai:0,sf:0});
  // por dia (ou por mês em períodos longos), sem as transferências entre as contas escolhidas
  const ext=mov.filter(m=>!m.interno && m.d>=de && m.d<=ate);
  const longo = diasEntreIso(de,ate)>62; const chave=m=>longo?m.d.slice(0,7):m.d;
  const grupos={}; ext.forEach(m=>{ const k=chave(m); const g=grupos[k]=grupos[k]||{k,ent:0,sai:0}; if(m.v>0) g.ent+=m.v; else g.sai-=m.v; });
  let saldo=tot.si; const linhas=Object.values(grupos).sort((a,b)=>a.k.localeCompare(b.k)).map(g=>{ const si=saldo; saldo+=g.ent-g.sai; return {...g,si,sf:saldo}; });
  // previsto: o que vence no período e ainda não foi pago/recebido (fora cartão)
  const pend=(filt ? filt.Lp : S.lanc.filter(l=>!l.pago && escs.includes(l.escopo) && (l.vencimento||l.data)<=ate && (!contasSel||!contasSel.length||contasSel.includes(l.conta_id)))).filter(l=>!l.pago && l.tipo!=='transferencia' && byId(S.contas,l.conta_id)?.tipo!=='cartao');
  const aRec=pend.filter(l=>l.tipo==='receita').reduce((a,l)=>a+Number(l.valor),0), aPag=pend.filter(l=>l.tipo==='despesa').reduce((a,l)=>a+Number(l.valor),0);
  return {de,ate,porConta:semSaldo?porConta.filter(x=>x.ent||x.sai):porConta,tot,linhas,longo,aRec,aPag,prev:tot.sf+aRec-aPag,semSaldo};
}
const diasEntreIso=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
function htmlFluxo(F){
  const cel=(v,cls='')=>`<td class="num ${cls}">${brl(v)}</td>`;
  return `<div class="card" style="margin-top:14px;padding:0"><div style="padding:16px 18px 0"><h3>Fluxo de caixa <span class="muted" style="font-weight:400">· ${fdata(F.de)} a ${fdata(F.ate)} · só o que foi efetivamente pago ou recebido${F.semSaldo?' · <b>movimento dos lançamentos filtrados</b> (saldo das contas não se aplica com filtros de categoria, cliente etc.)':''}</span></h3></div>
  <div class="tbl-wrap" style="max-height:none"><table id="tblFluxoC"><thead><tr><th>Conta</th><th class="num">Saldo inicial</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo final</th></tr></thead><tbody>
  ${F.porConta.map(x=>`<tr><td>${esc(x.c.nome)}${x.c.escopo==='pessoal'?' <span class="muted">(Pessoal)</span>':''}</td>${cel(x.si,x.si<0?'neg':'')}${cel(x.ent,'pos')}${cel(x.sai,'neg')}${cel(x.sf,x.sf<0?'neg':'')}</tr>`).join('')}
  <tr><td><b>Total</b></td><td class="num"><b>${brl(F.tot.si)}</b></td><td class="num pos"><b>${brl(F.tot.ent)}</b></td><td class="num neg"><b>${brl(F.tot.sai)}</b></td><td class="num ${F.tot.sf<0?'neg':''}"><b>${brl(F.tot.sf)}</b></td></tr>
  ${F.aRec||F.aPag?`<tr><td colspan="4" class="muted">Previsto até ${fdata(F.ate)}: + ${brl(F.aRec)} a receber − ${brl(F.aPag)} a pagar</td><td class="num"><b>${brl(F.prev)}</b></td></tr>`:''}
  </tbody></table></div>
  ${F.linhas.length?`<div style="padding:8px 18px 0"><h3 style="font-size:13px">Movimento ${F.longo?'mês a mês':'dia a dia'}</h3></div><div class="tbl-wrap" style="max-height:none"><table id="tblFluxoD"><thead><tr><th>${F.longo?'Mês':'Dia'}</th><th class="num">Saldo inicial</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo final</th></tr></thead><tbody>
  ${F.linhas.map(g=>`<tr><td>${F.longo?MES_C[+g.k.slice(5)-1]+'/'+g.k.slice(0,4):fdata(g.k)}</td>${cel(g.si,g.si<0?'neg':'')}${cel(g.ent,'pos')}${cel(g.sai,'neg')}${cel(g.sf,g.sf<0?'neg':'')}</tr>`).join('')}</tbody></table></div>`:'<p class="muted" style="padding:0 18px 12px">Nenhuma entrada ou saída no período.</p>'}</div>`;
}
function relDRE(L,tR,tD){
  const ag = tipo => { const o={}; L.filter(l=>l.tipo===tipo).forEach(l=>{ const k=nomeCat(l.categoria_id); o[k]=(o[k]||0)+Number(l.valor); }); return Object.entries(o).sort((a,b)=>b[1]-a[1]); };
  const lin=(arr,tot)=>arr.map(([k,v])=>`<tr><td style="padding-left:24px">${esc(k)}</td><td class="num">${brl(v)}</td><td class="num muted">${tot?(v/tot*100).toFixed(1).replace('.',',')+'%':''}</td></tr>`).join('');
  return `<table id="tblAgr"><thead><tr><th>Conta</th><th class="num">Valor</th><th class="num">%</th></tr></thead><tbody>
    <tr><td><b>Receitas</b></td><td class="num"><b>${brl(tR)}</b></td><td></td></tr>${lin(ag('receita'),tR)}
    <tr><td><b>Despesas</b></td><td class="num"><b>${brl(tD)}</b></td><td></td></tr>${lin(ag('despesa'),tD)}
    <tr><td><b>Resultado</b></td><td class="num ${tR-tD<0?'neg':'pos'}"><b>${brl(tR-tD)}</b></td><td class="num muted">${tR?((tR-tD)/tR*100).toFixed(1).replace('.',',')+'% das receitas':''}</td></tr></tbody></table>`;
}
function relTabela(L,ref,ambos){
  if(!L.length) return '<div class="empty">Nenhum lançamento com esses filtros.</div>';
  return `<table><thead><tr><th>Data</th><th>Vencimento</th><th>Pagamento</th>${ambos?'<th>Área</th>':''}<th>Descrição</th><th>Favorecido</th><th>Categoria</th><th>Conta</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>
  ${L.map(l=>{ const st=statusL(l); const p=byId(S.processos,l.processo_id); const sinal=l.tipo==='despesa'?'−':l.tipo==='transferencia'?'⇄ ':'';
    return `<tr style="cursor:pointer" onclick="formLanc('${l.id}')"><td>${fdata(l.data)}</td><td>${fdata(l.vencimento)}</td><td>${fdata(l.data_pagamento)}</td>${ambos?`<td>${l.escopo==='pessoal'?'Pessoal':'Consultório'}</td>`:''}
    <td>${esc(l.descricao)}${sufParc(l)}${l.cliente_id?`<br><span class="muted">${esc(nomeCli(l.cliente_id))}${p?' · '+esc(p.numero||''):''}</span>`:''}</td>
    <td>${esc(nomeFav(l.favorecido_id))}</td><td>${l.tipo==='transferencia'?'<span class="muted">Transferência</span>':esc(nomeCat(l.categoria_id))}</td><td>${esc(nomeContaA(l.conta_id))}${l.tipo==='transferencia'?' → '+esc(nomeContaA(l.conta_destino_id)):''}</td>
    <td><span class="pill ${l.tipo==='transferencia'?'neu':st.cls}">${l.tipo==='transferencia'?'Transf.':st.t}</span></td><td class="num ${l.tipo==='receita'?'pos':''}">${sinal}${brl(l.valor)}${difTxt(l)}</td></tr>`; }).join('')}</tbody></table>`;
}
window.relLimpar=(ctx='rel')=>{ const ag=FILTROS[ctx].agrupar; Object.assign(FILTROS[ctx],novoFiltro(FILTRO_PADRAO[ctx]),{agrupar:ag}); render(); };
window.exportarRelatorio = (ctx='rel') => {
  const RF=FILTROS[ctx]; const {L,ref,de,ate} = relDados(RF);
  const wb=XLSX.utils.book_new();
  const sum=t=>L.filter(l=>l.tipo===t).reduce((s,l)=>s+Number(l.valor),0);
  const res=[['Relatório Consultório Dra. Dalila Soares'],['Filtros', relResumoTexto(de,ate,RF)],['Gerado em', new Date().toLocaleString('pt-BR')],[],['Receitas',sum('receita')],['Despesas',sum('despesa')],['Resultado',sum('receita')-sum('despesa')],['Em aberto',L.filter(l=>!l.pago&&l.tipo!=='transferencia').reduce((s,l)=>s+Number(l.valor),0)],['Lançamentos',L.length]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumo');
  if(ctx==='rel'){ const escs=RF.escopo==='ambos'?['pessoal','escritorio']:[S.escopo]; const F=fluxoDoRelatorio(RF, de, ate, escs);
    const fc=[['Fluxo de caixa', fdata(F.de)+' a '+fdata(F.ate)],[],['Conta','Saldo inicial','Entradas','Saídas','Saldo final']].concat(F.porConta.map(x=>[x.c.nome,x.si,x.ent,x.sai,x.sf]),[['Total',F.tot.si,F.tot.ent,F.tot.sai,F.tot.sf]],
      F.aRec||F.aPag?[[],['Previsto até '+fdata(F.ate),'','+ a receber',F.aRec,''],['','','− a pagar',F.aPag,''],['','','Saldo previsto','',F.prev]]:[],
      [[],[F.longo?'Mês':'Dia','Saldo inicial','Entradas','Saídas','Saldo final']], F.linhas.map(g=>[F.longo?g.k:fdata(g.k),g.si,g.ent,g.sai,g.sf]));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(fc), 'Fluxo de caixa'); }
  const tb=ctx==='rel'&&$('#tblAgr'); if(tb) XLSX.utils.book_append_sheet(wb, XLSX.utils.table_to_sheet(tb,{raw:false}), RF.agrupar==='dre'?'DRE':'Por '+AGR[RF.agrupar].slice(0,24).replace(/[\/\\?*\[\]:]/g,'-'));
  const rows=L.map(l=>({Data:fdata(l.data),Vencimento:fdata(l.vencimento),Pagamento:fdata(l.data_pagamento),Área:l.escopo==='pessoal'?'Pessoal':'Consultório',Tipo:l.tipo,Descrição:l.descricao+(l.total_parcelas>1?` (${l.parcela}/${l.total_parcelas})`:''),Favorecido:nomeFav(l.favorecido_id),Cliente:nomeCli(l.cliente_id),Processo:byId(S.processos,l.processo_id)?.numero||'',Honorário:NAT[l.natureza_honorario]||'',Categoria:l.tipo==='transferencia'?'':nomeCat(l.categoria_id),Conta:nomeConta(l.conta_id),'Conta destino':nomeConta(l.conta_destino_id),Situação:l.tipo==='transferencia'?'Transferência':statusL(l).t,'Valor previsto':l.valor_original!=null?Number(l.valor_original):'',Valor:(l.tipo==='despesa'?-1:1)*Number(l.valor),'Forma de pagamento':l.forma_pagamento||(l.efi_charge_id?'Boleto':''),'Nº contrato':l.numero_contrato||'',Declarado:l.escopo==='escritorio'&&l.tipo==='receita'?(l.declarado?'Sim':'Não'):'','NF emitida':l.escopo==='escritorio'&&l.tipo==='receita'?(l.nf_emitida?'Sim':'Não'):'','Nº NF':l.nf_numero||'',Observações:l.obs&&!l.obs.startsWith('fatura:')?l.obs:''}));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Lançamentos');
  XLSX.writeFile(wb, `${ctx==='rel'?'relatorio':'lancamentos'}_${de}_a_${ate}.xlsx`);
};

/* ---------- CADASTROS ---------- */
VIEWS.cadastros = () => {
  $('#view').innerHTML = `<div class="grid g2">
  <div class="card"><div class="row" style="margin-bottom:8px"><h3 class="grow" style="margin:0">Contas e cartões</h3><button class="btn sm pri" onclick="formConta()">+ Conta</button></div>
    ${contasE().map(c=>`<div class="list-item"><span class="grow">${esc(c.nome)} ${!c.ativo?'<span class="pill neu">inativa</span>':''}<br><span class="muted">${tipoContaNome(c.tipo)}</span></span>${c.tipo==='cartao'?`<span>${linhaCartao(c)}</span>`:`<b>${brl(saldoConta(c))}</b>`}<button class="btn sm" onclick="formConta('${c.id}')">Editar</button></div>`).join('')||'<div class="empty">Nenhuma conta.</div>'}</div>
  <div class="card"><div class="row" style="margin-bottom:8px"><h3 class="grow" style="margin:0">Categorias</h3><button class="btn sm pri" onclick="formCat()">+ Categoria</button></div>
    ${['receita','despesa'].map(t=>`<div class="muted" style="margin:10px 0 2px;font-size:12px;text-transform:uppercase">${t==='receita'?'Receitas':'Despesas'}</div>`+catsE(t).map(c=>`<div class="list-item"><span class="grow">${esc(c.nome)}</span><button class="btn sm" onclick="formCat('${c.id}')">Editar</button></div>`).join('')).join('')}</div>
  </div>`;
};
window.formConta = id => {
  const c = id?byId(S.contas,id):{nome:'',tipo:'corrente',saldo_inicial:0,limite:'',dia_fechamento:'',dia_vencimento:'',ativo:true};
  abrirModal(`<h3>${id?'Editar':'Nova'} conta</h3>
  <div class="fgrid"><label class="f s2"><span>Nome</span><input id="ctNome" value="${esc(c.nome)}" placeholder="Ex.: Banco do Brasil, Nubank..."></label>
  <label class="f"><span>Tipo</span><select id="ctTipo">${['corrente','poupanca','carteira','investimento','cartao'].map(t=>`<option value="${t}" ${c.tipo===t?'selected':''}>${tipoContaNome(t)}</option>`).join('')}</select></label>
  <label class="f"><span id="ctSaldoLbl">Saldo inicial</span><input id="ctSaldo" type="number" step="0.01" value="${c.saldo_inicial}"></label>
  <div class="s2 fgrid" id="ctCartao" style="grid-template-columns:1fr 1fr 1fr;gap:0 12px">
    <label class="f"><span>Limite</span><input id="ctLim" type="number" step="0.01" value="${c.limite??''}"></label>
    <label class="f"><span>Dia de fechamento</span><input id="ctFech" type="number" min="1" max="31" value="${c.dia_fechamento??''}"></label>
    <label class="f"><span>Dia de vencimento</span><input id="ctVenc" type="number" min="1" max="31" value="${c.dia_vencimento??''}"></label></div>
  <label class="chk s2"><input type="checkbox" id="ctAtivo" ${c.ativo?'checked':''}> Conta ativa</label></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="ctDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="ctOk">Salvar</button></div>`);
  const tg=()=>{ const cart=$('#ctTipo').value==='cartao'; $('#ctCartao').classList.toggle('hidden',!cart); $('#ctSaldoLbl').textContent=cart?'Limite já usado hoje (faturas em aberto)':'Saldo inicial'; }; $('#ctTipo').onchange=tg; tg();
  $('#ctOk').onclick = async()=>{
    const cart=$('#ctTipo').value==='cartao';
    const row={escopo:S.escopo,nome:$('#ctNome').value.trim(),tipo:$('#ctTipo').value,saldo_inicial:Number($('#ctSaldo').value)||0,limite:cart&&$('#ctLim').value?Number($('#ctLim').value):null,dia_fechamento:cart&&$('#ctFech').value?Number($('#ctFech').value):null,dia_vencimento:cart&&$('#ctVenc').value?Number($('#ctVenc').value):null,ativo:$('#ctAtivo').checked};
    if(!row.nome){toast('Informe o nome.');return;}
    if(id){ await q(sb.from('contas').update(row).eq('id',id)); Object.assign(c,row);} else { const d=await q(sb.from('contas').insert(row).select()); S.contas.push(...d);} fecharModal(); render();
  };
  if(id) $('#ctDel').onclick=()=>confirmar('Excluir esta conta? Os lançamentos ficam sem conta vinculada. Se só não usa mais, prefira desmarcar "Conta ativa".',async()=>{ await q(sb.from('contas').delete().eq('id',id)); S.contas=S.contas.filter(x=>x.id!==id); S.lanc.forEach(l=>{ if(l.conta_id===id)l.conta_id=null; if(l.conta_destino_id===id)l.conta_destino_id=null; }); render(); });
};
window.formCat = id => {
  const c = id?byId(S.categorias,id):{nome:'',tipo:'despesa'};
  abrirModal(`<h3>${id?'Editar':'Nova'} categoria</h3><div class="fgrid"><label class="f"><span>Nome</span><input id="caNome" value="${esc(c.nome)}"></label>
  <label class="f"><span>Tipo</span><select id="caTipo"><option value="despesa" ${c.tipo==='despesa'?'selected':''}>Despesa</option><option value="receita" ${c.tipo==='receita'?'selected':''}>Receita</option></select></label></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="caDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="caOk">Salvar</button></div>`);
  $('#caOk').onclick=async()=>{ const row={escopo:S.escopo,nome:$('#caNome').value.trim(),tipo:$('#caTipo').value}; if(!row.nome){toast('Informe o nome.');return;}
    if(id){ await q(sb.from('categorias').update(row).eq('id',id)); Object.assign(c,row);} else { const d=await q(sb.from('categorias').insert(row).select()); S.categorias.push(...d);} fecharModal(); render(); };
  if(id) $('#caDel').onclick=()=>confirmar('Excluir esta categoria? Os lançamentos ficam "Sem categoria".',async()=>{ await q(sb.from('categorias').delete().eq('id',id)); S.categorias=S.categorias.filter(x=>x.id!==id); S.lanc.forEach(l=>{ if(l.categoria_id===id)l.categoria_id=null; }); render(); });
};

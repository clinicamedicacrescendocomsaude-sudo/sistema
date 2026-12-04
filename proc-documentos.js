/* =====================================================================
   DOCUMENTOS
   ===================================================================== */
const modeloCache = {};
async function baixarModelo(m){
  if(modeloCache[m.id]) return modeloCache[m.id];
  // URL assinada + no-store: evita receber versão antiga do modelo guardada em cache
  const { data, error } = await sb.storage.from('modelos').createSignedUrl(m.arquivo, 120);
  if(error){ toast('Erro ao baixar modelo: '+error.message); throw error; }
  const r = await fetch(data.signedUrl+'&v='+Date.now(), {cache:'no-store'});
  if(!r.ok){ toast('Erro ao baixar modelo ('+r.status+').'); throw new Error('download '+r.status); }
  const buf = await r.arrayBuffer(); modeloCache[m.id]=buf; return buf;
}
function tagsDoModelo(buf){
  const zip=new PizZip(buf); const tags=new Set();
  Object.keys(zip.files).filter(n=>/^word\/(document|header\d*|footer\d*)\.xml$/.test(n)).forEach(n=>{
    const txt=zip.file(n).asText().replace(/<[^>]+>/g,'');
    (txt.match(/\{[#\/]?[a-z_0-9]+\}/g)||[]).forEach(t=>tags.add(t.replace(/[{}#\/]/g,'')));
  });
  return tags;
}
const TAGS_CLIENTE = ['nome','nacionalidade','estado_civil','profissao','rg','orgao_rg','cpf','endereco','naturalidade','naturalidade_uf','nome_mae','nome_pai','apelido','conjuge','regime_bens','data_casamento','pis_nit','ctps','banco','chave_pix'];
// dados extras do cliente disponíveis nos modelos
const extrasCli = c => ({apelido:c.apelido||'',conjuge:(c.conjuge_id&&byId(S.clientes,c.conjuge_id)?.nome)||c.conjuge_nome||'',regime_bens:c.regime_bens||'',data_casamento:c.data_casamento?c.data_casamento.split('-').reverse().join('/'):'',pis_nit:c.pis_nit||'',ctps:c.ctps||'',banco:c.banco||'',chave_pix:c.chave_pix||''});
const TAG_ROTULO = {comarca:'Comarca',objeto:'Objeto (ação / serviço)',instancias:'Instâncias',percentual_exito:'Percentual de êxito',entrada:'Entrada',venc_entrada:'Vencimento da entrada',n_parcelas:'Nº de parcelas',valor_parcela:'Valor de cada parcela',venc_parcela1:'Vencimento da 1ª parcela',forma_pagamento:'Forma de pagamento',desconto:'Desconto condicional',numero_contrato:'Nº do contrato',cidade:'Cidade',numero_processo:'Nº do processo',vara:'Juízo / vara',parte_contraria:'Parte contrária'};

/* nº do contrato: ANO.697/SEQ  (ex.: 2026.697/205) · SEQ segue de 1 em 1 a partir do maior já usado (último manual: 204) */
const CTR_FIXO='697', CTR_ULTIMO_MANUAL=204;
/* "primeira" -> "primeira instância"; "primeira e segunda" -> "primeira e segunda instâncias" */
function instSufixo(v){
  v=(v||'').trim(); if(/inst[âa]ncia/i.test(v)) return '';
  if(!v) return ' instância';
  const plural=/(\se\s|,|\/|;|\bambas\b|\btodas\b|\bdemais\b)/i.test(v) || /^\s*(duas|tr[êe]s|\d{1,}\s*[ªa]?\s*e)/i.test(v);
  return plural?' instâncias':' instância';
}
function proximoNumeroContrato(){
  let max=CTR_ULTIMO_MANUAL;
  (S.contratos||[]).forEach(c=>{ const m=String(c.numero||'').match(/\.697\/(\d+)\s*$/); if(m) max=Math.max(max,Number(m[1])); });
  return `${new Date().getFullYear()}.${CTR_FIXO}/${max+1}`;
}
window.ctrReabrir = id => { const k=S.contratos.find(x=>x.id===id); if(!k) return; fecharModal(); S.docPre={cliente_id:k.cliente_id||'', processo_id:k.processo_id||'', ctrEdit:id}; S.area='proc'; S.view='p_documentos'; render(); };
window.gerarPara = (cliId, procId) => { S.docPre={cliente_id:cliId||'', processo_id:procId||''}; S.area='proc'; S.view='p_documentos'; render(); };

VIEWS.p_documentos = () => {
  const pre=S.docPre||{}; S.docPre=null;
  if(!S.modelos.length){ $('#view').innerHTML='<div class="card empty">Nenhum modelo cadastrado ainda. Envie seus modelos .docx em "Modelos".</div>'; return; }
  const cats={cliente:'Procuração e declarações', contrato:'Contratos'};
  $('#view').innerHTML = `<div class="grid g2" style="align-items:start">
  <div class="card"><h3>1. Cliente e processo</h3>
    <label class="f"><span>Cliente</span><input id="dCliB" list="dlCli" placeholder="Digite para buscar o cliente" autocomplete="off"><datalist id="dlCli">${S.clientes.filter(c=>c.ativo!==false).map(c=>`<option value="${esc(c.nome)}">${repDeCli(c)?'rep. '+esc(repDeCli(c).nome):''}</option>`).join('')}</datalist></label>
    <div id="dCliInfo" class="muted" style="font-size:12.5px;margin:-4px 0 10px"></div>
    <label class="f"><span>Processo (opcional)</span><select id="dProc"><option value="">—</option></select></label>
    <div class="fgrid"><label class="f"><span>Cidade</span><input id="dCid" value="Diamantina" list="dlCid"><datalist id="dlCid"><option value="Diamantina"><option value="Montes Claros"><option value="Turmalina"></datalist></label>
    <label class="f"><span>Data do documento</span><input id="dData" type="date" value="${hoje()}"></label></div>
    <h3 style="margin-top:8px">2. Documentos</h3>
    ${Object.entries(cats).map(([k,t])=>{ const M=S.modelos.filter(m=>m.categoria===k && (k!=='contrato'||pode('contratos','gerar'))); return M.length?`<div class="muted" style="font-size:12px;text-transform:uppercase;margin:8px 0 4px">${t}</div>`+M.map(m=>`<label class="chk"><input type="${k==='contrato'?'radio':'checkbox'}" name="${k==='contrato'?'dCtr':'dDoc'}" value="${m.id}"> ${esc(m.nome)}</label>`).join(''):''; }).join('')}
    ${S.modelos.some(m=>m.categoria==='contrato')&&pode('contratos','gerar')?`<label class="chk"><input type="radio" name="dCtr" value="" checked> Nenhum contrato</label>`:''}
  </div>
  <div><div class="card hidden" id="dProcBox" style="margin-bottom:14px"><h3>Procuração</h3>
    <div class="seg" style="margin-bottom:10px"><button type="button" data-pt="geral" class="on">Geral</button><button type="button" data-pt="especifica">Específica (poderes especiais)</button></div>
    <div id="dPEsp" class="hidden">
      <label class="chk" id="dPVincW"><input type="checkbox" id="dPVinc"> Vinculada ao processo escolhido</label>
      <label class="f"><span id="dPFinL">Finalidade</span><textarea id="dPFin" rows="2" placeholder="Ex.: ajuizar ação de divórcio em face de Fulano de Tal"></textarea></label>
    </div>
    <div class="muted" style="font-size:12.5px;background:#fafbfc;border-radius:8px;padding:8px 10px">No documento: "O <b>objeto</b> desta procuração é <span id="dPPrev"></span>"</div>
    <div class="err" id="dPErr"></div></div>
  <div class="card" id="dCtrBox"><h3>3. Dados do contrato</h3><div class="muted">Escolha um contrato à esquerda para preencher valores e condições.</div></div>
  </div></div>
  <div class="card" style="margin-top:14px"><div class="row"><span class="grow" id="dResumo" class="muted"></span>
    <label class="chk" style="margin:0 12px 0 0" id="dLancW"><input type="checkbox" id="dLanc" checked> Lançar honorários do contrato no financeiro</label>
    <button class="btn" id="dSalvar" title="Registra o contrato e os lançamentos no financeiro sem gerar o documento (ex.: contrato antigo, feito fora do sistema)">💾 Salvar sem gerar documento</button><button class="btn" id="dAss" title="Gera o PDF e cria o link para o cliente assinar eletronicamente">✍ Enviar para assinatura</button><button class="btn" id="dPdf">Baixar PDF</button><button class="btn pri" id="dWord">Baixar Word</button></div>
    <p class="muted" style="font-size:12.5px;margin:8px 0 0">Cada documento sai num arquivo Word separado, idêntico ao modelo. O PDF é convertido pelo próprio Word on-line, no seu OneDrive; na primeira vez a Microsoft pede login e autorização.</p><div class="err" id="dErr"></div></div>`;
  let cli=null;
  const setCli=c=>{ cli=c; const info=$('#dCliInfo');
    if(!c){ info.textContent=''; $('#dProc').innerHTML='<option value="">—</option>'; return; }
    const campos = (c.tipo||'PF')==='PJ' ? [['documento','CNPJ'],['endereco','endereço da sede']] : (ehMenor(c)||c.incapaz) ? [['nascimento','data de nascimento'],['nacionalidade','nacionalidade']] : [['documento','CPF'],['rg','RG'],['endereco','endereço'],['estado_civil','estado civil'],['profissao','profissão'],['nacionalidade','nacionalidade']];
    const repC=byId(S.clientes,c.representante_id);
    const falt=campos.filter(([k])=>!c[k]).map(x=>x[1]).concat(repC&&precisaRep(c)?[['documento','CPF'],['rg','RG'],['endereco','endereço'],['estado_civil','estado civil'],['profissao','profissão']].filter(([k])=>!repC[k]).map(x=>x[1]+' do representante'):[]);
    const rep=byId(S.clientes,c.representante_id);
    const repInfo = precisaRep(c) ? (rep ? `<div style="margin-top:4px;color:#8a6500"><b>${(c.tipo||'PF')==='PJ'?'Pessoa jurídica':'Cliente '+(c.incapaz?'incapaz':'menor ('+idadeDe(c.nascimento)+' anos)')}</b>: os documentos sairão em nome de ${esc(c.nome)}, ${(c.tipo||'PF')==='PJ'?'representada':'representado(a)'} por ${esc(qualidadeComArtigo(c.representante_qualidade))}, ${esc(rep.nome)}, que assina.</div>` : `<div class="neg" style="margin-top:4px"><b>${(c.tipo||'PF')==='PJ'?'Pessoa jurídica sem sócio/representante':'Cliente menor ou incapaz sem representante'}.</b> Informe no cadastro antes de gerar.</div>`) : '';
    info.innerHTML = (falt.length?`<span class="neg">Faltam no cadastro: ${falt.join(', ')}.</span> <a style="cursor:pointer;text-decoration:underline" onclick="formCliente('${c.id}',()=>{S.docPre={cliente_id:'${c.id}',processo_id:$('#dProc').value};render()})">Completar</a>`:'Cadastro completo.') + repInfo;
    const P=procsDoCli(c.id); $('#dProc').innerHTML='<option value="">—</option>'+P.map(p=>`<option value="${p.id}">${esc(p.acao||'')} ${esc(p.numero||'')}</option>`).join('');
    if(P.length===1) $('#dProc').value=P[0].id; montaCtr(); pintaProc(); };
  $('#dCliB').oninput=()=>{ const c=S.clientes.find(x=>x.nome===$('#dCliB').value); if(c||!$('#dCliB').value) setCli(c||null); };
  let editId=null;
  if(pre.cliente_id){ const c=byId(S.clientes,pre.cliente_id); if(c){ $('#dCliB').value=c.nome; setCli(c); if(pre.processo_id) $('#dProc').value=pre.processo_id; } }
  if(pre.ctrEdit){ const k=S.contratos.find(x=>x.id===pre.ctrEdit), m=k&&S.modelos.find(x=>x.nome===k.modelo&&x.categoria==='contrato');
    if(k&&m) setTimeout(async()=>{ editId=k.id; const r=document.querySelector(`input[name=dCtr][value="${m.id}"]`); if(r) r.checked=true; await montaCtr(); preencherCtr(k); },0);
    else if(k) setTimeout(()=>toast('O modelo "'+k.modelo+'" não existe mais em Modelos.'),0); }
  function preencherCtr(k){
    const d=k.dados||{}, raw=d._raw, set=(id,v)=>{ const e=$('#'+id); if(e&&v!=null){ if(e.type==='checkbox') e.checked=!!v; else e.value=v; } };
    const num=t=>{ const m=String(t||'').match(/[\d.]+,\d{2}/); return m?Number(m[0].replace(/\./g,'').replace(',','.')):0; };
    const iso=t=>{ const m=String(t||'').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m?`${m[3]}-${m[2]}-${m[1]}`:''; };
    let itens;
    if(raw){ Object.entries(raw.campos||{}).forEach(([id,v])=>set(id,v)); itens=raw.itens||[]; if(raw.cidade) $('#dCid').value=raw.cidade; if(raw.data) $('#dData').value=raw.data; if(raw.antec!=null) set('dAntec',raw.antec); }
    else {
      Object.keys(d).forEach(t=>{ if(typeof d[t]==='string' && $('#c_'+t) && !['entrada','venc_entrada','n_parcelas','valor_parcela','venc_parcela1','desconto','forma_pagamento'].includes(t)) set('c_'+t,d[t]); });
      set('c_numero_contrato',d.numero_contrato||k.numero||''); if(d.cidade) $('#dCid').value=d.cidade;
      set('c_desconto',num(d.desconto)); set('c_entrada',num(d.entrada)); set('c_venc_entrada',iso(d.venc_entrada)); set('c_n_parcelas',parseInt(d.n_parcelas)||0);
      if(iso(d.venc_parcela1)) set('c_venc_parcela1',iso(d.venc_parcela1)); set('c_forma_pagamento',d.forma_pagamento||'');
      itens=(d.itens||[]).map(x=>({descricao:x.descricao||'',fundamentacao:x.fundamentacao||'',valor:num(x.valor)}));
    }
    if($('#cItens') && itens){ $('#cItens tbody').innerHTML=''; itens.forEach(it=>{ $('#cAddItem').click(); const tr=[...document.querySelectorAll('#cItens tbody tr')].pop(), i=tr.querySelectorAll('input'); i[0].value=it.descricao||''; i[1].value=it.fundamentacao||''; i[2].value=it.valor||''; }); if(!itens.length) $('#cAddItem').click(); }
    ['c_desconto','c_forma_pagamento','c_forma_entrada'].forEach(id=>{ const e=$('#'+id); if(e){ e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true})); } });
    const L=lancsDoContrato(k), fixos=L.filter(l=>l.pago || (l.efi_charge_id && !['canceled','expired'].includes(l.boleto_status)));
    const av=document.createElement('div'); av.className='card'; av.style.cssText='background:#eef4ff;border:1px solid #b7cdf5;margin:0 0 12px;padding:10px 14px;font-size:13px';
    av.innerHTML=`<b>Editando o contrato ${esc(k.numero||'')}.</b> Ao salvar, o contrato é atualizado (não cria outro)${L.length?' e as parcelas em aberto no financeiro são refeitas com os novos valores':''}.${fixos.length?` <b>${fixos.length} parcela(s) já paga(s) ou com boleto emitido</b> ficam como estão.`:''} <a style="cursor:pointer;text-decoration:underline" onclick="S.view='p_contratos';render()">Cancelar edição</a>`;
    $('#dCtrBox').prepend(av);
    $('#dSalvar').textContent='💾 Salvar alterações'; $('#dSalvar').title='Atualiza o contrato e refaz as parcelas em aberto, sem gerar documento';
    $('#dLanc').checked = L.length>0 || !k.total; modalSujo=false;
  }
  var procTipo='geral';
  function juizo(v){ return !v ? '' : /^ju[ií]zo/i.test(v) ? v : (/^(juizado|n[uú]cleo|posto|cejusc|tribunal)/i.test(v)?'Juízo do ':'Juízo da ')+v; }
  function objetoProc(validar){ procTipo=procTipo||'geral';
    if(procTipo==='geral') return 'representar a Outorgante em todos os atos processuais ou administrativos, perante qualquer juízo, tribunal ou repartição pública.';
    const p=byId(S.processos,$('#dProc').value), vinc=$('#dPVinc').checked && p, fin=$('#dPFin').value.trim().replace(/\.$/,'');
    if(vinc) return `representar a Outorgante, com poderes especiais, nos autos do processo n.º ${p.numero||'(sem número)'}${p.vara?', em trâmite perante o '+juizo(p.vara):''}${fin?', para '+fin:''}, podendo praticar todos os atos necessários ao fiel cumprimento deste mandato.`;
    if(!fin){ if(validar) throw new Error('Procuração específica: descreva a finalidade (ex.: ajuizar ação de divórcio em face de Fulano).'); return 'representar a Outorgante, com poderes especiais, para [finalidade].'; }
    return `representar a Outorgante, com poderes especiais, para ${fin}.`;
  }
  function pintaProc(){
    const temProc=[...document.querySelectorAll('input[name=dDoc]:checked')].some(i=>/procura/i.test(byId(S.modelos,i.value)?.nome||''));
    $('#dProcBox').classList.toggle('hidden',!temProc);
    document.querySelectorAll('#dProcBox [data-pt]').forEach(b=>b.classList.toggle('on',b.dataset.pt===procTipo));
    $('#dPEsp').classList.toggle('hidden',procTipo!=='especifica');
    const p=byId(S.processos,$('#dProc').value);
    $('#dPVincW').classList.toggle('hidden',!p);
    if(!p) $('#dPVinc').checked=false;
    $('#dPFinL').textContent = $('#dPVinc').checked ? 'Finalidade (opcional)' : 'Finalidade';
    $('#dPFin').placeholder = $('#dPVinc').checked ? 'Ex.: apresentar contestação, interpor recurso, firmar acordo' : (p?.acao?`Ex.: ajuizar ${p.acao.split(' · ')[0].toLowerCase()}${p.parte_contraria?' em face de '+p.parte_contraria:''}`:'Ex.: ajuizar ação de divórcio em face de Fulano de Tal');
    $('#dPPrev').textContent=objetoProc(false);
  }
  document.querySelectorAll('#dProcBox [data-pt]').forEach(b=>b.onclick=()=>{ procTipo=b.dataset.pt; if(procTipo==='especifica' && $('#dProc').value) $('#dPVinc').checked=true; pintaProc(); });
  $('#dPVinc').onchange=pintaProc; $('#dPFin').oninput=pintaProc;
  document.querySelectorAll('input[name=dDoc]').forEach(i=>i.addEventListener('change',pintaProc));
  window._objetoProc=objetoProc;
  $('#dProc').onchange=()=>{ montaCtr(); pintaProc(); };
  document.querySelectorAll('input[name=dCtr]').forEach(r=>r.onchange=()=>montaCtr());
  let ctrTags=new Set();
  async function montaCtr(){
    const mid=document.querySelector('input[name=dCtr]:checked')?.value; const box=$('#dCtrBox');
    $('#dLancW').classList.toggle('hidden',!mid || !ehDono());
    if(!mid){ box.innerHTML='<h3>3. Dados do contrato</h3><div class="muted">Escolha um contrato à esquerda para preencher valores e condições.</div>'; ctrTags=new Set(); return; }
    const m=byId(S.modelos,mid); box.innerHTML='<h3>3. Dados do contrato</h3><div class="muted">Carregando modelo...</div>';
    ctrTags=tagsDoModelo(await baixarModelo(m));
    const p=byId(S.processos,$('#dProc').value);
    const has=t=>ctrTags.has(t);
    let h='<h3>3. Dados do contrato</h3><div class="fgrid">';
    if(has('numero_contrato')) h+=`<label class="f"><span>Nº do contrato</span><input id="c_numero_contrato" value="${proximoNumeroContrato()}"></label>`;
    if(has('comarca')) h+=`<label class="f"><span>Comarca</span><input id="c_comarca" value="${esc(p?.comarca?(p.comarca+'/MG'):'')}" placeholder="Ex.: Montes Claros/MG"></label>`;
    if(has('objeto')) h+=`<label class="f s2"><span>Objeto (ação / serviço)</span><input id="c_objeto" value="${esc(p?.acao?p.acao.toLowerCase():'')}"></label>`;
    if(has('instancias')) h+=`<label class="f"><span>Instâncias</span><select id="c_instancias"><option>primeira</option><option>primeira e segunda</option><option>primeira, segunda e terceira</option><option>segunda</option><option>terceira</option></select></label>`;
    if(has('percentual_exito')) h+=`<label class="f"><span>Percentual de êxito</span><input id="c_percentual_exito" placeholder="Ex.: 20% (vinte por cento)"></label>`;
    h+='</div>';
    if(has('itens')){
      h+=`<div class="muted" style="font-size:12px;text-transform:uppercase;margin:6px 0">Honorários pró-labore</div><table id="cItens"><thead><tr><th>Descrição</th><th>Fundamentação</th><th class="num" style="width:120px">Valor</th><th></th></tr></thead><tbody></tbody></table>
      <button class="btn sm" type="button" id="cAddItem" style="margin:8px 0">+ Item</button>
      <div class="fgrid"><label class="f"><span>Desconto condicional (R$)</span><input id="c_desconto" type="number" step="0.01" value="0"></label><div class="kpi" style="align-self:end;margin-bottom:10px"><div class="lbl">Total</div><div class="val" id="cTot">R$ 0,00</div></div>
      <label class="f"><span>Entrada (R$)</span><input id="c_entrada" type="number" step="0.01" value="0"></label><label class="f"><span>Vencimento / data da entrada</span><input id="c_venc_entrada" type="date" value=""></label>
      <label class="f"><span>Forma de pagamento da entrada</span><input id="c_forma_entrada" list="dlForma" value="" placeholder="Igual às parcelas"></label><label class="f" id="cNEntW"><span>Entrada em quantas vezes</span><input id="c_n_entrada" type="number" min="1" max="24" value="1"><small id="cNEntInfo" class="muted" style="display:block;margin-top:3px;font-size:12px"></small></label>
      <label class="f"><span>Nº de parcelas</span><input id="c_n_parcelas" type="number" min="0" value="0"></label><label class="f"><span>Valor de cada parcela</span><input id="c_valor_parcela" type="number" step="0.01" readonly style="background:#f4f5f7"><small id="cUltParc" class="muted" style="display:block;margin-top:3px;font-size:12px"></small></label>
      <label class="f"><span>Vencimento da 1ª parcela</span><input id="c_venc_parcela1" type="date" value="${addMeses(hoje(),1)}"></label>
      <label class="f"><span>Forma de pagamento das parcelas</span><input id="c_forma_pagamento" list="dlForma" value="" placeholder="Escolha ou digite"><datalist id="dlForma"><option value="Pix"><option value="Boleto"><option value="Transferência bancária"><option value="Dinheiro"><option value="Cartão de crédito"></datalist></label>
      <label class="chk s2 hidden" id="dAntecW"><input type="checkbox" id="dAntec" checked> Cartão com antecipação programada (no financeiro, a baixa quita todas as parcelas pelo valor líquido)</label></div>`;
    }
    const outras=[...ctrTags].filter(t=>!TAGS_CLIENTE.includes(t) && !['inst_sufixo','qual_a','rep_nome','qual_b','qualificacao','assinatura','objeto_proc','data_extenso','cidade','itens','n','descricao','fundamentacao','valor','subtotal','total','numero_contrato','comarca','objeto','instancias','percentual_exito','desconto','entrada','venc_entrada','n_parcelas','valor_parcela','venc_parcela1','forma_pagamento','numero_processo','vara','parte_contraria'].includes(t));
    if(outras.length) h+='<div class="fgrid">'+outras.map(t=>`<label class="f"><span>${esc(TAG_ROTULO[t]||t)}</span><input id="c_${t}"></label>`).join('')+'</div>';
    box.innerHTML=h;
    if(has('itens')){
      const addItem=(d='',f='',v='')=>{ const tr=document.createElement('tr'); tr.innerHTML=`<td><input value="${esc(d)}" style="width:100%;padding:5px;border:1px solid var(--line);border-radius:5px"></td><td><input value="${esc(f)}" placeholder="Tabela OAB/MG, item" style="width:100%;padding:5px;border:1px solid var(--line);border-radius:5px"></td><td><input type="number" step="0.01" value="${v}" style="width:110px;padding:5px;border:1px solid var(--line);border-radius:5px;text-align:right"></td><td><button class="btn sm" type="button">×</button></td>`; tr.querySelector('button').onclick=()=>{ tr.remove(); calc(); }; tr.querySelectorAll('input').forEach(i=>i.oninput=calc); $('#cItens tbody').appendChild(tr); };
      $('#cAddItem').onclick=()=>addItem(); addItem(p?.acao||'', '', '');
      ['c_desconto','c_entrada','c_n_parcelas'].forEach(i=>$('#'+i).oninput=calc);
    }
    calc();
  }
  const itensDigitados=()=>[...document.querySelectorAll('#cItens tbody tr')].map(tr=>{ const i=tr.querySelectorAll('input'); return {descricao:i[0].value.trim(),fundamentacao:i[1].value.trim(),valor:Number(i[2].value)||0}; }).filter(x=>x.descricao||x.valor);
  function calc(){
    if(!$('#cItens')) return;
    const sub=itensDigitados().reduce((s,i)=>s+i.valor,0), desc=Number($('#c_desconto').value)||0, tot=Math.max(0,sub-desc), ent=Number($('#c_entrada').value)||0, n=Number($('#c_n_parcelas').value)||0;
    $('#cTot').textContent=brl(tot);
    // parcelas iguais (arredondadas para baixo no centavo); a última absorve a diferença
    const vp = n>0 ? Math.floor((tot-ent)/n*100+1e-6)/100 : 0;
    $('#c_valor_parcela').value = n>0 ? vp.toFixed(2) : '';
    const ult = n>0 ? Math.round((tot-ent-vp*(n-1))*100)/100 : 0;
    const h=$('#cUltParc'); if(h) h.textContent = n>1 && Math.abs(ult-vp)>0.004 ? 'Última parcela: '+brl(ult) : '';
  }
  function dadosDoc(){
    if(!cli) throw new Error('Escolha o cliente.');
    if(precisaRep(cli) && !byId(S.clientes,cli.representante_id)) throw new Error((cli.tipo==='PJ'?'Informe o sócio/representante da empresa':'Informe o representante legal do cliente menor ou incapaz')+' no cadastro do cliente antes de gerar.');
    const p=byId(S.processos,$('#dProc').value), dt=$('#dData').value;
    const temProc=[...document.querySelectorAll('input[name=dDoc]:checked')].some(i=>/procura/i.test(byId(S.modelos,i.value)?.nome||''));
    const d={objeto_proc:window._objetoProc(temProc), nome:cli.nome,nacionalidade:cli.nacionalidade||'',naturalidade:[cli.naturalidade,cli.naturalidade_uf].filter(Boolean).join('/'),naturalidade_uf:cli.naturalidade_uf||'',nome_mae:cli.nome_mae||'',nome_pai:cli.nome_pai||'',...extrasCli(cli),estado_civil:cli.estado_civil||'',profissao:cli.profissao||'',rg:cli.rg||'',orgao_rg:cli.orgao_rg||'',cpf:cli.documento||'',endereco:cli.endereco||'', qualificacao:qualificacao(cli).split(MARCA).join(''), ...qualPartes(cli), assinatura:assinatura(cli),
      cidade:$('#dCid').value.trim(),data_extenso:dataExtenso(dt),numero_processo:p?.numero||'',vara:p?.vara||'',parte_contraria:p?.parte_contraria||''};
    ctrTags.forEach(t=>{ const el=$('#c_'+t); if(el && el.type!=='date' && el.type!=='number') d[t]=el.value.trim(); });
    d.inst_sufixo=instSufixo(d.instancias);
    if(ctrTags.has('itens')){
      const it=itensDigitados(); const sub=it.reduce((s,i)=>s+i.valor,0), desc=Number($('#c_desconto').value)||0, tot=Math.max(0,sub-desc);
      const ent=Number($('#c_entrada').value)||0, n=Number($('#c_n_parcelas').value)||0, vp=Number($('#c_valor_parcela').value)||0;
      if(ent>0 && !$('#c_venc_entrada').value) throw new Error('Informe o vencimento da entrada.');
      const vu = n>0 ? Math.round((tot-ent-vp*(n-1))*100)/100 : 0;
      Object.assign(d,{itens:it.map((x,i)=>({n:String(i+1),descricao:x.descricao,fundamentacao:x.fundamentacao,valor:brl(x.valor)})),subtotal:brl(sub),desconto:desc?brl(desc):'R$ 0,00',total:brl(tot),
        entrada:brl(ent),venc_entrada:ent?fdata($('#c_venc_entrada').value):'—',n_parcelas:n?String(n):'—',valor_parcela:n?(n>1&&Math.abs(vu-vp)>0.004?`${brl(vp)} (a última de ${brl(vu)})`:brl(vp)):'—',venc_parcela1:n?(/cart/i.test($('#c_forma_pagamento').value)?'conforme fatura do cartão de crédito':fdata($('#c_venc_parcela1').value)):'—',forma_pagamento:'', _fe:'', _ne:1, _fp:$('#c_forma_pagamento').value.trim(),
        _tot:tot,_ent:ent,_n:n,_vp:vp,_vu:vu,_ve:$('#c_venc_entrada').value,_v1:/cart/i.test($('#c_forma_pagamento').value)?(addMeses($('#dData').value||hoje(),1)):$('#c_venc_parcela1').value});
    }
    d._raw={campos:Object.fromEntries([...document.querySelectorAll('#dCtrBox [id^=c_]')].filter(e=>'value' in e).map(e=>[e.id,e.type==='checkbox'?e.checked:e.value])), itens:$('#cItens')?itensDigitados():[], cidade:$('#dCid').value, data:$('#dData').value, antec:$('#dAntec')?$('#dAntec').checked:null};
    if(d._tot!=null){ // entrada com forma própria e/ou parcelada
      const fe=($('#c_forma_entrada')?.value||'').trim(), fp=d._fp, ne=Math.max(1,Math.min(24,Math.round(Number($('#c_n_entrada')?.value)||1)));
      d._fe=fe||fp; d._ne=d._ent>0?ne:1;
      if(d._ent>0 && d._ne>1) d.entrada=`${brl(d._ent)} (em ${d._ne}x de ${brl(Math.round(d._ent/d._ne*100)/100)}${d._fe?' no '+d._fe.toLowerCase():''})`;
      const dif=d._ent>0 && fe && fe.toLowerCase()!==fp.toLowerCase();
      d.forma_pagamento = dif ? `entrada: ${fe}${d._ne>1?' em '+d._ne+'x':''}${d._n?'; parcelas: '+(fp||'—'):''}` : (fp || (d._ent>0&&fe?fe:''));
    }
    return d;
  }
  async function gerar(modoPdf){
    $('#dErr').textContent='';
    let d; try{ d=dadosDoc(); }catch(e){ $('#dErr').textContent=e.message; return; }
    const ids=[...document.querySelectorAll('input[name=dDoc]:checked')].map(i=>i.value); const ctr=document.querySelector('input[name=dCtr]:checked')?.value; if(ctr) ids.push(ctr);
    if(!ids.length){ $('#dErr').textContent='Escolha pelo menos um documento.'; return; }
    if(ctr && d.itens && !d.itens.length && ctrTags.has('itens')){ $('#dErr').textContent='Inclua pelo menos um item de honorários.'; return; }
    let token=null;
    if(modoPdf){ try{ token=await tokenMicrosoft(); }catch(e){ $('#dErr').textContent='Login da Microsoft não concluído: '+(e.message||e); return; } }
    const arquivos=[];
    for(const id of ids){
      const m=byId(S.modelos,id);
      const doc=new window.docxtemplater(new PizZip(await baixarModelo(m)),{paragraphLoop:true,linebreaks:true,nullGetter:()=>''});
      doc.render(d);
      const blob=doc.getZip().generate({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
      arquivos.push({nome:`${m.nome} - ${cli.nome}`.replace(/[\\/:*?"<>|]/g,'-'), blob});
    }
    if(modoPdf==='assinar'){
      const b=$('#dAss'); b.disabled=true; b.textContent='Preparando PDF...';
      try{ const pdfs=[]; for(const a of arquivos) pdfs.push(await converterPdf(token,a.blob)); const unico=await juntarPdfs(pdfs);
        if(ctr){ await registrarContrato(byId(S.modelos,ctr), d); }
        const nomes=ids.map(i=>byId(S.modelos,i)?.nome).filter(Boolean);
        novaAssinatura({blob:unico, cliente_id:cli.id, processo_id:$('#dProc').value||null, titulo:nomes.join(' + ')});
      }catch(e){ $('#dErr').textContent='Falha ao preparar o PDF: '+(e.message||e); }
      finally{ b.disabled=false; b.textContent='✍ Enviar para assinatura'; }
      return;
    }
    if(modoPdf){
      $('#dPdf').disabled=true; $('#dPdf').textContent='Convertendo...';
      try{ for(const a of arquivos){ const pdf=await converterPdf(token,a.blob); baixarBlob(pdf,a.nome+'.pdf'); } }
      catch(e){ $('#dErr').textContent='Falha ao converter no OneDrive: '+(e.message||e); }
      finally{ $('#dPdf').disabled=false; $('#dPdf').textContent='Baixar PDF'; }
    }
    else arquivos.forEach((a,i)=>setTimeout(()=>baixarBlob(a.blob,a.nome+'.docx'),i*400));
    if(ctr){ await registrarContrato(byId(S.modelos,ctr), d); }
    toast(arquivos.length+' documento(s) gerado(s).');
  }
  async function registrarContrato(m, d){
    const kEd = editId ? S.contratos.find(x=>x.id===editId) : null;
    // evita duplicar quando o mesmo contrato é gerado de novo (Word e depois PDF)
    if(!kEd && d.numero_contrato && S.contratos.some(k=>k.numero===d.numero_contrato && k.cliente_id===cli.id && k.modelo===m.nome)) return;
    const pid=$('#dProc').value||null;
    const {_tot,_ent,_n,_vp,_vu,_ve,_v1,_fe,_ne,_fp,itens,...resto}=d;
    const reg={cliente_id:cli.id,processo_id:pid,numero:d.numero_contrato||null,modelo:m.nome,dados:Object.assign(resto,{itens}),total:_tot||null};
    let ins, manter=[];
    if(kEd){
      await q(sb.from('contratos').update(reg).eq('id',kEd.id)); Object.assign(kEd,reg); ins=[kEd];
      if(ehDono() && $('#dLanc').checked){
        const L=lancsDoContrato(kEd); manter=L.filter(l=>l.pago || (l.efi_charge_id && !['canceled','expired'].includes(l.boleto_status)));
        const apagar=L.filter(l=>!manter.includes(l)).map(l=>l.id);
        if(apagar.length){ await q(sb.from('lancamentos').delete().in('id',apagar)); S.lanc=S.lanc.filter(l=>!apagar.includes(l.id)); }
        if(manter.length){ await q(sb.from('lancamentos').update({numero_contrato:reg.numero,cliente_id:cli.id,processo_id:pid}).in('id',manter.map(l=>l.id))); manter.forEach(l=>Object.assign(l,{numero_contrato:reg.numero,cliente_id:cli.id,processo_id:pid})); }
      } else { const ls=(S.lanc||[]).filter(l=>l.contrato_id===kEd.id); if(ls.length){ await q(sb.from('lancamentos').update({numero_contrato:reg.numero}).eq('contrato_id',kEd.id)); ls.forEach(l=>l.numero_contrato=reg.numero); } }
    } else { ins=await q(sb.from('contratos').insert(reg).select()); S.contratos.unshift(ins[0]); }
    if(ehDono() && $('#dLanc').checked && _tot>0){
      const cat=S.categorias.find(c=>c.escopo==='escritorio'&&c.tipo==='receita'&&/contratu/i.test(c.nome));
      const base={escopo:'escritorio',tipo:'receita',pago:false,categoria_id:cat?.id||null,cliente_id:cli.id,processo_id:pid,natureza_honorario:'contratual',contrato_id:ins[0].id,numero_contrato:d.numero_contrato||null,forma_pagamento:window.formaPg?window.formaPg(_fp):null,antecipacao:/cart/i.test(_fp||'')&&$('#dAntec')?.checked!==false,obs:'Contrato nº '+(d.numero_contrato||'')};
      const rows=[];
      if(_ent>0){ const cartE=/cart/i.test(_fe||''), ne=_ne||1, ge=ne>1?uuid():null, ve=Math.round(_ent/ne*100)/100;
        const extraE={forma_pagamento:window.formaPg?window.formaPg(_fe):null, antecipacao:cartE&&$('#dAntec')?.checked!==false};
        const antE=cartE&&$('#dAntec')?.checked!==false;
        for(let i=0;i<ne;i++){ const v=antE?proxUtilBanco(_ve):cartE?addMeses(_ve,i+1):addMeses(_ve,i); rows.push({...base,...extraE,descricao:`Honorários ${d.objeto||''} · entrada`.replace(/\s+/g,' '),valor:i===ne-1?Math.round((_ent-ve*(ne-1))*100)/100:ve,data:v,vencimento:v,grupo_id:ge,parcela:ne>1?i+1:null,total_parcelas:ne>1?ne:null}); } }
      const g=_n>1?uuid():null;
      const antP=/cart/i.test(_fp||'')&&$('#dAntec')?.checked!==false, dCtr=$('#dData').value||hoje();
      for(let i=0;i<_n;i++){ const v=antP?proxUtilBanco(dCtr):addMeses(_v1,i); rows.push({...base,descricao:`Honorários ${d.objeto||''}`.replace(/\s+/g,' ').trim(),valor:(i===_n-1&&_vu?_vu:_vp),data:v,vencimento:v,grupo_id:g,parcela:_n>1?i+1:null,total_parcelas:_n>1?_n:null}); }
      if(!rows.length){ const v=_v1||$('#dData').value||hoje(); rows.push({...base,descricao:`Honorários ${d.objeto||''}`.replace(/\s+/g,' ').trim(),valor:_tot,data:v,vencimento:v}); }
      // na edição, parcelas já pagas ou com boleto emitido ficam como estão e não são recriadas
      const mes=x=>(x.vencimento||x.data||'').slice(0,7), ehEnt=x=>/· entrada/.test(x.descricao||'');
      manter.forEach(l=>{ const i=rows.findIndex(r=>ehEnt(r)===ehEnt(l) && mes(r)===mes(l)); if(i>=0) rows.splice(i,1); });
      if(rows.length){ const r=await q(sb.from('lancamentos').insert(rows).select()); S.lanc=r.concat(S.lanc); toast(`${rows.length} lançamento(s) de honorários ${kEd?'refeitos':'criados'} no financeiro.`+(manter.length?` ${manter.length} pago(s)/com boleto mantido(s).`:'')); }
    }
  }
  const formaCartao=()=>{ const f=$('#c_forma_pagamento'); if(!f) return; const cart=/cart/i.test(f.value), cartE=/cart/i.test($('#c_forma_entrada')?.value||''); $('#dAntecW')?.classList.toggle('hidden',!(cart||cartE)); { const ne=Number($('#c_n_entrada')?.value)||1, ent=Number($('#c_entrada')?.value)||0, i=$('#cNEntInfo'); if(i) i.textContent = ne>1&&ent>0 ? `${ne}x de ${brl(Math.round(ent/ne*100)/100)}`+(cartE?($('#dAntec')?.checked!==false?' · com antecipação, todas caem 1 dia útil após a data da entrada':' · sem antecipação, mês a mês a partir de 30 dias'):'') : ''; } const v1=$('#c_venc_parcela1'); if(v1){ v1.disabled=cart; v1.style.background=cart?'#f4f5f7':''; v1.title=cart?'No cartão, as parcelas seguem a fatura do cliente':''; } };
  document.addEventListener('input',e=>{ if(['c_forma_pagamento','c_forma_entrada','c_n_entrada','c_entrada'].includes(e.target.id)) formaCartao(); });
  document.addEventListener('change',e=>{ if(['c_forma_pagamento','c_forma_entrada','c_n_entrada','dAntec'].includes(e.target.id)) formaCartao(); });
  $('#dSalvar').onclick=async()=>{ $('#dErr').textContent='';
    const ctr=document.querySelector('input[name=dCtr]:checked')?.value; if(!ctr){ $('#dErr').textContent='Escolha o modelo de contrato para salvar as informações.'; return; }
    let d; try{ d=dadosDoc(); }catch(e){ $('#dErr').textContent=e.message; return; }
    if(d.itens && !d.itens.length && ctrTags.has('itens')){ $('#dErr').textContent='Inclua pelo menos um item de honorários.'; return; }
    const m=byId(S.modelos,ctr);
    if(!editId && d.numero_contrato && S.contratos.some(k=>k.numero===d.numero_contrato && k.cliente_id===cli.id && k.modelo===m.nome)){ $('#dErr').textContent='Este contrato (nº '+d.numero_contrato+') já está salvo.'; return; }
    const b=$('#dSalvar'); b.disabled=true;
    try{ const era=editId; await registrarContrato(m, d); modalSujo=false; if(era){ editId=null; toast('Contrato atualizado.'); S.view='p_contratos'; render(); } else toast('Contrato salvo'+(ehDono()&&$('#dLanc')?.checked&&d._tot>0?' e lançamentos criados no financeiro.':'.')); }
    catch(e){ $('#dErr').textContent='Falha ao salvar: '+(e.message||e); }
    finally{ b.disabled=false; } };
  $('#dWord').onclick=()=>gerar(false);
  $('#dPdf').onclick=()=>gerar(true);
  $('#dAss').onclick=()=>gerar('assinar');
};
function baixarBlob(blob,nome){ const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},2000); }
async function abrirPdf(janela, arquivos){
  const w=janela; const d=w.document;
  d.open(); d.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(arquivos.map(a=>a.nome).join(' + '))}</title>
  <style>body{margin:0;background:#e9ebee}.barra{position:sticky;top:0;background:#14213d;color:#fff;padding:10px 16px;font:14px system-ui;display:flex;gap:12px;align-items:center;z-index:9}
  .barra button{background:#fff;border:0;border-radius:6px;padding:7px 14px;font-weight:600;cursor:pointer}
  .docx-wrapper{background:#e9ebee!important;padding:20px 0!important}.docx-wrapper>section.docx{box-shadow:0 2px 10px rgba(0,0,0,.15);margin-bottom:20px!important}
  @media print{.barra{display:none}body,.docx-wrapper{background:#fff!important;padding:0!important}.docx-wrapper>section.docx{box-shadow:none;margin:0!important;break-after:page}@page{margin:0}}</style></head>
  <body><div class="barra"><span style="flex:1">Na janela de impressão, escolha <b>Salvar como PDF</b> e deixe as margens em "Nenhuma".</span><button onclick="print()">Salvar PDF</button></div><div id="c"></div></body></html>`);
  d.close();
  const cont=d.getElementById('c');
  for(const a of arquivos){ const div=d.createElement('div'); cont.appendChild(div);
    await docx.renderAsync(a.blob, div, d.head, {inWrapper:true, ignoreWidth:false, ignoreHeight:false, breakPages:true, renderHeaders:true, renderFooters:true, renderFootnotes:true, useBase64URL:true}); }
  setTimeout(()=>{ try{ w.focus(); w.print(); }catch(e){} }, 700);
}

const SIT_CTR={ativo:['Ativo','ok'],suspenso:['Suspenso','wait'],encerrado:['Encerrado','neu']};
const pillCtr = k => { const [t,c]=SIT_CTR[k.situacao||'ativo']||SIT_CTR.ativo; return `<span class="pill ${c}">${t}</span>`; };
const lancsDoContrato = k => (S.lanc||[]).filter(l=>l.contrato_id===k.id || (!l.contrato_id && k.numero && l.obs==='Contrato nº '+k.numero && l.cliente_id===k.cliente_id));
let CTRF={sit:'',busca:''};
VIEWS.p_contratos = () => {
  const ed=pode('contratos','gerar'), fin=verFin();
  let K=S.contratos.slice();
  if(CTRF.sit) K=K.filter(k=>(k.situacao||'ativo')===CTRF.sit);
  if(CTRF.busca){ const b=CTRF.busca.toLowerCase(); K=K.filter(k=>((k.numero||'')+' '+nomeCli(k.cliente_id)+' '+(k.dados?.objeto||'')+' '+(k.modelo||'')).toLowerCase().includes(b)); }
  const cont=s=>S.contratos.filter(k=>(k.situacao||'ativo')===s).length;
  let abertoTot=0;
  const linhas=K.map(k=>{
    let finCols='';
    if(fin){ const L=lancsDoContrato(k), rec=L.filter(l=>l.pago).reduce((a,l)=>a+Number(l.valor),0), ab=L.filter(l=>!l.pago).reduce((a,l)=>a+Number(l.valor),0); abertoTot+=ab;
      finCols=`<td class="num">${k.total?brl(k.total):''}</td><td class="num">${rec?brl(rec):'<span class="muted">—</span>'}</td><td class="num ${ab&&L.some(l=>!l.pago&&(l.vencimento||l.data)<hoje())?'neg':''}">${ab?brl(ab):'<span class="muted">—</span>'}</td>`; }
    return `<tr><td>${fdata(k.created_at.slice(0,10))}</td><td>${esc(k.numero||'')}</td><td>${pillCtr(k)}</td><td>${k.cliente_id?`<a href="#" onclick="event.preventDefault();abrirCliente('${k.cliente_id}')">${esc(nomeCli(k.cliente_id))}</a>`:''}<br><span class="muted" style="font-size:12px">${esc(k.modelo||'')}</span></td><td>${esc(k.dados?.objeto||'')}</td>${finCols}
    <td class="num" style="white-space:nowrap"><button class="btn sm" onclick="ctrArquivo('${k.id}',false)">Word</button> <button class="btn sm" onclick="ctrArquivo('${k.id}',true)">PDF</button> ${ed?`<button class="btn sm" onclick="ctrEditar('${k.id}')">Editar</button> <button class="btn sm" onclick="ctrReabrir('${k.id}')" title="Alterar cliente, processo, itens, valores, entrada, parcelas e forma de pagamento">Valores</button>`:''} ${ehDono()?`<button class="btn sm danger" onclick="ctrExcluir('${k.id}')">Excluir</button>`:''}</td></tr>`; }).join('');
  $('#view').innerHTML = `<div class="row" style="margin-bottom:12px;gap:8px;flex-wrap:wrap">
    <input id="ctrB" placeholder="Buscar nº, cliente, objeto..." value="${esc(CTRF.busca)}" style="min-width:260px">
    ${[['','Todos',S.contratos.length],['ativo','Ativos',cont('ativo')],['suspenso','Suspensos',cont('suspenso')],['encerrado','Encerrados',cont('encerrado')]].map(([v,t,n])=>`<button class="btn sm ${CTRF.sit===v?'pri':''}" onclick="CTRF.sit='${v}';render()">${t} (${n})</button>`).join('')}
    ${fin?`<span class="grow"></span><span class="muted">Em aberto nos contratos listados: <b>${brl(abertoTot)}</b></span>`:''}</div>
  <div class="card" style="padding:0"><div class="tbl-wrap" style="max-height:72vh"><table><thead><tr><th>Data</th><th>Nº</th><th>Situação</th><th>Cliente</th><th>Objeto</th>${fin?'<th class="num">Total</th><th class="num">Recebido</th><th class="num">Em aberto</th>':''}<th></th></tr></thead><tbody>
  ${linhas||`<tr><td colspan="9" class="empty">Nenhum contrato.</td></tr>`}
  </tbody></table></div></div>
  <p class="muted" style="font-size:12.5px">Word abre o contrato para editar livremente ou imprimir. PDF sai pronto para imprimir. A qualificação do cliente é sempre puxada do cadastro atual.</p>`;
  const b=$('#ctrB'); b.oninput=()=>{ CTRF.busca=b.value; clearTimeout(b._t); b._t=setTimeout(()=>{ render(); const n=$('#ctrB'); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },300); };
};
window.ctrExcluir = id => {
  const k=S.contratos.find(x=>x.id===id); const L=lancsDoContrato(k);
  const pagos=L.filter(l=>l.pago), abertos=L.filter(l=>!l.pago), soma=a=>brl(a.reduce((s,l)=>s+Number(l.valor),0));
  abrirModal(`<h3>Excluir contrato ${esc(k.numero||'')}</h3>
  <p><b>${esc(nomeCli(k.cliente_id))}</b> · ${esc(k.modelo||'')}${k.dados?.objeto?' · '+esc(k.dados.objeto):''}</p>
  ${pagos.length?`<div class="card" style="background:#fff4e5;border:1px solid #f0c36d;margin:10px 0;padding:12px 14px"><b>⚠ Este contrato tem ${pagos.length} parcela(s) já paga(s), somando ${soma(pagos)}.</b><br>Essas parcelas serão mantidas no financeiro, porque o valor já foi recebido. Só as parcelas em aberto serão excluídas.</div>`:''}
  <p>${abertos.length?`Serão excluídas <b>${abertos.length} parcela(s) em aberto</b> no financeiro, somando <b>${soma(abertos)}</b>.`:'Não há parcelas em aberto no financeiro.'}</p>
  <p class="muted" style="font-size:12.5px">O contrato sai da lista de contratos gerados. Esta ação não pode ser desfeita. Se o contrato só deixou de valer, prefira mudar a situação para "Encerrado" ou "Suspenso" em Editar.</p>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn danger" id="ceDel">Excluir contrato${abertos.length?' e parcelas em aberto':''}</button></div>`);
  $('#ceDel').onclick=async()=>{
    $('#ceDel').disabled=true;
    if(abertos.length){ const ids=abertos.map(l=>l.id); await q(sb.from('lancamentos').delete().in('id',ids)); S.lanc=S.lanc.filter(l=>!ids.includes(l.id)); }
    if(pagos.length){ const ids=pagos.map(l=>l.id); const upd={obs:'Contrato nº '+(k.numero||'')+' (contrato excluído)'}; await q(sb.from('lancamentos').update(upd).in('id',ids)); pagos.forEach(l=>Object.assign(l,upd,{contrato_id:null})); }
    await q(sb.from('contratos').delete().eq('id',k.id)); S.contratos=S.contratos.filter(x=>x.id!==k.id);
    fecharModal(); toast('Contrato excluído.'+(abertos.length?` ${abertos.length} parcela(s) em aberto removida(s).`:'')+(pagos.length?` ${pagos.length} paga(s) mantida(s).`:'')); render();
  };
};
/* refaz o contrato a partir dos dados salvos, com a qualificação atual do cliente */
function dadosContrato(k){
  const d=JSON.parse(JSON.stringify(k.dados||{})); const c=byId(S.clientes,k.cliente_id);
  if(c) Object.assign(d,{nome:c.nome,nacionalidade:c.nacionalidade||'',naturalidade:[c.naturalidade,c.naturalidade_uf].filter(Boolean).join('/'),naturalidade_uf:c.naturalidade_uf||'',nome_mae:c.nome_mae||'',nome_pai:c.nome_pai||'',...extrasCli(c),estado_civil:c.estado_civil||'',profissao:c.profissao||'',rg:c.rg||'',orgao_rg:c.orgao_rg||'',cpf:c.documento||'',endereco:c.endereco||'',qualificacao:qualificacao(c).split(MARCA).join(''),...qualPartes(c),assinatura:assinatura(c)});
  if(!d.numero_contrato) d.numero_contrato=k.numero||'';
  d.inst_sufixo=instSufixo(d.instancias);
  return d;
}
window.ctrArquivo = async (id, pdf) => {
  const k=S.contratos.find(x=>x.id===id); const m=S.modelos.find(x=>x.nome===k.modelo);
  if(!m){ toast('O modelo "'+k.modelo+'" não existe mais em Modelos.'); return; }
  try{
    const doc=new window.docxtemplater(new PizZip(await baixarModelo(m)),{paragraphLoop:true,linebreaks:true,nullGetter:()=>''});
    doc.render(dadosContrato(k));
    const blob=doc.getZip().generate({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
    const nome=`${k.modelo} ${k.numero||''} - ${nomeCliPuro(k.cliente_id)}`.replace(/[\\/:*?"<>|]/g,'-');
    if(!pdf){ baixarBlob(blob,nome+'.docx'); return; }
    toast('Convertendo para PDF...');
    const token=await tokenMicrosoft(); baixarBlob(await converterPdf(token,blob), nome+'.pdf');
  }catch(e){ toast('Erro ao gerar: '+(e.message||e)); }
};
window.ctrEditar = id => {
  const k=S.contratos.find(x=>x.id===id); const d=k.dados||{};
  const fixos=[['numero_contrato','Nº do contrato'],['cidade','Cidade'],['data_extenso','Data (por extenso)']];
  const outros=Object.keys(TAG_ROTULO).filter(t=>t in d && !['numero_contrato','cidade','numero_processo','vara','parte_contraria'].includes(t)).map(t=>[t,TAG_ROTULO[t]]);
  const inp=([t,r])=>`<label class="f${/objeto|forma_pagamento/.test(t)?' s2':''}"><span>${esc(r)}</span>${t==='objeto'?`<textarea data-t="${t}" rows="2">${esc(t==='numero_contrato'?(d[t]||k.numero||''):(d[t]||''))}</textarea>`:`<input data-t="${t}" value="${esc(t==='numero_contrato'?(d[t]||k.numero||''):(d[t]||''))}">`}</label>`;
  const itens=Array.isArray(d.itens)?d.itens:[];
  abrirModal(`<h3>Editar contrato ${esc(k.numero||'')}</h3>
  <p class="muted" style="font-size:12.5px;margin-top:0">${esc(k.modelo)} · ${esc(nomeCli(k.cliente_id))}. A qualificação vem do cadastro do cliente: para corrigi-la, edite o cliente.</p>
  <div class="fgrid"><label class="f"><span>Situação</span><select id="ceSit">${Object.entries(SIT_CTR).map(([v,[t]])=>`<option value="${v}" ${(k.situacao||'ativo')===v?'selected':''}>${t}</option>`).join('')}</select></label>${fixos.concat(outros).map(inp).join('')}</div>
  ${itens.length?`<h4 style="margin:12px 0 6px">Itens de honorários</h4>${itens.map((it,i)=>`<div class="fgrid"><label class="f"><span>Item ${i+1}</span><input data-i="${i}" data-c="descricao" value="${esc(it.descricao||'')}"></label><label class="f"><span>Fundamentação · ${esc(it.valor||'')}</span><input data-i="${i}" data-c="fundamentacao" value="${esc(it.fundamentacao||'')}"></label></div>`).join('')}<p class="muted" style="font-size:12px">Valores e parcelas não mudam aqui, porque já geraram lançamentos no financeiro. Para outros ajustes, baixe em Word e edite.</p>`:''}
  <div class="err" id="ceErr"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn" onclick="ctrReabrir('${k.id}')" title="Alterar itens, valores, entrada, parcelas e forma de pagamento">Alterar valores e parcelas</button><button class="btn" id="ceWord">Salvar e baixar Word</button><button class="btn pri" id="ceOk">Salvar</button></div>`,{largo:true});
  const salvar=async()=>{
    const nd=JSON.parse(JSON.stringify(d));
    document.querySelectorAll('#modalBox [data-t]').forEach(el=>nd[el.dataset.t]=el.value.trim());
    document.querySelectorAll('#modalBox [data-i]').forEach(el=>{ nd.itens[+el.dataset.i][el.dataset.c]=el.value.trim(); });
    const upd={dados:nd,numero:nd.numero_contrato||null,situacao:$('#ceSit').value};
    await q(sb.from('contratos').update(upd).eq('id',k.id)); Object.assign(k,upd); if(upd.numero!==undefined){ const ls=(S.lanc||[]).filter(l=>l.contrato_id===k.id); if(ls.length){ await q(sb.from('lancamentos').update({numero_contrato:upd.numero}).eq('contrato_id',k.id)); ls.forEach(l=>l.numero_contrato=upd.numero); } }
    modalSujo=false; fecharModal(); toast('Contrato atualizado.'); render();
  };
  $('#ceOk').onclick=salvar;
  $('#ceWord').onclick=async()=>{ await salvar(); ctrArquivo(k.id,false); };
};

/* ---------- MODELOS ---------- */
VIEWS.p_modelos = () => {
  const gere=pode('modelos','gerenciar');
  $('#view').innerHTML = `<div class="card ${gere?'':'hidden'}" style="margin-bottom:14px"><h3>Enviar modelos (.docx)</h3>
    <p class="muted" style="margin-top:0">Marque no Word os campos variáveis com chaves, por exemplo <code>{nome}</code>, <code>{cpf}</code>, <code>{endereco}</code>, <code>{data_extenso}</code>. Arquivos cujo nome começa com "Contrato" entram como contrato.</p>
    <input type="file" id="mFile" accept=".docx" multiple> <button class="btn pri" id="mEnviar">Enviar</button> <span id="mSt" class="muted"></span></div>
  <div class="card" style="padding:0"><table><thead><tr><th>Modelo</th><th>Tipo</th><th>Campos</th><th></th></tr></thead><tbody>
  ${S.modelos.map(m=>`<tr><td><b>${esc(m.nome)}</b></td><td>${m.categoria==='contrato'?'Contrato':'Procuração / declaração'}</td><td class="muted" id="mt_${m.id}" style="font-size:12px">…</td>
    <td class="num"><button class="btn sm" onclick="baixarModeloOriginal('${m.id}')">Baixar</button> ${gere?`<button class="btn sm" onclick="renomearModelo('${m.id}')">Editar</button> <button class="btn sm danger" onclick="excluirModelo('${m.id}')">Excluir</button>`:''}</td></tr>`).join('')||'<tr><td colspan="4" class="empty">Nenhum modelo.</td></tr>'}
  </tbody></table></div>`;
  S.modelos.forEach(async m=>{ try{ const t=[...tagsDoModelo(await baixarModelo(m))]; const el=$('#mt_'+m.id); if(el) el.textContent=t.join(', '); }catch(e){} });
  $('#mEnviar').onclick = async () => {
    const files=[...$('#mFile').files]; if(!files.length){ toast('Escolha os arquivos.'); return; }
    let n=0;
    for(const f of files){
      $('#mSt').textContent=`Enviando ${f.name}...`;
      const path=`${S.donoId}/${uuid()}.docx`;
      const {error}=await sb.storage.from('modelos').upload(path,f,{contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
      if(error){ toast('Erro: '+error.message); continue; }
      const nome=f.name.replace(/\.docx$/i,'');
      const d=await q(sb.from('modelos').insert({nome,categoria:/^contrato/i.test(nome)?'contrato':'cliente',arquivo:path,ordem:/^contrato/i.test(nome)?50:10}).select()); S.modelos.push(d[0]); n++;
    }
    $('#mSt').textContent=''; toast(n+' modelo(s) enviado(s).'); VIEWS.p_modelos();
  };
};
window.baixarModeloOriginal = async id => { const m=byId(S.modelos,id); baixarBlob(new Blob([await baixarModelo(m)]), m.nome+'.docx'); };
window.renomearModelo = id => {
  const m=byId(S.modelos,id);
  abrirModal(`<h3>Editar modelo</h3><label class="f"><span>Nome</span><input id="rmN" value="${esc(m.nome)}"></label>
  <label class="f"><span>Tipo</span><select id="rmC"><option value="cliente">Procuração / declaração</option><option value="contrato">Contrato</option></select></label>
  <label class="f"><span>Substituir arquivo (opcional)</span><input type="file" id="rmF" accept=".docx"></label>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="rmOk">Salvar</button></div>`);
  $('#rmC').value=m.categoria;
  $('#rmOk').onclick=async()=>{
    const f=$('#rmF').files[0];
    if(f){ const {error}=await sb.storage.from('modelos').update(m.arquivo,f,{contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',upsert:true}); if(error){ toast('Erro: '+error.message); return; } delete modeloCache[m.id]; }
    const row={nome:$('#rmN').value.trim()||m.nome,categoria:$('#rmC').value}; await q(sb.from('modelos').update(row).eq('id',id)); Object.assign(m,row); fecharModal(); render(); };
};
window.excluirModelo = id => confirmar('Excluir este modelo? Os documentos já gerados não são afetados.', async()=>{
  const m=byId(S.modelos,id); await sb.storage.from('modelos').remove([m.arquivo]); await q(sb.from('modelos').delete().eq('id',id)); S.modelos=S.modelos.filter(x=>x.id!==id); render(); });

/* ao trocar de área pelo menu, render() já cuida; se o app já iniciou antes deste arquivo carregar, recarrega */
if(S.user){ carregarProc().then(()=>{ if(S.area==='proc') render(); }); }

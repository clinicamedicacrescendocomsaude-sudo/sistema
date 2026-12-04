/* =====================================================================
   ASSINATURA ELETRÔNICA PRÓPRIA
   O consultório envia um PDF; o cliente recebe um link exclusivo, confere,
   confirma CPF (e nascimento), desenha a assinatura e o sistema gera o PDF
   assinado com carimbo em todas as páginas e página de registro (trilha).
   ===================================================================== */
const ASS_FN = SUPABASE_URL + '/functions/v1/assinatura';
const ASS_ST = {pendente:['Aguardando','wait'], assinado:['Assinado','ok'], cancelado:['Cancelado','neu'], expirado:['Expirado','late']};
const assStatus = a => a.status==='pendente' && new Date(a.expira_em) < new Date() ? 'expirado' : a.status;
const assLink = a => location.origin + location.pathname.replace(/[^/]*$/, '') + 'assinar.html?t=' + a.token;
const ASSF = {status:'', busca:''};
let PDFLIB = null;
async function pdfLib(){ if(PDFLIB) return PDFLIB; await new Promise((ok,err)=>{ const s=document.createElement('script'); s.src='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'; s.onload=ok; s.onerror=()=>err(new Error('Não foi possível carregar o pdf-lib.')); document.head.appendChild(s); }); PDFLIB=window.PDFLib; return PDFLIB; }
async function juntarPdfs(blobs){
  if(blobs.length===1) return blobs[0];
  const {PDFDocument}=await pdfLib(); const out=await PDFDocument.create();
  for(const b of blobs){ const d=await PDFDocument.load(await b.arrayBuffer()); (await out.copyPages(d,d.getPageIndices())).forEach(p=>out.addPage(p)); }
  return new Blob([await out.save()],{type:'application/pdf'});
}
async function sha256Hex(buf){ const h=await crypto.subtle.digest('SHA-256',buf); return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join(''); }
function tokenAleatorio(n=32){ const a=new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b=>b.toString(16).padStart(2,'0')).join(''); }
function codigoCurto(){ const al='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const a=new Uint8Array(10); crypto.getRandomValues(a); const s=[...a].map(b=>al[b%al.length]).join(''); return s.slice(0,5)+s.slice(5); }
const soDig = s => String(s||'').replace(/\D/g,'');

window.carregarAssinaturas = async () => {
  if(!pode('documentos','gerar')) { S.assinaturas=[]; return; }
  const r=await sb.from('assinaturas').select('id,created_at,cliente_id,processo_id,titulo,token,codigo,status,expira_em,signatario_nome,signatario_contato,assinado_em,arquivo_original,arquivo_assinado,hash_assinado,eventos,evidencias,exige_selfie,exige_doc,exige_codigo,signatario_email').order('created_at',{ascending:false});
  S.assinaturas = r.error ? [] : r.data;
};

VIEWS.p_assinaturas = () => {
  const L0=(S.assinaturas||[]);
  const cont={}; L0.forEach(a=>{ const k=assStatus(a); cont[k]=(cont[k]||0)+1; });
  let L=L0.filter(a=>!ASSF.status||assStatus(a)===ASSF.status);
  if(ASSF.busca){ const b=ASSF.busca.toLowerCase(); L=L.filter(a=>(a.titulo+' '+a.signatario_nome+' '+nomeCliExib(byId(S.clientes,a.cliente_id))+' '+a.codigo).toLowerCase().includes(b)); }
  $('#view').innerHTML=`<div class="filters no-print"><input id="asB" placeholder="Buscar documento, cliente, signatário ou código..." value="${esc(ASSF.busca)}" style="min-width:280px">
    <div class="seg">${[['','Todas'],['pendente','Aguardando'],['assinado','Assinadas'],['expirado','Expiradas'],['cancelado','Canceladas']].map(([k,t])=>`<button class="${ASSF.status===k?'on':''}" onclick="ASSF.status='${k}';VIEWS.p_assinaturas()">${t}${k&&cont[k]?` (${cont[k]})`:''}</button>`).join('')}</div>
    <span class="grow"></span><button class="btn pri" onclick="novaAssinatura()">+ Enviar documento para assinatura</button></div>
  <div class="card" style="padding:0"><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Enviado em</th><th>Documento</th><th>Signatário</th><th>Situação</th><th>Código</th><th></th></tr></thead><tbody>
  ${L.map(a=>{ const st=assStatus(a), [t,c]=ASS_ST[st]; const cli=byId(S.clientes,a.cliente_id);
    return `<tr><td>${fdata(a.created_at.slice(0,10))}</td><td><b>${esc(a.titulo)}</b>${a.exige_selfie?' <span title="Exige selfie">🤳</span>':''}${a.exige_doc?' <span title="Exige foto do documento">🪪</span>':''}${a.exige_codigo?' <span title="Código por e-mail">✉️</span>':''}${cli?`<br><span class="muted" style="font-size:12.5px">${esc(nomeCliExib(cli))}</span>`:''}</td>
    <td>${esc(a.signatario_nome)}${a.signatario_contato?`<br><span class="muted" style="font-size:12.5px">${esc(a.signatario_contato)}</span>`:''}</td>
    <td><span class="pill ${c}">${t}</span>${a.assinado_em?`<br><span class="muted" style="font-size:12px">${new Date(a.assinado_em).toLocaleString('pt-BR')} · aberto ${(a.eventos||[]).filter(e=>e.e==='visualizou').length}x</span>`:st==='pendente'?`<br><span class="muted" style="font-size:12px">${(n=>n?`abriu ${n} ${n>1?'vezes':'vez'}`:'ainda não abriu')((a.eventos||[]).filter(e=>e.e==='visualizou').length)}</span>`:''}</td>
    <td style="font-family:monospace">${a.codigo}</td>
    <td class="num" style="white-space:nowrap">${st==='assinado'?`<button class="btn sm pri" onclick="assBaixar('${a.id}',true)">PDF assinado</button>`:''}
      ${st==='pendente'?`<button class="btn sm" onclick="assEnviar('${a.id}')">Enviar link</button>`:''}
      <button class="btn sm" onclick="assDetalhes('${a.id}')">Detalhes</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="empty">Nenhuma solicitação de assinatura.</td></tr>'}
  </tbody></table></div></div>`;
  let t; $('#asB').oninput=()=>{ clearTimeout(t); t=setTimeout(()=>{ ASSF.busca=$('#asB').value; VIEWS.p_assinaturas(); const n=$('#asB'); n.focus(); n.setSelectionRange(n.value.length,n.value.length); },300); };
};

window.assBaixar = async (id, assinado) => {
  const a=byId(S.assinaturas,id); const path=assinado?a.arquivo_assinado:a.arquivo_original;
  const {data,error}=await sb.storage.from('assinaturas').createSignedUrl(path,120,{download:`${a.titulo}${assinado?' - assinado':''}.pdf`.replace(/[\\/:*?"<>|]/g,'-')});
  if(error){ toast('Não foi possível baixar: '+error.message); return; }
  location.href=data.signedUrl;
};

window.assEnviar = id => {
  const a=byId(S.assinaturas,id), link=assLink(a), cli=byId(S.clientes,a.cliente_id);
  const tel=soDig(a.signatario_contato||cli?.telefone||''); const fone=tel? (tel.length<=11?'55'+tel:tel) : '';
  const primeiro=(a.signatario_nome||'').split(' ')[0];
  const msg=`Olá, ${primeiro}! Aqui é do consultório Barbosa e Biondi Advogados. Segue o link para você conferir e assinar eletronicamente o documento "${a.titulo}":\n\n${link}\n\nO link é pessoal e vale até ${new Date(a.expira_em).toLocaleDateString('pt-BR')}. Qualquer dúvida, estamos à disposição.`;
  abrirModal(`<h3>Enviar link de assinatura</h3><p><b>${esc(a.titulo)}</b> · ${esc(a.signatario_nome)}</p>
    <label class="f"><span>Link exclusivo do signatário</span><input id="asLink" value="${esc(link)}" readonly onclick="this.select()"></label>
    <label class="f"><span>Mensagem</span><textarea id="asMsg" rows="6">${esc(msg)}</textarea></label>
    <div class="muted" style="font-size:12.5px;margin-bottom:8px">O link é pessoal: envie só para o próprio signatário (WhatsApp ou e-mail cadastrados).</div>
    <div class="modal-actions"><button class="btn" onclick="fecharModal()">Fechar</button><button class="btn" id="asCop">Copiar mensagem</button>${fone?`<button class="btn pri" id="asWa">Abrir no WhatsApp</button>`:''}</div>`, {medio:true});
  $('#asCop').onclick=async()=>{ try{ await navigator.clipboard.writeText($('#asMsg').value); toast('Mensagem copiada.'); }catch(e){ $('#asMsg').select(); document.execCommand('copy'); toast('Mensagem copiada.'); } };
  if(fone) $('#asWa').onclick=()=>window.open('https://wa.me/'+fone+'?text='+encodeURIComponent($('#asMsg').value),'_blank');
};

window.assDetalhes = id => {
  const a=byId(S.assinaturas,id), st=assStatus(a), cli=byId(S.clientes,a.cliente_id);
  const nomeEv={criado:'Enviado para assinatura',visualizou:'Signatário abriu o documento',tentativa_recusada:'Tentativa recusada',assinou:'Assinado',cancelado:'Cancelado'};
  abrirModal(`<h3>${esc(a.titulo)}</h3>
    <p><span class="pill ${ASS_ST[st][1]}">${ASS_ST[st][0]}</span> · código <b style="font-family:monospace">${a.codigo}</b>${cli?` · ${esc(nomeCliExib(cli))}`:''}</p>
    <p class="muted" style="font-size:13px">Signatário: ${esc(a.signatario_nome)}${a.signatario_contato?' · '+esc(a.signatario_contato):''} · válido até ${new Date(a.expira_em).toLocaleDateString('pt-BR')}</p>
    ${a.exige_selfie||a.exige_doc||a.exige_codigo?`<p class="muted" style="font-size:12.5px">Exigido: ${[a.exige_selfie?'selfie':'',a.exige_doc?'foto do documento':'',a.exige_codigo?'código enviado a '+esc(a.signatario_email||''):''].filter(Boolean).join(' e ')}</p>`:''}
    ${a.hash_assinado?`<p class="muted" style="font-size:12px;word-break:break-all">SHA-256 do assinado: ${a.hash_assinado}</p>`:''}
    ${Object.keys(a.evidencias?.fotos||{}).length?`<div id="asFotos" style="display:flex;gap:10px;flex-wrap:wrap;margin:8px 0">Carregando fotos...</div>`:''}
    <h4 style="margin:12px 0 6px">Histórico · link aberto ${(a.eventos||[]).filter(e=>e.e==='visualizou').length} vez(es)</h4>
    <div style="max-height:40vh;overflow:auto;border:1px solid var(--line);border-radius:8px">${(a.eventos||[]).map(e=>`<div class="list-item"><span class="grow">${nomeEv[e.e]||e.e}${e.motivo?' · '+esc(e.motivo):''}<br><span class="muted" style="font-size:12px">${new Date(e.t).toLocaleString('pt-BR')}${e.ip?' · IP '+esc(e.ip):''}</span></span></div>`).join('')||'<div class="empty">Sem eventos.</div>'}</div>
    <div class="modal-actions">${ehDono()?`<button class="btn danger" id="asDel" style="margin-right:auto">Excluir</button>`:''}${st==='pendente'?`<button class="btn danger" id="asCan">Cancelar solicitação</button>`:''}
      <button class="btn" onclick="assBaixar('${a.id}',false)">Original</button>${st==='assinado'?`<button class="btn pri" onclick="assBaixar('${a.id}',true)">PDF assinado</button>`:''}
      <button class="btn" onclick="fecharModal()">Fechar</button></div>`, {medio:true});
  if($('#asFotos')){ (async()=>{ const nomes={selfie:'Selfie',documento_frente:'Documento (frente)',documento_verso:'Documento (verso)'}; let h='';
    for(const [k,path] of Object.entries(a.evidencias.fotos)){ const {data}=await sb.storage.from('assinaturas').createSignedUrl(path,600); if(data) h+=`<a href="${data.signedUrl}" target="_blank" rel="noopener" style="text-align:center;font-size:12px;color:inherit;text-decoration:none"><img src="${data.signedUrl}" style="width:120px;height:120px;object-fit:cover;border-radius:8px;border:1px solid var(--line);display:block;margin-bottom:3px">${nomes[k]||k}</a>`; }
    const el=$('#asFotos'); if(el) el.innerHTML=h||'<span class="muted">Fotos indisponíveis.</span>'; })(); }
  if($('#asCan')) $('#asCan').onclick=()=>confirmar('Cancelar esta solicitação? O link deixa de funcionar.', async()=>{
    const ev=(a.eventos||[]).concat([{t:new Date().toISOString(),e:'cancelado'}]);
    await q(sb.from('assinaturas').update({status:'cancelado',eventos:ev}).eq('id',a.id)); Object.assign(a,{status:'cancelado',eventos:ev}); fecharModal(); toast('Solicitação cancelada.'); render(); }, 'Cancelar solicitação');
  if($('#asDel')) $('#asDel').onclick=()=>confirmar('Excluir a solicitação e os arquivos (original e assinado)? Isso não pode ser desfeito.', async()=>{
    const arqs=[a.arquivo_original,a.arquivo_assinado,...Object.values(a.evidencias?.fotos||{})].filter(Boolean); if(arqs.length) await sb.storage.from('assinaturas').remove(arqs);
    await q(sb.from('assinaturas').delete().eq('id',a.id)); S.assinaturas=S.assinaturas.filter(x=>x.id!==a.id); fecharModal(); toast('Excluída.'); render(); });
};

/* nova solicitação: PDF enviado do computador ou vindo de "Gerar documentos" */
window.novaAssinatura = (pre={}) => {
  const cliOpts=S.clientes.filter(c=>c.ativo!==false).slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>`<option value="${c.id}" ${c.id===pre.cliente_id?'selected':''}>${esc(nomeCliExib(c))}</option>`).join('');
  abrirModal(`<h3>Enviar documento para assinatura</h3>
  <div class="fgrid">
    <label class="f s2"><span>Cliente</span><select id="naCli"><option value="">Escolha...</option>${cliOpts}</select></label>
    <label class="f s2"><span>Processo (opcional)</span><select id="naProc"></select></label>
    <label class="f s2"><span>Título do documento</span><input id="naTit" value="${esc(pre.titulo||'')}" placeholder="Ex.: Procuração e contrato de honorários"></label>
    ${pre.blob?`<div class="s2 muted" style="margin-bottom:10px">📄 PDF gerado pelo sistema (${Math.round(pre.blob.size/1024)} KB)</div>`:`<label class="f s2"><span>PDF(s) a assinar (se forem vários, viram um só documento)</span><input id="naArq" type="file" accept="application/pdf" multiple></label>`}
    <label class="f"><span>Quem assina</span><input id="naNome"></label>
    <label class="f"><span>CPF de quem assina</span><input id="naCpf" placeholder="confere na hora de assinar"></label>
    <label class="f"><span>WhatsApp / e-mail</span><input id="naCont"></label>
    <label class="f"><span>Data de nascimento (2º fator, opcional)</span><input id="naNasc" type="date"></label>
    <label class="f"><span>Validade do link (dias)</span><input id="naDias" type="number" min="1" max="90" value="15"></label>
    <div class="s2" style="margin:2px 0 8px"><div class="muted" style="font-size:12.5px;margin-bottom:6px">Exigir do signatário, além da assinatura:</div>
      <label class="chk" style="margin-bottom:6px"><input type="checkbox" id="naSelfie" ${lsGet('fbb_ass_selfie')==='1'?'checked':''}> Selfie (foto do rosto no momento da assinatura)</label>
      <label class="chk" style="margin-bottom:6px"><input type="checkbox" id="naDoc" ${lsGet('fbb_ass_doc')==='1'?'checked':''}> Foto do documento de identidade (RG ou CNH)</label>
      <label class="chk" style="margin-bottom:0"><input type="checkbox" id="naCod" ${lsGet('fbb_ass_cod')!=='0'?'checked':''}> Código de confirmação enviado ao e-mail do signatário</label>
      <label class="f" id="wNaEmail" style="margin:8px 0 0;max-width:420px"><span>E-mail que recebe o código</span><input id="naEmail" type="email" placeholder="email@exemplo.com"></label></div>
  </div>
  <div class="muted" style="font-size:12.5px">A assinatura entra acima do nome do cliente nos blocos de assinatura e o PDF final ganha carimbo em todas as páginas e uma página de registro com IP, data e hora, dispositivo e código de verificação.</div>
  <div class="err" id="naErr"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="naOk">Criar link de assinatura</button></div>`, {medio:true});
  const preencher=()=>{ const c=byId(S.clientes,$('#naCli').value); const rep=c&&typeof precisaRep==='function'&&precisaRep(c)?byId(S.clientes,c.representante_id):null; const s=rep||c;
    $('#naNome').value=s?.nome||''; $('#naCpf').value=s?.documento||''; $('#naCont').value=s?.telefone||s?.email||''; $('#naNasc').value=''; $('#naEmail').value=s?.email||c?.email||'';
    $('#naProc').innerHTML='<option value="">—</option>'+S.processos.filter(p=>c&&p.cliente_id===c.id).map(p=>`<option value="${p.id}" ${p.id===pre.processo_id?'selected':''}>${esc(p.numero||p.acao||'')}</option>`).join(''); };
  $('#naCli').onchange=preencher; preencher();
  const visEmail=()=>$('#wNaEmail').style.display=$('#naCod').checked?'':'none'; $('#naCod').onchange=visEmail; visEmail();
  $('#naOk').onclick=async()=>{
    const err=m=>{ $('#naErr').textContent=m; };
    const cli=byId(S.clientes,$('#naCli').value), tit=$('#naTit').value.trim(), nome=$('#naNome').value.trim();
    if(!cli) return err('Escolha o cliente.'); if(!tit) return err('Dê um título ao documento.'); if(nome.split(/\s+/).length<2) return err('Informe o nome completo de quem assina.');
    const cpf=soDig($('#naCpf').value); if(cpf && cpf.length!==11 && cpf.length!==14) return err('CPF inválido.');
    const exCod=$('#naCod').checked, email=$('#naEmail').value.trim().toLowerCase();
    if(exCod && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Informe o e-mail que vai receber o código (ou desmarque a opção do código).');
    let blob=pre.blob; if(!blob){ const fs=[...($('#naArq').files||[])]; if(!fs.length) return err('Escolha o PDF.'); try{ blob=await juntarPdfs(fs); }catch(e){ return err('Não consegui ler o PDF: '+(e.message||e)); } }
    const buf=await blob.arrayBuffer(); if(!/^%PDF/.test(new TextDecoder().decode(buf.slice(0,5)))) return err('O arquivo não é um PDF.');
    const id=uuid(), path=`${S.donoId}/${id}/original.pdf`, hash=await sha256Hex(buf);
    const up=await sb.storage.from('assinaturas').upload(path,blob,{contentType:'application/pdf'}); if(up.error) return err('Falha ao enviar o PDF: '+up.error.message);
    const dias=Math.min(90,Math.max(1,Number($('#naDias').value)||15));
    const row={id,cliente_id:cli.id,processo_id:$('#naProc').value||null,titulo:tit,token:tokenAleatorio(),codigo:codigoCurto(),arquivo_original:path,hash_original:hash,ancora:cli.nome,
      signatario_nome:nome,signatario_cpf:cpf||null,signatario_nasc:$('#naNasc').value||null,signatario_contato:$('#naCont').value.trim()||null,expira_em:new Date(Date.now()+dias*864e5).toISOString(),
      exige_selfie:$('#naSelfie').checked, exige_doc:$('#naDoc').checked, exige_codigo:exCod, signatario_email:exCod?email:null,
      eventos:[{t:new Date().toISOString(),e:'criado',por:S.user.email}]};
    lsSet('fbb_ass_selfie',$('#naSelfie').checked?'1':'0'); lsSet('fbb_ass_doc',$('#naDoc').checked?'1':'0'); lsSet('fbb_ass_cod',exCod?'1':'0');
    const ins=await sb.from('assinaturas').insert(row).select('id,created_at,cliente_id,processo_id,titulo,token,codigo,status,expira_em,signatario_nome,signatario_contato,assinado_em,arquivo_original,arquivo_assinado,hash_assinado,eventos,evidencias,exige_selfie,exige_doc,exige_codigo,signatario_email');
    if(ins.error){ await sb.storage.from('assinaturas').remove([path]); return err('Falha ao criar: '+ins.error.message); }
    S.assinaturas=[ins.data[0]].concat(S.assinaturas||[]);
    if(S.view==='p_assinaturas') render();
    assEnviar(id);
  };
};

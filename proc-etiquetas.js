/* =====================================================================
   ETIQUETAS
   ===================================================================== */
const CORES_ETQ = ['#1f5f8b','#c62828','#b26b00','#0a7d24','#6a4ce2','#d6336c','#00897b','#5f6670'];
function corEtq(nome){ return (S.etiquetas||[]).find(e=>e.nome===nome)?.cor || '#5f6670'; }
function pillEtq(nome){ const c=corEtq(nome); return `<span class="pill" style="background:${c}1f;color:${c};border:1px solid ${c}55">${esc(nome)}</span>`; }
VIEWS.p_etiquetas = () => {
  const E=(S.etiquetas||[]).slice().sort((a,b)=>a.nome.localeCompare(b.nome));
  $('#view').innerHTML = `<div class="card" style="padding:0"><table><thead><tr><th>Etiqueta</th><th class="num">Processos</th><th></th></tr></thead><tbody>
  ${E.map(e=>{ const n=S.processos.filter(p=>(p.etiquetas||[]).includes(e.nome)).length;
    return `<tr><td>${pillEtq(e.nome)}</td><td class="num">${n?`<a style="cursor:pointer;text-decoration:underline" onclick="PF.etiqueta='${esc(e.nome)}';PF.status='';PF.ativ='';S.view='p_processos';render()">${n}</a>`:'0'}</td><td class="num"><button class="btn sm" onclick="formEtiqueta('${e.id}')">Editar</button></td></tr>`; }).join('') || '<tr><td colspan="3" class="empty">Nenhuma etiqueta. Clique em "+ Etiqueta".</td></tr>'}
  </tbody></table></div>`;
};
window.formEtiqueta = id => {
  const e = id ? S.etiquetas.find(x=>x.id===id) : {nome:'',cor:CORES_ETQ[(S.etiquetas||[]).length%CORES_ETQ.length]};
  let cor=e.cor;
  abrirModal(`<h3>${id?'Editar':'Nova'} etiqueta</h3>
  <label class="f"><span>Nome</span><input id="gNome" value="${esc(e.nome)}" placeholder="Ex.: Urgente, Família, Liminar"></label>
  <span style="display:block;font-size:12.5px;color:var(--ink2);margin-bottom:6px">Cor</span>
  <div id="gCores" style="display:flex;gap:8px;margin-bottom:12px"></div>
  <div id="gPrev" style="margin-bottom:6px"></div>
  ${id?`<p class="muted" style="font-size:12.5px">Ao renomear, todos os processos com esta etiqueta são atualizados.</p>`:''}
  <div class="err" id="gErr"></div>
  <div class="modal-actions">${id&&pode('processos','excluir')?'<button class="btn danger" id="gDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="gOk">Salvar</button></div>`);
  const pinta=()=>{ $('#gCores').innerHTML=CORES_ETQ.map(c=>`<button type="button" data-c="${c}" style="width:28px;height:28px;border-radius:50%;background:${c};border:3px solid ${c===cor?'#191919':'#fff'};box-shadow:0 0 0 1px #ccc;cursor:pointer"></button>`).join('');
    $('#gCores').querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{ cor=b.dataset.c; pinta(); });
    const n=$('#gNome').value.trim()||'Exemplo'; $('#gPrev').innerHTML=`<span class="pill" style="background:${cor}1f;color:${cor};border:1px solid ${cor}55">${esc(n)}</span>`; };
  $('#gNome').oninput=pinta; pinta();
  $('#gOk').onclick=async()=>{
    const nome=limpaEtq($('#gNome').value); if(!nome){ $('#gErr').textContent='Informe o nome.'; return; }
    const igual=etiquetaIgual(S.etiquetas,nome,id); if(igual){ $('#gErr').textContent=`Já existe a etiqueta "${igual.nome}". Use a existente.`; return; }
    if(id){
      const antigo=e.nome;
      await q(sb.from('etiquetas').update({nome,cor}).eq('id',id));
      if(antigo!==nome){ for(const p of S.processos.filter(p=>(p.etiquetas||[]).includes(antigo))){ const novas=p.etiquetas.map(x=>x===antigo?nome:x); await q(sb.from('processos').update({etiquetas:novas}).eq('id',p.id)); p.etiquetas=novas; } }
      Object.assign(e,{nome,cor});
    } else { const d=await q(sb.from('etiquetas').insert({nome,cor}).select()); S.etiquetas.push(d[0]); }
    fecharModal(); toast('Etiqueta salva.'); render();
  };
  if(id&&$('#gDel')) $('#gDel').onclick=()=>{ const n=S.processos.filter(p=>(p.etiquetas||[]).includes(e.nome)).length;
    confirmar(`Excluir a etiqueta "${e.nome}"?${n?` Ela será retirada de ${n} processo(s).`:''}`, async()=>{
      for(const p of S.processos.filter(p=>(p.etiquetas||[]).includes(e.nome))){ const novas=p.etiquetas.filter(x=>x!==e.nome); await q(sb.from('processos').update({etiquetas:novas}).eq('id',p.id)); p.etiquetas=novas; }
      await q(sb.from('etiquetas').delete().eq('id',id)); S.etiquetas=S.etiquetas.filter(x=>x.id!==id); render(); }); };
};

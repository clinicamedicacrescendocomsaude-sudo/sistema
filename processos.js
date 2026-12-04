/* =====================================================================
   GESTÃO DE PROCESSOS · Consultório Dra. Dalila Soares
   Clientes (cadastro único), processos, andamentos, agenda e documentos.
   ===================================================================== */

window.pode = (area, acao) => S.papel==='dono' || !!(S.membro && S.membro.ativo && S.membro.permissoes && S.membro.permissoes[area] && S.membro.permissoes[area][acao]);
const ehDono = () => S.papel==='dono';
const verFin = () => pode('financeiro','ver');
// consultório: só o cadastro de clientes (responsáveis e pacientes) e os usuários
window.NAV_PROC = [
  {id:'p_clientes', t:'Clientes e pacientes', perm:['clientes','ver']},
  {sep:'Administração', perm:['admin','x']},
  {id:'p_usuarios', t:'Usuários', perm:['admin','x']},
];
window.PROC_PAI = { p_cliente:'p_clientes', p_processo:'p_processos' };

const STATUS_PROC = {andamento:'Em andamento', aguardando:'Aguardando distribuição', recurso:'Em grau de recurso', suspenso:'Suspenso', arquivado:'Arquivado / baixado', encerrado:'Encerrado'};
const STATUS_COR = {andamento:'wait', aguardando:'neu', recurso:'wait', suspenso:'neu', arquivado:'neu', encerrado:'ok'};
const SISTEMAS = ['eproc','PJe','PJe-JT','SEEU','Projudi','e-SAJ','SEI','Físico','Administrativo','Outro'];
const POLOS = ['Autor','Réu','Requerente','Requerido','Exequente','Executado','Terceiro interessado','Outro'];
const TIPOS_EV = {prazo:'Prazo', audiencia:'Audiência', impulso:'Impulso', reuniao:'Reunião', diligencia:'Diligência', outro:'Outro'};
const TIPOS_AND = {anotacao:'Anotação', despacho:'Despacho', decisao:'Decisão', sentenca:'Sentença', acordao:'Acórdão', intimacao:'Intimação', peticao:'Petição protocolada', audiencia:'Audiência', outro:'Outro'};
const ESTADOS_CIVIS = ['solteiro(a)','casado(a)','divorciado(a)','viúvo(a)','separado(a) judicialmente','em união estável'];
const LINK_SISTEMA = {eproc:'https://eproc1g.tjmg.jus.br/eproc/', PJe:'https://pje.tjmg.jus.br/pje/login.seam', 'PJe-JT':'https://pje.trt3.jus.br/primeirograu/login.seam', SEEU:'https://seeu.pje.jus.br/seeu/'};

Object.assign(S, {publicacoes:[], andamentos:[], eventos:[], modelos:[], contratos:[], procAtual:null, cliAtual:null, procAba:'dados'});
// busca sem acento e aproximada (tolera 1 letra errada em palavras de 4+ letras, 2 em 8+)
const buscaNorm=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const buscaLev=(a,b,max)=>{ if(Math.abs(a.length-b.length)>max) return max+1; let v=[...Array(b.length+1).keys()]; for(let i=1;i<=a.length;i++){ const w=[i]; let mn=i; for(let j=1;j<=b.length;j++){ w[j]=Math.min(v[j]+1,w[j-1]+1,v[j-1]+(a[i-1]===b[j-1]?0:1)); if(w[j]<mn) mn=w[j]; } if(mn>max) return max+1; v=w; } return v[b.length]; };
window.buscaOk=(texto,q)=>{ const t=buscaNorm(texto), b=buscaNorm(q).trim(); if(!b) return true; if(t.includes(b)) return true;
  const pal=t.split(/[^a-z0-9]+/).filter(Boolean);
  return b.split(/\s+/).every(w=>{ if(t.includes(w)) return true; if(w.length<4) return false; const max=w.length>=8?2:1; return pal.some(x=>buscaLev(w,x,max)<=max || (x.length>w.length && buscaLev(w,x.slice(0,w.length),max)<=max)); }); };
const PF = {busca:'', status:'', comarca:'', sistema:'', etiqueta:''};
const CF = {busca:'', ativo:'1'};
const AG = {tipo:'', concluidos:false};

window.carregarProc = async () => {
  const vazio = Promise.resolve([]);
  const [a,e,m,c,mb] = await Promise.all([
    pode('processos','ver') ? q(sb.from('andamentos').select('*').order('data',{ascending:false})) : vazio,
    pode('agenda','ver') ? q(sb.from('eventos').select('*').order('data')) : vazio,
    (pode('documentos','gerar')||pode('modelos','gerenciar')) ? q(sb.from('modelos').select('*').order('ordem').order('nome')) : vazio,
    pode('contratos','ver') ? q(sb.from('contratos').select('*').order('created_at',{ascending:false})) : vazio,
    ehDono() ? q(sb.from('membros').select('*').order('nome')) : vazio,
    pode('processos','ver') ? q(sb.from('etiquetas').select('*').order('nome')) : vazio,
    pode('agenda','ver') ? sb.from('publicacoes').select('*').order('data_disp',{ascending:false}).limit(1000).then(r=>r.error?[]:r.data) : vazio,
  ]).then(r=>{ S.etiquetas=r[5]; S.publicacoes=r[6]||[]; return r; });
  Object.assign(S,{andamentos:a, eventos:e, modelos:m, contratos:c, membros:mb});
  if(window.carregarAssinaturas) await window.carregarAssinaturas();
};

window.tituloProc = () => {
  if(S.view==='p_cliente'){ return byId(S.clientes,S.cliAtual)?.nome || 'Cliente'; }
  if(S.view==='p_processo'){ const p=byId(S.processos,S.procAtual); return p ? (p.acao||'Processo') : 'Processo'; }
  return '';
};

window.botaoNovoProc = () => {
  const b=$('#btnNovo'); b.classList.remove('hidden');
  const map = {
    p_clientes: pode('clientes','editar') && ['+ Cliente',()=>formCliente()],
    p_cliente: pode('clientes','editar') && ['Editar cadastro',()=>formCliente(S.cliAtual)],
    p_processos: pode('processos','editar') && ['+ Processo',()=>formProcesso()],
    p_processo: pode('processos','editar') && ['+ Andamento',()=>formAndamento(S.procAtual)],
    p_agenda: pode('agenda','editar') && ['+ Prazo / compromisso',()=>formEvento()],
    p_usuarios: ehDono() && ['+ Usuário',()=>formMembro()],
    p_etiquetas: pode('processos','editar') && ['+ Etiqueta',()=>formEtiqueta()],
  };
  const it = map[S.view];
  if(!it){ b.classList.add('hidden'); return; }
  b.textContent=it[0]; b.onclick=it[1];
};

/* ---------- helpers ---------- */
const procsDoCli = id => S.processos.filter(p=>p.cliente_id===id);
const nomeProcCurto = p => p ? (p.numero || p.acao || 'Processo sem número') : '';
const ultimoAnd = pid => S.andamentos.filter(a=>a.processo_id===pid).sort((a,b)=>b.data.localeCompare(a.data))[0];
const diasEntre = (a,b) => Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/86400000);
function validarCNJ(n){
  const d=(n||'').replace(/\D/g,''); if(d.length!==20) return false;
  const nn=d.slice(0,7), dv=d.slice(7,9), ano=d.slice(9,13), jtr=d.slice(13,16), orig=d.slice(16,20);
  const resto = BigInt(nn+ano+jtr+orig+'00') % 97n;
  return String(98n - resto).padStart(2,'0')===dv;
}
function mascaraCNJ(v){
  const d=v.replace(/\D/g,'').slice(0,20); if(d.length<20) return v;
  return `${d.slice(0,7)}-${d.slice(7,9)}.${d.slice(9,13)}.${d.slice(13,14)}.${d.slice(14,16)}.${d.slice(16)}`;
}
function mascaraDoc(v){
  const d=v.replace(/\D/g,'');
  if(d.length===11) return `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}`;
  if(d.length===14) return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`;
  return v;
}
function mascaraTel(v){
  const d=v.replace(/\D/g,'');
  if(d.length===11) return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
  if(d.length===10) return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
  return v;
}
const TIPOS_LOG = ['Rua','Avenida','Travessa','Praça','Alameda','Rodovia','Estrada','Beco','Largo','Viela','Vila','Conjunto','Quadra','Loteamento','Distrito','Sítio','Fazenda','Chácara','Comunidade','Povoado'];
const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
function lerEnd(){ const v=i=>$('#'+i).value.trim()||null; const cep=(v('kCep')||'').replace(/\D/g,''); return {cep:cep.length===8?cep.slice(0,5)+'-'+cep.slice(5):v('kCep'),tipo_logradouro:v('kTipoLog'),logradouro:v('kLog'),numero:v('kNum'),complemento:v('kComp'),bairro:v('kBai'),cidade:v('kCid'),uf:v('kUf')}; }
function montarEndereco(e){
  if(!e.logradouro && !e.bairro && !e.cidade) return '';
  const p=[];
  if(e.logradouro) p.push(((e.tipo_logradouro?e.tipo_logradouro+' ':'')+e.logradouro) + ', ' + (e.numero && !/^s\/?n/i.test(e.numero) ? 'n.º '+e.numero : 's/n.º'));
  if(e.complemento) p.push(e.complemento);
  if(e.bairro) p.push('bairro '+e.bairro);
  if(e.cep) p.push('CEP '+e.cep);
  if(e.cidade) p.push(e.cidade+(e.uf?'/'+e.uf:''));
  return p.join(', ');
}
function dataExtenso(iso){ const [y,m,d]=iso.split('-').map(Number); return `${d} de ${MESES[m-1]} de ${y}`; }
const pillStatus = st => `<span class="pill ${STATUS_COR[st]||'neu'}">${STATUS_PROC[st]||st}</span>`;
function evStatus(e){
  if(e.concluido) return {cls:'ok',t:'Concluído'};
  const d=diasEntre(hoje(),e.data);
  if(d<0) return {cls:'late',t:`Atrasado ${-d} dia(s)`};
  if(d===0) return {cls:'late',t:'Hoje'};
  if(d<=3) return {cls:'wait',t:`Em ${d} dia(s)`};
  return {cls:'neu',t:`Em ${d} dias`};
}
(()=>{ const st=document.createElement('style'); st.textContent='.num-copiar{cursor:copy;border-bottom:1px dashed #8a9099}.num-copiar:hover{color:var(--accent)}'; document.head.appendChild(st); })();
window.copiar = (txt) => { try{ navigator.clipboard.writeText(txt); toast('Copiado: '+txt); }catch(e){} };

/* =====================================================================
   PAINEL
   ===================================================================== */
VIEWS.p_painel = () => painelRender('proc');
const procAtivo = p => !['arquivado','encerrado'].includes(p.status);
function procParados(dias=90){ return S.processos.filter(procAtivo).map(p=>{ const u=ultimoAnd(p.id); const ref=u?u.data:(p.distribuicao||p.created_at.slice(0,10)); return {p, ref, dias:diasEntre(ref,hoje())}; }).filter(x=>x.dias>=dias).sort((a,b)=>b.dias-a.dias); }
const evPend = () => S.eventos.filter(e=>!e.concluido);
const listaContagem = (titulo, pares, onclick) => `<h3>${titulo}</h3>${pares.map(([k,n,rot])=>`<div class="list-item" style="cursor:pointer" onclick="${onclick(k)}"><span class="grow">${esc(rot)}</span><b>${n}</b></div>`).join('')||'<div class="empty">Nada ainda.</div>'}`;
WIDGETS.proc = {
  cli_ativos:{t:'Clientes ativos',tam:'kpi',ok:()=>pode('clientes','ver'),f:()=>kpiHtml('Clientes ativos',S.clientes.filter(c=>c.ativo!==false).length,S.clientes.length+' no total'), ir:()=>{ Object.assign(CF,CF0(),{ativo:'1'}); S.view='p_clientes'; render(); }},
  proc_ativos:{t:'Processos ativos',tam:'kpi',ok:()=>pode('processos','ver'),f:()=>kpiHtml('Processos ativos',S.processos.filter(procAtivo).length,S.processos.length+' no total'), ir:()=>{ Object.assign(PF,PF0()); S.view='p_processos'; render(); }},
  prazos_atras:{t:'Prazos atrasados',tam:'kpi',ok:()=>pode('agenda','ver'),f:()=>{ const n=evPend().filter(e=>e.data<hoje()).length; return kpiHtml('Prazos e compromissos atrasados',n,'',n?'neg':''); }, ir:()=>{ AG.modo='lista'; S.view='p_agenda'; render(); }},
  prox15:{t:'Próximos 15 dias',tam:'kpi',ok:()=>pode('agenda','ver'),f:()=>kpiHtml('Próximos 15 dias',evPend().filter(e=>e.data>=hoje()&&diasEntre(hoje(),e.data)<=15).length), ir:()=>{ AG.modo='lista'; S.view='p_agenda'; render(); }},
  aud_30:{t:'Audiências nos próximos 30 dias',tam:'kpi',ok:()=>pode('agenda','ver'),f:()=>kpiHtml('Audiências (30 dias)',evPend().filter(e=>e.tipo==='audiencia'&&e.data>=hoje()&&diasEntre(hoje(),e.data)<=30).length), ir:()=>{ AG.tipo='audiencia'; AG.modo='lista'; S.view='p_agenda'; render(); }},
  parados_n:{t:'Processos sem andamento há 90 dias',tam:'kpi',ok:()=>pode('processos','ver'),f:()=>kpiHtml('Sem andamento há 90+ dias',procParados().length), ir:()=>{ Object.assign(PF,PF0(),{semAnd:'90'}); S.view='p_processos'; render(); }},
  lista_atras:{t:'Lista: atrasados',tam:'full',ok:()=>pode('agenda','ver'),f:()=>{ const a=evPend().filter(e=>e.data<hoje()).sort((x,y)=>x.data.localeCompare(y.data)); return `<h3 class="${a.length?'neg':''}">Atrasados</h3>${a.map(itemEvento).join('')||'<div class="empty">Nada atrasado.</div>'}`; }},
  lista_prox:{t:'Lista: próximos 15 dias',tam:'card',ok:()=>pode('agenda','ver'),f:()=>{ const a=evPend().filter(e=>e.data>=hoje()&&diasEntre(hoje(),e.data)<=15).sort((x,y)=>(x.data+(x.hora||'')).localeCompare(y.data+(y.hora||''))); return `<h3>Próximos 15 dias</h3>${a.map(itemEvento).join('')||'<div class="empty">Nada agendado.</div>'}`; }},
  lista_parados:{t:'Lista: processos sem andamento há 90 dias',tam:'card',ok:()=>pode('processos','ver'),f:()=>`<h3>Processos sem andamento há 90 dias ou mais</h3>${procParados().slice(0,12).map(x=>`<div class="list-item" style="cursor:pointer" onclick="abrirProcesso('${x.p.id}')"><span class="grow"><b>${esc(x.p.acao||'Processo')}</b><br><span class="muted">${esc(x.p.numero||'')} · ${esc(nomeCli(x.p.cliente_id))}</span></span><span class="pill wait">${x.dias} dias</span></div>`).join('')||'<div class="empty">Nenhum processo parado.</div>'}`},
  por_status:{t:'Lista: processos por situação',tam:'card',ok:()=>pode('processos','ver'),f:()=>listaContagem('Processos por situação',Object.keys(STATUS_PROC).map(k=>[k,S.processos.filter(p=>p.status===k).length,STATUS_PROC[k]]).filter(x=>x[1]),k=>`Object.assign(PF,PF0(),{status:'${k}'});S.view='p_processos';render()`)},
  por_etiqueta:{t:'Lista: processos por etiqueta',tam:'card',ok:()=>pode('processos','ver'),f:()=>listaContagem('Processos por etiqueta',(S.etiquetas||[]).map(e=>[e.nome,S.processos.filter(p=>(p.etiquetas||[]).includes(e.nome)).length,e.nome]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]),k=>`Object.assign(PF,PF0(),{status:'',etqs:['${esc(k)}']});S.view='p_processos';render()`)},
  por_comarca:{t:'Lista: processos ativos por comarca',tam:'card',ok:()=>pode('processos','ver'),f:()=>{ const c={}; S.processos.filter(procAtivo).forEach(p=>{ const k=p.comarca||'—'; c[k]=(c[k]||0)+1; }); return listaContagem('Processos ativos por comarca',Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[k,n,k==='—'?'Sem comarca':k]),k=>`Object.assign(PF,PF0(),{comarca:'${esc(k==='—'?'':k)}'});S.view='p_processos';render()`); }},
  ult_and:{t:'Lista: últimos andamentos',tam:'card',ok:()=>pode('processos','ver'),f:()=>`<h3>Últimos andamentos</h3>${S.andamentos.slice(0,10).map(a=>{ const p=byId(S.processos,a.processo_id); return `<div class="list-item" style="cursor:pointer" onclick="abrirProcesso('${a.processo_id}')"><span class="grow"><b>${esc(a.descricao.slice(0,70))}</b><br><span class="muted">${fdata(a.data)} · ${esc(p?.numero||'')} · ${esc(nomeCli(p?.cliente_id))}</span></span></div>`; }).join('')||'<div class="empty">Nenhum andamento.</div>'}`},
};
PAINEL_PADRAO.proc = ['cli_ativos','proc_ativos','prazos_atras','prox15','lista_atras','lista_prox','lista_parados','por_status'].map(id=>({id}));
const JANELA = {atrasados:'Atrasados', hoje:'Hoje', d7:'Próximos 7 dias', d15:'Próximos 15 dias', d30:'Próximos 30 dias', mes:'Neste mês', pend:'Todos pendentes', conc_mes:'Concluídos neste mês'};
function procFiltrar(c){
  const h=hoje();
  if(c.fonte==='eventos'){ let E=S.eventos.slice(); if(c.evTipo) E=E.filter(e=>e.tipo===c.evTipo);
    const j=c.janela||'pend', dd=e=>diasEntre(h,e.data);
    E = j==='conc_mes' ? E.filter(e=>e.concluido && (e.concluido_em||e.data).slice(0,7)===h.slice(0,7)) : E.filter(e=>!e.concluido).filter(e=> j==='atrasados'?e.data<h : j==='hoje'?e.data===h : j==='d7'?(e.data>=h&&dd(e)<=7) : j==='d15'?(e.data>=h&&dd(e)<=15) : j==='d30'?(e.data>=h&&dd(e)<=30) : j==='mes'?e.data.slice(0,7)===h.slice(0,7) : true);
    return E.sort((a,b)=>(a.data+(a.hora||'')).localeCompare(b.data+(b.hora||''))); }
  if(c.fonte==='clientes'){ let C=S.clientes.slice(); if(c.ativo!=='') C=C.filter(x=>String(x.ativo!==false?1:0)===(c.ativo??'1')); if(c.tipoCli) C=C.filter(x=>(x.tipo||'PF')===c.tipoCli); if(c.cidade) C=C.filter(x=>(x.cidade||'').toLowerCase()===c.cidade.toLowerCase()); return C; }
  if(c.fonte==='andamentos'){ const lim=addDias(h,-(Number(c.dias)||30)); let A=S.andamentos.filter(a=>a.data>=lim); if(c.andTipo) A=A.filter(a=>a.tipo===c.andTipo); return A; }
  let P=S.processos.slice();
  if(c.status==='ativos'||c.status==null) P=P.filter(procAtivo); else if(c.status) P=P.filter(p=>p.status===c.status);
  if(c.etqs?.length) P=P.filter(p=>c.etqs.some(e=>(p.etiquetas||[]).includes(e)));
  if(c.comarca) P=P.filter(p=>p.comarca===c.comarca); if(c.sistema) P=P.filter(p=>p.sistema===c.sistema);
  if(c.semAnd) P=P.filter(p=>{ const u=ultimoAnd(p.id); const ref=u?u.data:(p.distribuicao||p.created_at.slice(0,10)); return diasEntre(ref,h)>=Number(c.semAnd); });
  return P;
}
CUSTOM.proc = {
  widget: c => ({ t:c.titulo, tam:c.tam||'kpi', ok:()=>pode(c.fonte==='eventos'?'agenda':c.fonte==='clientes'?'clientes':'processos','ver'),
    f: c2 => { const R=procFiltrar(c2), tam=c2.tam||'kpi';
      if(tam==='kpi') return kpiHtml(c2.titulo, R.length, '', c2.fonte==='eventos'&&c2.janela==='atrasados'&&R.length?'neg':'');
      const itens = c2.fonte==='eventos' ? R.slice(0,15).map(itemEvento).join('')
        : c2.fonte==='clientes' ? R.slice(0,15).map(x=>`<div class="list-item" style="cursor:pointer" onclick="abrirCliente('${x.id}')"><span class="grow"><b>${esc(x.nome)}</b><br><span class="muted">${esc(x.cidade||'')}</span></span></div>`).join('')
        : c2.fonte==='andamentos' ? R.slice(0,15).map(a=>{ const p=byId(S.processos,a.processo_id); return `<div class="list-item" style="cursor:pointer" onclick="abrirProcesso('${a.processo_id}')"><span class="grow">${esc(a.descricao.slice(0,70))}<br><span class="muted">${fdata(a.data)} · ${esc(p?.numero||'')}</span></span></div>`; }).join('')
        : R.slice(0,15).map(p=>`<div class="list-item" style="cursor:pointer" onclick="abrirProcesso('${p.id}')"><span class="grow"><b>${esc(p.numero||'sem número')}</b><br><span class="muted">${esc(p.acao||'')} · ${esc(nomeCli(p.cliente_id))}</span></span>${pillStatus(p.status)}</div>`).join('');
      return `<h3>${esc(c2.titulo)} (${R.length})</h3>${itens||'<div class="empty">Nada.</div>'}${R.length>15?`<div class="muted" style="padding:6px 0">e mais ${R.length-15}…</div>`:''}`; },
    ir: c2 => { if(c2.fonte==='eventos'){ AG.tipo=c2.evTipo||''; AG.modo='lista'; S.view='p_agenda'; }
      else if(c2.fonte==='clientes'){ Object.assign(CF,CF0(),{ativo:c2.ativo??'1',tipo:c2.tipoCli||'',cidade:c2.cidade||''}); S.view='p_clientes'; }
      else if(c2.fonte==='processos'){ Object.assign(PF,PF0(),{status:c2.status??'ativos',etqs:c2.etqs||[],comarca:c2.comarca||'',sistema:c2.sistema||'',semAnd:c2.semAnd||''}); S.view='p_processos'; }
      else return; render(); } }),
  form: c => { const comarcas=[...new Set(S.processos.map(p=>p.comarca).filter(Boolean))].sort(), cidades=[...new Set(S.clientes.map(x=>x.cidade).filter(Boolean))].sort();
    const f=c.fonte||'processos';
    return `<div class="fgrid">
    <label class="f s2"><span>Nome do indicador</span><input id="ciT" value="${esc(c.titulo||'')}" placeholder="Ex.: Processos de família ativos"></label>
    <label class="f s2"><span>Contar</span><select id="ciF"><option value="processos">Processos</option><option value="eventos" ${f==='eventos'?'selected':''}>Prazos e compromissos</option><option value="clientes" ${f==='clientes'?'selected':''}>Clientes</option><option value="andamentos" ${f==='andamentos'?'selected':''}>Andamentos</option></select></label>
    <div class="s2" id="ciProc"><div class="fgrid">
      <label class="f"><span>Situação</span><select id="ciSt"><option value="ativos">Ativos</option><option value="" ${c.status===''?'selected':''}>Todas</option>${Object.entries(STATUS_PROC).map(([k,v])=>`<option value="${k}" ${c.status===k?'selected':''}>${v}</option>`).join('')}</select></label>
      <div class="f"><span style="display:block;font-size:12.5px;color:var(--ink2);margin-bottom:4px">Etiquetas</span>${msHtml('ciEtq',(S.etiquetas||[]).map(e=>[e.nome,e.nome]),c.etqs||[])}</div>
      <label class="f"><span>Comarca</span><select id="ciCom"><option value="">Todas</option>${comarcas.map(x=>`<option ${c.comarca===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label>
      <label class="f"><span>Sistema</span><select id="ciSis"><option value="">Todos</option>${SISTEMAS.map(x=>`<option ${c.sistema===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="f"><span>Sem andamento há</span><select id="ciSem"><option value="">Qualquer</option>${[30,60,90,180,365].map(d=>`<option value="${d}" ${String(c.semAnd)===String(d)?'selected':''}>${d}+ dias</option>`).join('')}</select></label></div></div>
    <div class="s2" id="ciEv"><div class="fgrid">
      <label class="f"><span>Tipo</span><select id="ciEvT"><option value="">Todos</option>${Object.entries(TIPOS_EV).map(([k,v])=>`<option value="${k}" ${c.evTipo===k?'selected':''}>${v}</option>`).join('')}</select></label>
      <label class="f"><span>Quando</span><select id="ciJan">${Object.entries(JANELA).map(([k,v])=>`<option value="${k}" ${(c.janela||'pend')===k?'selected':''}>${v}</option>`).join('')}</select></label></div></div>
    <div class="s2" id="ciCli"><div class="fgrid">
      <label class="f"><span>Situação</span><select id="ciAt"><option value="1">Ativos</option><option value="0" ${c.ativo==='0'?'selected':''}>Inativos</option><option value="" ${c.ativo===''?'selected':''}>Todos</option></select></label>
      <label class="f"><span>Tipo</span><select id="ciTc"><option value="">PF e PJ</option><option ${c.tipoCli==='PF'?'selected':''}>PF</option><option ${c.tipoCli==='PJ'?'selected':''}>PJ</option></select></label>
      <label class="f"><span>Cidade</span><select id="ciCid"><option value="">Todas</option>${cidades.map(x=>`<option ${c.cidade===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label></div></div>
    <div class="s2" id="ciAnd"><div class="fgrid">
      <label class="f"><span>Tipo</span><select id="ciAT"><option value="">Todos</option>${Object.entries(TIPOS_AND).map(([k,v])=>`<option value="${k}" ${c.andTipo===k?'selected':''}>${v}</option>`).join('')}</select></label>
      <label class="f"><span>Nos últimos</span><select id="ciDias">${[7,15,30,60,90].map(d=>`<option value="${d}" ${String(c.dias||30)===String(d)?'selected':''}>${d} dias</option>`).join('')}</select></label></div></div>
    <p class="muted s2" style="font-size:12.5px;margin:0">Em "Personalizar", o tamanho "Número" mostra só a contagem; "Médio" ou "Largura total" mostram a lista.</p></div>`; },
  ligar: () => { const t=()=>{ const f=$('#ciF').value; $('#ciProc').classList.toggle('hidden',f!=='processos'); $('#ciEv').classList.toggle('hidden',f!=='eventos'); $('#ciCli').classList.toggle('hidden',f!=='clientes'); $('#ciAnd').classList.toggle('hidden',f!=='andamentos'); }; $('#ciF').onchange=t; t(); },
  ler: () => { const f=$('#ciF').value, o={titulo:$('#ciT').value.trim(), fonte:f};
    if(f==='processos') Object.assign(o,{status:$('#ciSt').value, etqs:msLer('ciEtq'), comarca:$('#ciCom').value, sistema:$('#ciSis').value, semAnd:$('#ciSem').value});
    if(f==='eventos') Object.assign(o,{evTipo:$('#ciEvT').value, janela:$('#ciJan').value});
    if(f==='clientes') Object.assign(o,{ativo:$('#ciAt').value, tipoCli:$('#ciTc').value, cidade:$('#ciCid').value});
    if(f==='andamentos') Object.assign(o,{andTipo:$('#ciAT').value, dias:$('#ciDias').value});
    return o; },
};

function itemEvento(e){
  const st=evStatus(e), p=byId(S.processos,e.processo_id);
  return `<div class="list-item"><input type="checkbox" ${e.concluido?'checked':''} ${pode('agenda','editar')?'':'disabled'} title="Concluído" onchange="concluirComConfirma('${e.id}',this)">
    <span class="grow" style="cursor:pointer" onclick="${pode('agenda','editar')?`formEvento('${e.id}')`:''}"><b>${esc(e.titulo)}</b> <span class="pill" style="background:${(COR_EV[e.tipo]||'#5f6670')}22;color:${e.tipo==='prazo'?'#8a6500':(COR_EV[e.tipo]||'#5f6670')};border:1px solid ${(COR_EV[e.tipo]||'#5f6670')}66">${TIPOS_EV[e.tipo]||e.tipo}</span><br>
    <span class="muted">${fdata(e.data)}${e.hora?' às '+e.hora.slice(0,5):''}${p?' · '+esc(p.numero||p.acao||''):''}${(e.cliente_id||p?.cliente_id)?' · '+esc(nomeCli(e.cliente_id||p.cliente_id)):''}</span></span>
    <span class="pill ${st.cls}">${st.t}</span></div>`;
}

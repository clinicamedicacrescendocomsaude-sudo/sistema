/* =====================================================================
   Consultório Dra. Dalila Soares · Pediatria
   Cadastro de responsáveis e pacientes + emissão de NFS-e (Emissor Nacional).
   Mesma arquitetura do sistema Barbosa & Biondi: GitHub Pages + Supabase + robô no GitHub Actions.
   ===================================================================== */
const DEMO = !SUPABASE_URL;
const sb = DEMO ? null : supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = v => (Number(v)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const hoje = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const fdata = s => s ? String(s).slice(0,10).split('-').reverse().join('/') : '';
const fdh = s => s ? new Date(s).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}) : '';
const dig = v => String(v ?? '').replace(/\D/g,'');
const fcpf = v => { const d=dig(v); return d.length===11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4') : (v||''); };
const ffone = v => { const d=dig(v); return d.length===11?`(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`:d.length===10?`(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`:(v||''); };
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const nomeMes = ym => { const [y,m]=ym.split('-').map(Number); return MESES[m-1]+' de '+y; };
const addMes = (ym,n) => { const [y,m]=ym.split('-').map(Number); const d=new Date(y,m-1+n,1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };
const fimMes = ym => { const [y,m]=ym.split('-').map(Number); return ym+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0'); };
const idade = nasc => { if(!nasc) return ''; const n=new Date(nasc+'T12:00'), h=new Date(); let a=h.getFullYear()-n.getFullYear(), m=h.getMonth()-n.getMonth(); if(h.getDate()<n.getDate()) m--; if(m<0){a--;m+=12;} return a>0?`${a} ano${a>1?'s':''}`:`${m} ${m===1?'mês':'meses'}`; };
const espera = ms => new Promise(r=>setTimeout(r,ms));
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),3200); }
function cpfValido(v){ const d=dig(v); if(d.length!==11||/^(\d)\1+$/.test(d)) return false;
  for(let t=9;t<11;t++){ let s=0; for(let i=0;i<t;i++) s+=Number(d[i])*(t+1-i); if(((s*10)%11)%10!==Number(d[t])) return false; } return true; }
const PAGAMENTOS = ['Pix','Dinheiro','Cartão de débito','Cartão de crédito','Transferência','Boleto','Débito automático'];
const CAMPOS_RESP = ['data_nascimento','telefone','telefone2','email','cep','logradouro','numero','complemento','bairro','cidade','uf','cod_ibge','origem','observacoes','nome_receita'];
const CAMPOS_PAC = ['data_nascimento','sexo','parentesco','cpf','plano','observacoes'];
const PARENTESCOS = ['Filho(a)','Neto(a)','Enteado(a)','Sobrinho(a)','Irmão(ã)','Sob guarda/tutela','Outro'];
const ORIGENS = ['Indicação de paciente','Indicação médica','Instagram','Google','Convênio/plano','Outro'];
const fcep = v => { const d=dig(v); return d.length===8 ? d.replace(/(\d{5})(\d{3})/,'$1-$2') : (v||''); };
const wa = v => { const d=dig(v); return d.length>=10 ? 'https://wa.me/55'+d : ''; };

const S = { user:null, titular:false, view:'painel', mes:hoje().slice(0,7), cfg:null, resp:[], busca:'' };

/* ---------------- camada de dados ---------------- */
const api = DEMO ? demoApi() : {
  async config(){ const {data,error}=await sb.from('configuracoes').select('*').eq('id',1).single(); if(error) throw error; return data; },
  async salvarConfig(o){ const {error}=await sb.from('configuracoes').update(o).eq('id',1); if(error) throw error; },
  async responsaveis(){ const {data,error}=await sb.from('responsaveis').select('*, pacientes(*)').order('nome'); if(error) throw error; return data; },
  async salvarResponsavel(r, pacs){
    const dados={cpf:dig(r.cpf),nome:r.nome.trim()}; for(const k of CAMPOS_RESP) dados[k]=(r[k]===''||r[k]==null)?null:r[k];
    let id=r.id;
    if(id){ const {error}=await sb.from('responsaveis').update({...dados,atualizado_em:new Date().toISOString()}).eq('id',id); if(error) throw error; }
    else { const {data,error}=await sb.from('responsaveis').insert(dados).select().single(); if(error) throw error; id=data.id; }
    const {data:atuais}=await sb.from('pacientes').select('id').eq('responsavel_id',id);
    const manter=pacs.filter(p=>p.id).map(p=>p.id);
    const sair=(atuais||[]).map(p=>p.id).filter(x=>!manter.includes(x));
    if(sair.length){ const {error}=await sb.from('pacientes').delete().in('id',sair); if(error) throw error; }
    for(const p of pacs){ const d={responsavel_id:id,nome:p.nome.trim()}; for(const k of CAMPOS_PAC) d[k]=(p[k]===''||p[k]==null)?null:p[k]; if(d.cpf) d.cpf=dig(d.cpf);
      const {error}= p.id ? await sb.from('pacientes').update(d).eq('id',p.id) : await sb.from('pacientes').insert(d); if(error) throw error; }
    return id;
  },
  async excluirResponsavel(id){ const {count}=await sb.from('notas').select('id',{count:'exact',head:true}).eq('responsavel_id',id);
    if(count) throw new Error('Este responsável tem notas fiscais e não pode ser excluído.');
    const {error}=await sb.from('responsaveis').delete().eq('id',id); if(error) throw error; },
  async notas(de,ate){ const {data,error}=await sb.from('notas').select('*').gte('competencia',de).lte('competencia',ate).order('created_at',{ascending:false}); if(error) throw error; return data; },
  async ultimasNotas(n){ const {data,error}=await sb.from('notas').select('*').order('created_at',{ascending:false}).limit(n); if(error) throw error; return data; },
  async nota(id){ const {data,error}=await sb.from('notas').select('*').eq('id',id).single(); if(error) throw error; return data; },
  async notasDoResponsavel(id){ const {data,error}=await sb.from('notas').select('id,numero,ndps,competencia,valor,status,cancel_status,ambiente,paciente_nome').eq('responsavel_id',id).order('created_at',{ascending:false}).limit(12); if(error) throw error; return data; },
  async categorias(){ const {data,error}=await sb.from('categorias').select('*').order('tipo').order('ordem').order('nome'); if(error) throw error; return data; },
  async salvarCategoria(c){ const {error}= c.id ? await sb.from('categorias').update({nome:c.nome,ativo:c.ativo}).eq('id',c.id) : await sb.from('categorias').insert({tipo:c.tipo,nome:c.nome}); if(error) throw error; },
  async lancamentos(de,ate){ const {data,error}=await sb.from('lancamentos').select('*, categorias(nome), responsaveis(nome), notas(numero,ambiente)').gte('data',de).lte('data',ate).order('data').order('created_at'); if(error) throw error; return data; },
  async pendentesAte(ate){ const {data,error}=await sb.from('lancamentos').select('*, categorias(nome)').eq('situacao','pendente').lte('data',ate).order('data'); if(error) throw error; return data; },
  async salvarLancamento(l){ const {id,...d}=l; d.updated_at=new Date().toISOString();
    const {error}= id ? await sb.from('lancamentos').update(d).eq('id',id) : await sb.from('lancamentos').insert(d); if(error) throw error; },
  async inserirLancamentos(lista){ const {error}=await sb.from('lancamentos').insert(lista); if(error) throw error; },
  async excluirLancamento(id){ const {error}=await sb.from('lancamentos').delete().eq('id',id); if(error) throw error; },
  async usuarios(){ const {data,error}=await sb.from('usuarios_autorizados').select('*').order('titular',{ascending:false}); if(error) throw error; return data; },
  async funcao(corpo){ const {data:{session}}=await sb.auth.getSession();
    const resp=await fetch(SUPABASE_URL+'/functions/v1/nfse',{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY,'x-user-token':session?.access_token||''},body:JSON.stringify(corpo)});
    const r=await resp.json().catch(()=>({})); if(!resp.ok) throw new Error(r.erro||('Erro '+resp.status)); return r; },
};

/* ---------------- modo demonstração (dados fictícios, nada sai do navegador) ---------------- */
function demoApi(){
  const uid=()=>crypto.randomUUID();
  const D={ cfg:{id:1,razao_social:'CONSULTÓRIO PEDIÁTRICO EXEMPLO LTDA',cnpj:'12345678000195',inscricao_municipal:'000000',endereco:'Rua Exemplo, 100, Centro, Diamantina/MG',telefone:'38999990000',email:'contato@exemplo.com.br',
      cod_municipio:'3121605',c_trib_nac:'040101',p_tot_trib_sn:6.00,descricao_padrao:'Consulta médica pediátrica.',valor_padrao:350,ambiente:'restrita'},
    resp:[], notas:[], usuarios:[{email:'consultorio@exemplo.com.br',nome:'Dra. Dalila Soares',titular:true},{email:'recepcao@exemplo.com.br',nome:'Recepção',titular:false}] };
  const r1={id:uid(),cpf:'11144477735',nome:'Ana Paula Ferreira',telefone:'38991234567',email:'ana@exemplo.com',endereco:'',observacoes:'',pacientes:[]};
  r1.pacientes=[{id:uid(),responsavel_id:r1.id,nome:'Helena Ferreira Costa',data_nascimento:'2022-03-14'},{id:uid(),responsavel_id:r1.id,nome:'Miguel Ferreira Costa',data_nascimento:'2025-01-20'}];
  const r2={id:uid(),cpf:'52998224725',nome:'Carlos Eduardo Lima',telefone:'38998765432',email:'',endereco:'',observacoes:'',pacientes:[]};
  r2.pacientes=[{id:uid(),responsavel_id:r2.id,nome:'Laura Lima',data_nascimento:'2019-08-02'}];
  const r3={id:uid(),cpf:'39053344705',nome:'Juliana Martins Rocha',telefone:'38997771111',email:'ju@exemplo.com',endereco:'',observacoes:'',pacientes:[]};
  r3.pacientes=[{id:uid(),responsavel_id:r3.id,nome:'Pedro Rocha',data_nascimento:'2023-11-30'}];
  D.resp=[r1,r2,r3];
  let ndps=0, nnf=0;
  const nova=(r,p,valor,dias,extra={})=>{ const c=new Date(Date.now()-dias*864e5); const comp=c.toISOString().slice(0,10); ndps++; nnf++;
    const n={id:uid(),responsavel_id:r.id,paciente_id:p?.id||null,ambiente:'restrita',serie:1,ndps,valor,descricao:`${D.cfg.descricao_padrao} Paciente: ${p.nome}.`,competencia:comp,forma_pagamento:'Pix',
      toma_doc:r.cpf,toma_nome:r.nome,paciente_nome:p?.nome,status:'emitida',numero:String(nnf),chave:'31216052'+'12345678000195'+String(Date.now()).slice(-13)+String(nnf).padStart(15,'0'),
      created_at:c.toISOString(),updated_at:c.toISOString(),criado_por:'consultorio@exemplo.com.br',...extra};
    n.nfse_xml=xmlDemo(n,D.cfg); D.notas.unshift(n); return n; };
  nova(r2,r2.pacientes[0],350,40); nova(r1,r1.pacientes[0],350,12); nova(r3,r3.pacientes[0],350,6); nova(r1,r1.pacientes[1],350,3,{cancel_status:'cancelada',cancel_motivo:'Nota emitida em duplicidade por engano.',cancelada_em:new Date().toISOString()}); nova(r1,r1.pacientes[1],350,3);
  const copia=o=>JSON.parse(JSON.stringify(o));
  let ci=0; D.cats=[['entrada','Consultas'],['entrada','Retornos'],['entrada','Outras receitas'],['saida','Aluguel'],['saida','Energia elétrica'],['saida','Internet e telefone'],['saida','Impostos (DAS)'],['saida','Contabilidade'],['saida','Material de consumo'],['saida','Outras despesas']].map(([tipo,nome])=>({id:uid(),tipo,nome,ordem:ci++,ativo:true}));
  const cat=n=>D.cats.find(c=>c.nome===n).id, ymd=dias=>new Date(Date.now()+dias*864e5).toISOString().slice(0,10);
  D.lanc=[...D.notas.filter(n=>n.status==='emitida'&&n.cancel_status!=='cancelada').map(n=>({id:uid(),tipo:'entrada',data:n.competencia,valor:n.valor,categoria_id:cat('Consultas'),descricao:'Consulta · '+n.paciente_nome+' · NFS-e '+n.numero,forma_pagamento:'Pix',situacao:'pago',responsavel_id:n.responsavel_id,nota_id:n.id})),
    {id:uid(),tipo:'saida',data:ymd(-8),valor:2200,categoria_id:cat('Aluguel'),descricao:'Aluguel da sala',forma_pagamento:'Boleto',situacao:'pago'},
    {id:uid(),tipo:'saida',data:ymd(-4),valor:389.9,categoria_id:cat('Energia elétrica'),descricao:'Cemig',forma_pagamento:'Débito automático',situacao:'pago'},
    {id:uid(),tipo:'saida',data:ymd(3),valor:650,categoria_id:cat('Contabilidade'),descricao:'Honorários do contador',forma_pagamento:'Pix',situacao:'pendente'},
    {id:uid(),tipo:'saida',data:ymd(5),valor:1180.4,categoria_id:cat('Impostos (DAS)'),descricao:'DAS do Simples Nacional',situacao:'pendente'}];
  const comRel=x=>({...x,categorias:x.categoria_id?{nome:D.cats.find(c=>c.id===x.categoria_id)?.nome}:null,responsaveis:x.responsavel_id?{nome:D.resp.find(r=>r.id===x.responsavel_id)?.nome}:null});
  return {
    async notasDoResponsavel(id){ return copia(D.notas.filter(n=>n.responsavel_id===id)); },
    async categorias(){ return copia(D.cats); },
    async salvarCategoria(c){ if(c.id) Object.assign(D.cats.find(x=>x.id===c.id),{nome:c.nome,ativo:c.ativo}); else D.cats.push({id:uid(),tipo:c.tipo,nome:c.nome,ordem:99,ativo:true}); },
    async lancamentos(de,ate){ return copia(D.lanc.filter(x=>x.data>=de&&x.data<=ate).sort((a,b)=>a.data.localeCompare(b.data)).map(comRel)); },
    async pendentesAte(ate){ return copia(D.lanc.filter(x=>x.situacao==='pendente'&&x.data<=ate).sort((a,b)=>a.data.localeCompare(b.data)).map(comRel)); },
    async salvarLancamento(l){ const x=D.lanc.find(y=>y.id===l.id); Object.assign(x,l); },
    async inserirLancamentos(lista){ lista.forEach(l=>D.lanc.push({id:uid(),...l})); },
    async excluirLancamento(id){ D.lanc=D.lanc.filter(x=>x.id!==id); },
    async config(){ return copia(D.cfg); },
    async salvarConfig(o){ Object.assign(D.cfg,o); },
    async responsaveis(){ return copia(D.resp).sort((a,b)=>a.nome.localeCompare(b.nome)); },
    async salvarResponsavel(r,pacs){ let x=D.resp.find(y=>y.id===r.id); if(!x){ if(D.resp.some(y=>y.cpf===dig(r.cpf))) throw new Error('duplicate key: CPF já cadastrado'); x={id:uid()}; D.resp.push(x); }
      Object.assign(x,r,{cpf:dig(r.cpf),nome:r.nome.trim()});
      x.pacientes=pacs.map(p=>({...p,id:p.id||uid(),responsavel_id:x.id,nome:p.nome.trim()})); return x.id; },
    async excluirResponsavel(id){ if(D.notas.some(n=>n.responsavel_id===id)) throw new Error('Este responsável tem notas fiscais e não pode ser excluído.'); D.resp=D.resp.filter(r=>r.id!==id); },
    async notas(de,ate){ return copia(D.notas.filter(n=>n.competencia>=de&&n.competencia<=ate)); },
    async ultimasNotas(k){ return copia(D.notas.slice(0,k)); },
    async nota(id){ return copia(D.notas.find(n=>n.id===id)); },
    async usuarios(){ return copia(D.usuarios); },
    async funcao(c){ await espera(500);
      if(c.acao==='emitir'){ const r=D.resp.find(x=>x.id===c.responsavel_id); const p=r?.pacientes.find(x=>x.id===c.paciente_id);
        ndps++; const n={id:uid(),responsavel_id:r.id,paciente_id:p?.id||null,ambiente:D.cfg.ambiente,serie:1,ndps,valor:Number(c.valor),descricao:c.descricao,competencia:c.competencia,forma_pagamento:c.forma_pagamento,
          toma_doc:r.cpf,toma_nome:r.nome,paciente_nome:p?.nome||null,status:'solicitada',created_at:new Date().toISOString(),updated_at:new Date().toISOString(),criado_por:'consultorio@exemplo.com.br'};
        D.notas.unshift(n);
        setTimeout(()=>{ n.status='enviada'; },2500);
        setTimeout(()=>{ nnf++; n.status='emitida'; n.numero=String(nnf); n.chave='31216052'+'12345678000195'+String(Date.now()).slice(-13)+String(nnf).padStart(15,'0'); n.nfse_xml=xmlDemo(n,D.cfg); n.updated_at=new Date().toISOString(); },6500);
        return {id:n.id,ambiente:n.ambiente,ndps}; }
      if(c.acao==='cancelar'){ const n=D.notas.find(x=>x.id===c.nota_id); n.cancel_status='solicitado'; n.cancel_motivo=c.motivo; setTimeout(()=>{ n.cancel_status='cancelada'; n.cancelada_em=new Date().toISOString(); },5000); return {id:n.id}; }
      if(c.acao==='ambiente'){ if(c.ambiente==='producao'&&c.confirmacao!=='PRODUCAO') throw new Error('Digite PRODUCAO para confirmar.'); D.cfg.ambiente=c.ambiente; return {ambiente:c.ambiente}; }
      if(c.acao==='convidar'){ D.usuarios.push({email:c.email,nome:c.nome,titular:false}); return {ok:true}; }
      if(c.acao==='remover_usuario'){ D.usuarios=D.usuarios.filter(u=>u.email!==c.email); return {ok:true}; }
      if(c.acao==='consultar_cpf'){ await espera(700); if(!cpfValido(c.cpf)) throw new Error('CPF inválido.'); return {nome:'NOME DE EXEMPLO DA RECEITA'}; }
      if(c.acao==='status_busca') return {configurada:true,ultimo_uso:new Date().toISOString()};
      throw new Error('Ação desconhecida'); },
  };
}
// XML fictício (só na demonstração), no formato da NFS-e Nacional, para o DANFSe poder ser visto
function xmlDemo(n,cfg){ const e=s=>esc(s);
  return `<?xml version="1.0" encoding="UTF-8"?><NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.01"><infNFSe Id="NFS${n.chave}"><xLocEmi>Diamantina</xLocEmi><xLocPrestacao>Diamantina</xLocPrestacao><nNFSe>${n.numero}</nNFSe><cLocIncid>3121605</cLocIncid><xLocIncid>Diamantina</xLocIncid><xTribNac>Medicina.</xTribNac><verAplic>DEMO</verAplic><ambGer>2</ambGer><tpEmis>1</tpEmis><cStat>100</cStat><dhProc>${new Date().toISOString().slice(0,19)}-03:00</dhProc><nDFSe>${n.ndps}</nDFSe>
<emit><CNPJ>${cfg.cnpj}</CNPJ><IM>${e(cfg.inscricao_municipal)}</IM><xNome>${e(cfg.razao_social)}</xNome><enderNac><xLgr>Rua Exemplo</xLgr><nro>100</nro><xBairro>Centro</xBairro><cMun>3121605</cMun><UF>MG</UF><CEP>39100000</CEP></enderNac><fone>${e(cfg.telefone)}</fone><email>${e(cfg.email)}</email></emit>
<valores><vBC>${Number(n.valor).toFixed(2)}</vBC><vLiq>${Number(n.valor).toFixed(2)}</vLiq></valores>
<DPS versao="1.01"><infDPS Id="DPS3121605212345678000195${String(n.serie).padStart(5,'0')}${String(n.ndps).padStart(15,'0')}"><tpAmb>2</tpAmb><dhEmi>${new Date().toISOString().slice(0,19)}-03:00</dhEmi><verAplic>DEMO</verAplic><serie>${n.serie}</serie><nDPS>${n.ndps}</nDPS><dCompet>${n.competencia}</dCompet><tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>3121605</cLocEmi>
<prest><CNPJ>${cfg.cnpj}</CNPJ><regTrib><opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN><regEspTrib>0</regEspTrib></regTrib></prest><toma><CPF>${n.toma_doc}</CPF><xNome>${e(n.toma_nome)}</xNome></toma>
<serv><locPrest><cLocPrestacao>3121605</cLocPrestacao></locPrest><cServ><cTribNac>${cfg.c_trib_nac}</cTribNac><xDescServ>${e(n.descricao)}</xDescServ></cServ></serv>
<valores><vServPrest><vServ>${Number(n.valor).toFixed(2)}</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><pTotTribSN>${Number(cfg.p_tot_trib_sn).toFixed(2)}</pTotTribSN></totTrib></trib></valores></infDPS></DPS></infNFSe></NFSe>`; }

/* ---------------- modal ---------------- */
function abrirModal(html, largura){ $('#modalBox').innerHTML=html; $('#modalBox').style.maxWidth=largura||''; $('#modal').classList.remove('hidden'); }
function fecharModal(){ $('#modal').classList.add('hidden'); $('#modalBox').innerHTML=''; }
window.fecharModal=fecharModal;
function confirmar(msg, ok='Confirmar'){ return new Promise(res=>{ abrirModal(`<h3>Confirme</h3><p>${msg}</p><div class="modal-actions"><button class="btn" id="cfNao">Voltar</button><button class="btn danger" id="cfSim">${esc(ok)}</button></div>`);
  $('#cfNao').onclick=()=>{ fecharModal(); res(false); }; $('#cfSim').onclick=()=>{ fecharModal(); res(true); }; }); }
$('#modal').addEventListener('mousedown',e=>{ if(e.target.id==='modal' && !$('#modalBox').dataset.travado) fecharModal(); });

/* ---------------- navegação ---------------- */
const ICON = {
  painel:'<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z"/>',
  notas:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  responsaveis:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c3 .2 5.5 2.6 5.5 5.8"/>',
  relatorio:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  lancamentos:'<path d="M3 7h13M12 3l4 4-4 4M21 17H8M12 13l-4 4 4 4"/>',
  config:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
};
const NAV=[{id:'painel',t:'Painel'},{id:'notas',t:'Notas fiscais'},{id:'lancamentos',t:'Lançamentos'},{id:'responsaveis',t:'Clientes'},{id:'relatorio',t:'Relatório mensal'},{id:'config',t:'Configurações'}];
function montarNav(){ $('#nav').innerHTML=NAV.map(n=>`<a data-v="${n.id}" class="${S.view===n.id?'on':''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n.id]}</svg>${n.t}</a>`).join('');
  $('#nav').querySelectorAll('a').forEach(a=>a.onclick=()=>ir(a.dataset.v)); }
function ir(v){ S.view=v; document.body.classList.remove('menu-aberto'); montarNav(); render(); }
async function render(){
  $('#title').textContent=NAV.find(n=>n.id===S.view)?.t||''; $('#topExtra').innerHTML='';
  const v=$('#view'); v.innerHTML='<div class="prog"><div class="spin"></div>Carregando...</div>';
  try{ S.cfg=await api.config(); await ({painel:vPainel,notas:vNotas,lancamentos:vLanc,responsaveis:vResp,relatorio:vRelatorio,config:vConfig})[S.view](v); }
  catch(e){ v.innerHTML=`<div class="card"><b>Não consegui carregar.</b><div class="err">${esc(e.message)}</div></div>`; }
}
const faixaTeste=()=> S.cfg?.ambiente==='restrita' ? `<div class="amb-teste"><b>Modo de teste.</b> As notas vão para o ambiente de testes do governo (produção restrita) e <b>não têm valor fiscal</b>. Quando tudo estiver conferido, a titular muda para produção em Configurações.</div>` : '';
function statusPill(n){
  if(n.cancel_status==='cancelada') return '<span class="pill bad">Cancelada</span>';
  if(['solicitado','enviado'].includes(n.cancel_status)) return '<span class="pill warn">Cancelando...</span>';
  if(n.status==='emitida') return '<span class="pill ok">Emitida</span>'+(n.cancel_status==='erro'?' <span class="pill bad" title="'+esc(n.cancel_erro||'')+'">cancelamento recusado</span>':'');
  if(n.status==='erro') return '<span class="pill bad">Recusada</span>';
  return '<span class="pill warn">Emitindo...</span>';
}
const ativa = n => n.status==='emitida' && n.cancel_status!=='cancelada';
const tagTeste = n => n.ambiente==='restrita' ? ' <span class="pill teste">teste</span>' : '';

/* ---------------- painel ---------------- */
async function vPainel(v){
  const ym=hoje().slice(0,7), em7=new Date(Date.now()+7*864e5).toISOString().slice(0,10);
  const [notas,ult,lanc,pend]=await Promise.all([api.notas(ym+'-01',fimMes(ym)),api.ultimasNotas(8),api.lancamentos(ym+'-01',fimMes(ym)).catch(()=>[]),api.pendentesAte(em7).catch(()=>[])]);
  const ok=notas.filter(ativa), canc=notas.filter(n=>n.cancel_status==='cancelada'), and=notas.filter(n=>['solicitada','enviada'].includes(n.status));
  const total=ok.reduce((s,n)=>s+Number(n.valor),0), ent=somaL(lanc,'entrada','pago'), sai=somaL(lanc,'saida','pago');
  const mesNome=MESES[Number(ym.slice(5))-1];
  v.innerHTML=faixaTeste()+`
  <div class="kpis">
    <div class="kpi"><div class="r">Notas emitidas em ${mesNome}</div><div class="v num">${ok.length}</div></div>
    <div class="kpi"><div class="r">Total em notas no mês</div><div class="v num">${brl(total)}</div></div>
    <div class="kpi"><div class="r">Canceladas no mês</div><div class="v num">${canc.length}</div></div>
    <div class="kpi"><div class="r">Em processamento</div><div class="v num">${and.length}</div></div>
  </div>
  <div class="kpis kpis3 clicavel" onclick="ir('lancamentos')" title="Abrir lançamentos">
    <div class="kpi"><div class="r">Entradas recebidas em ${mesNome}</div><div class="v num" style="color:var(--ok)">${brl(ent)}</div></div>
    <div class="kpi"><div class="r">Saídas pagas em ${mesNome}</div><div class="v num" style="color:var(--bad)">${brl(sai)}</div></div>
    <div class="kpi"><div class="r">Saldo do mês</div><div class="v num" style="color:${ent-sai<0?'var(--bad)':'var(--side)'}">${brl(ent-sai)}</div></div>
  </div>
  ${pend.length?`<div class="card"><h3>Pendências vencidas e dos próximos 7 dias</h3><table class="tabela"><tbody>${pend.slice(0,8).map(x=>`<tr><td class="num">${fdata(x.data)}${x.data<hoje()?' <span class="pill bad">vencido</span>':''}</td><td>${esc(x.descricao)}<div class="muted" style="font-size:12px">${esc(x.categorias?.nome||'')}</div></td><td class="dir num" style="color:${x.tipo==='entrada'?'var(--ok)':'var(--bad)'}">${x.tipo==='entrada'?'a receber':'a pagar'} ${brl(x.valor)}</td></tr>`).join('')}</tbody></table>${pend.length>8?`<p class="muted" style="font-size:13px;margin:8px 0 0">E mais ${pend.length-8}. Veja em Lançamentos.</p>`:''}</div>`:''}
  <div class="card"><div class="barra" style="margin-bottom:4px"><h3 style="margin:0;flex:1">Últimas notas</h3><button class="btn peach" onclick="emitirNota()">+ Emitir nota</button></div>
  ${tabelaNotas(ult,true)}</div>`;
}
window.ir=ir;

/* ---------------- notas ---------------- */
function tabelaNotas(lista,curta){
  if(!lista.length) return '<div class="vazio">Nenhuma nota por aqui ainda.</div>';
  return `<div class="rolar"><table class="tabela"><thead><tr><th>Nº NFS-e</th><th>Competência</th><th>Responsável</th><th>Paciente</th><th class="dir">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
  ${lista.map(n=>`<tr><td class="num">${n.numero?'<b>'+esc(n.numero)+'</b>':'<span class="muted">DPS '+n.ndps+'</span>'}${tagTeste(n)}</td><td>${fdata(n.competencia)}</td><td>${esc(n.toma_nome)}<div class="muted" style="font-size:12px">${fcpf(n.toma_doc)}</div></td><td>${esc(n.paciente_nome||'-')}</td>
    <td class="dir num">${brl(n.valor)}</td><td>${statusPill(n)}</td><td class="acoes">${acoesNota(n,curta)}</td></tr>`).join('')}</tbody></table></div>`;
}
function acoesNota(n){
  const b=[];
  if(n.status==='emitida') b.push(`<button class="btn sm" onclick="verNota('${n.id}')">Ver nota</button>`);
  if(n.status==='emitida' && !['cancelada','solicitado','enviado'].includes(n.cancel_status)) b.push(`<button class="btn sm danger" onclick="cancelarNota('${n.id}')">Cancelar</button>`);
  if(n.status==='erro') b.push(`<button class="btn sm" onclick="verErro('${n.id}')">Ver motivo</button><button class="btn sm" onclick="emitirNota(null,'${n.id}')">Emitir de novo</button>`);
  if(['solicitada','enviada'].includes(n.status)) b.push(`<button class="btn sm" onclick="acompanhar('${n.id}')">Acompanhar</button>`);
  return b.join(' ');
}
async function vNotas(v){
  const notas=await api.notas(S.mes+'-01',fimMes(S.mes));
  $('#topExtra').innerHTML=`<div class="periodo"><button onclick="mudaMes(-1)" aria-label="Mês anterior">‹</button><span>${nomeMes(S.mes)}</span><button onclick="mudaMes(1)" aria-label="Próximo mês">›</button></div>`;
  const q=S.busca.toLowerCase(); const filtradas=notas.filter(n=>!q||[n.toma_nome,n.paciente_nome,n.numero,fcpf(n.toma_doc)].join(' ').toLowerCase().includes(q));
  v.innerHTML=faixaTeste()+`<div class="barra"><input class="busca" id="bNotas" placeholder="Buscar por responsável, paciente, CPF ou número" value="${esc(S.busca)}"><button class="btn peach" onclick="emitirNota()">+ Emitir nota</button></div>
  <div class="card">${tabelaNotas(filtradas)}</div>`;
  const b=$('#bNotas'); b.oninput=()=>{ S.busca=b.value; clearTimeout(b._t); b._t=setTimeout(()=>{ const p=b.selectionStart; vNotas(v).then(()=>{ const nb=$('#bNotas'); nb.focus(); nb.setSelectionRange(p,p); }); },250); };
}
window.mudaMes=d=>{ S.mes=addMes(S.mes,d); render(); };
window.verErro=async id=>{ const n=await api.nota(id);
  abrirModal(`<h3>Nota recusada (DPS ${n.ndps})</h3><p class="muted" style="margin-top:0">O governo devolveu esta mensagem:</p><div class="aviso" style="white-space:pre-wrap">${esc(n.erro||'Sem descrição.')}</div>
  <p class="muted" style="font-size:13px">Corrija o que for preciso (cadastro do responsável ou configurações) e use “Emitir de novo”. Se a mensagem não for clara, encaminhe-a ao suporte do sistema.</p>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Fechar</button><button class="btn pri" onclick="fecharModal();emitirNota(null,'${n.id}')">Emitir de novo</button></div>`); };
window.verNota=async id=>{ const n=await api.nota(id); if(!n?.nfse_xml){ toast('O arquivo desta nota não está disponível.'); return; }
  const html=htmlDanfse(n.nfse_xml, n.cancel_status==='cancelada'); let w=null; try{ w=window.open('','_blank'); }catch(e){}
  if(w){ w.document.write(html); w.document.close(); return; }
  // janela bloqueada: mostra a nota aqui mesmo
  abrirModal(`<h3>NFS-e nº ${esc(n.numero)}</h3><iframe id="dfIf" title="Nota fiscal" style="width:100%;height:70vh;border:1px solid var(--line);border-radius:8px"></iframe><div class="modal-actions"><button class="btn" onclick="fecharModal()">Fechar</button></div>`,'980px');
  $('#dfIf').srcdoc=html; };

/* ---------------- emitir ---------------- */
window.emitirNota=async(respId,deNotaId)=>{
  S.resp=await api.responsaveis(); const cfg=S.cfg=await api.config();
  let base=null; if(deNotaId) base=await api.nota(deNotaId);
  let r=S.resp.find(x=>x.id===(respId||base?.responsavel_id))||null;
  abrirModal(`<h3>Emitir nota fiscal</h3>${cfg.ambiente==='restrita'?'<div class="aviso">Modo de teste: a nota vai para o ambiente de testes do governo e não tem valor fiscal.</div>':''}
  <label class="f"><span>Responsável (quem paga)</span><input id="eResp" placeholder="Digite o nome ou o CPF" autocomplete="off" value="${r?esc(r.nome+' · '+fcpf(r.cpf)):''}"></label>
  <div id="eSug" class="sugestoes hidden"></div>
  <div class="fgrid">
    <label class="f s2"><span>Paciente</span><select id="ePac"></select></label>
    <label class="f"><span>Valor (R$)</span><input id="eValor" inputmode="decimal" value="${base?Number(base.valor).toFixed(2).replace('.',','):(cfg.valor_padrao?Number(cfg.valor_padrao).toFixed(2).replace('.',','):'')}"></label>
    <label class="f"><span>Data da consulta (competência)</span><input id="eComp" type="date" value="${base?.competencia||hoje()}" max="${hoje()}"></label>
    <label class="f s2"><span>Forma de pagamento <span class="muted">(fica só no sistema)</span></span><select id="eForma"><option value="">Não informar</option>${PAGAMENTOS.map(p=>`<option ${base?.forma_pagamento===p?'selected':''}>${p}</option>`).join('')}</select></label>
    <label class="f s2"><span>Descrição na nota</span><textarea id="eDesc" rows="3"></textarea></label>
  </div>
  <p class="muted" style="font-size:12.5px;margin:-4px 0 0">Não coloque diagnóstico nem informação clínica na descrição: a nota é enviada à Receita e à Prefeitura.${cfg.ambiente==='producao'?' Depois de emitida, a nota entra sozinha em Lançamentos (recebido, se a forma de pagamento for informada; a receber, se não for).':''}</p>
  <div class="err" id="eErr"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="eRevisar">Revisar</button></div>`);
  let descEditada=!!base;
  const preencherPac=()=>{ const ps=r?.pacientes||[]; $('#ePac').innerHTML=ps.map(p=>`<option value="${p.id}">${esc(p.nome)}${p.data_nascimento?' · '+idade(p.data_nascimento):''}</option>`).join('')+'<option value="">Sem paciente na descrição</option>';
    if(base?.paciente_id && ps.some(p=>p.id===base.paciente_id)) $('#ePac').value=base.paciente_id; atualizaDesc(); };
  const atualizaDesc=()=>{ if(descEditada) return; const p=(r?.pacientes||[]).find(x=>x.id===$('#ePac').value); $('#eDesc').value=cfg.descricao_padrao+(p?` Paciente: ${p.nome}.`:''); };
  if(base) $('#eDesc').value=base.descricao;
  $('#eDesc').oninput=()=>descEditada=true; $('#ePac').onchange=atualizaDesc;
  const sug=$('#eSug');
  $('#eResp').oninput=()=>{ r=null; preencherPac(); const q=$('#eResp').value.toLowerCase(), qd=dig(q);
    const res=S.resp.filter(x=>x.nome.toLowerCase().includes(q)||(qd&&x.cpf.includes(qd))||x.pacientes.some(p=>p.nome.toLowerCase().includes(q))).slice(0,8);
    sug.innerHTML=res.map(x=>`<div data-id="${x.id}"><b>${esc(x.nome)}</b> <span class="muted">${fcpf(x.cpf)}</span>${x.pacientes.length?'<div class="muted" style="font-size:12px">'+x.pacientes.map(p=>esc(p.nome)).join(', ')+'</div>':''}</div>`).join('')
      +`<div data-novo="1" style="color:var(--accent)">+ Cadastrar novo responsável</div>`;
    sug.classList.toggle('hidden',!q); };
  sug.onclick=e=>{ const d=e.target.closest('div[data-id],div[data-novo]'); if(!d) return;
    if(d.dataset.novo){ fecharModal(); editarResponsavel(null,true); return; }
    r=S.resp.find(x=>x.id===d.dataset.id); $('#eResp').value=r.nome+' · '+fcpf(r.cpf); sug.classList.add('hidden'); preencherPac(); };
  preencherPac();
  $('#eRevisar').onclick=()=>{
    const valor=Number(($('#eValor').value||'').replace(/\./g,'').replace(',','.')); const comp=$('#eComp').value, desc=$('#eDesc').value.trim();
    const err=m=>{ $('#eErr').textContent=m; };
    if(!r) return err('Escolha o responsável na lista.'); if(!cpfValido(r.cpf)) return err('O CPF do responsável é inválido. Corrija o cadastro.');
    if(!(valor>0)) return err('Informe o valor.'); if(!comp) return err('Informe a data da consulta.'); if(desc.length<5) return err('Informe a descrição.');
    const p=(r.pacientes||[]).find(x=>x.id===$('#ePac').value);
    const dados={acao:'emitir',responsavel_id:r.id,paciente_id:p?.id||null,valor,competencia:comp,descricao:desc,forma_pagamento:$('#eForma').value||null};
    abrirModal(`<h3>Confirme os dados da nota</h3>
    ${cfg.ambiente==='producao'?'<div class="aviso" style="background:var(--bad-soft);color:var(--bad)"><b>Nota real.</b> Depois de emitida, só pode ser desfeita por cancelamento.</div>':'<div class="aviso">Modo de teste: nota sem valor fiscal.</div>'}
    <div class="resumo"><b>Tomador:</b> ${esc(r.nome)} · CPF ${fcpf(r.cpf)}<br>${p?`<b>Paciente:</b> ${esc(p.nome)}<br>`:''}<b>Valor:</b> ${brl(valor)}<br><b>Competência:</b> ${fdata(comp)}<br><b>Descrição:</b> ${esc(desc)}</div>
    <div class="err" id="cErr"></div>
    <div class="modal-actions"><button class="btn" id="cVoltar">Voltar</button><button class="btn pri" id="cOk">Confirmar e emitir</button></div>`);
    $('#cVoltar').onclick=()=>emitirNota(r.id, null);
    $('#cOk').onclick=async()=>{ $('#cOk').disabled=true; $('#cOk').textContent='Enviando...';
      try{ const res=await api.funcao(dados); acompanhar(res.id); }
      catch(e){ $('#cErr').textContent=e.message; $('#cOk').disabled=false; $('#cOk').textContent='Confirmar e emitir'; } };
  };
};

// acompanha a emissão até o robô devolver o resultado
window.acompanhar=async id=>{
  $('#modalBox').dataset.travado='1';
  abrirModal(`<h3>Emitindo a nota</h3><div class="prog"><div class="spin"></div><div id="aTxt">Pedido recebido. O robô está assinando e enviando a nota ao Emissor Nacional...</div></div>
  <p class="muted" style="font-size:12.5px">Costuma levar de 30 segundos a 1 minuto. Você pode fechar esta janela: a nota continua sendo emitida e aparece em Notas fiscais.</p>
  <div class="modal-actions"><button class="btn" onclick="fecharModal();render()">Fechar</button></div>`);
  delete $('#modalBox').dataset.travado;
  const ini=Date.now();
  while(Date.now()-ini<5*60e3){
    await espera(3000); if($('#modal').classList.contains('hidden')) return;
    const n=await api.nota(id).catch(()=>null); if(!n) continue;
    if(n.status==='enviada') $('#aTxt') && ($('#aTxt').textContent='Nota enviada ao governo. Aguardando a resposta...');
    if(n.status==='emitida'){ abrirModal(`<h3>Nota emitida</h3><div class="resumo" style="background:var(--ok-soft)"><b>NFS-e nº ${esc(n.numero)}</b>${tagTeste(n)}<br>${esc(n.toma_nome)} · ${brl(n.valor)}</div>
      <div class="modal-actions"><button class="btn" onclick="fecharModal();render()">Fechar</button><button class="btn pri" onclick="verNota('${n.id}')">Ver / imprimir a nota</button></div>`); return; }
    if(n.status==='erro'){ abrirModal(`<h3>A nota não foi emitida</h3><div class="aviso" style="white-space:pre-wrap">${esc(n.erro||'Erro sem descrição.')}</div>
      <div class="modal-actions"><button class="btn" onclick="fecharModal();render()">Fechar</button><button class="btn pri" onclick="fecharModal();emitirNota(null,'${n.id}')">Corrigir e emitir de novo</button></div>`); return; }
  }
  $('#aTxt') && ($('#aTxt').textContent='Está demorando mais que o normal. Acompanhe a situação em Notas fiscais.');
};

/* ---------------- cancelar ---------------- */
window.cancelarNota=async id=>{ const n=await api.nota(id);
  abrirModal(`<h3>Cancelar NFS-e nº ${esc(n.numero)}</h3>
  <div class="aviso" style="${n.ambiente==='producao'?'background:var(--bad-soft);color:var(--bad)':''}">${n.ambiente==='restrita'?'Nota de <b>teste</b> (produção restrita do governo).':'<b>Nota real.</b> O cancelamento é registrado no Emissor Nacional e não pode ser desfeito.'}</div>
  <div class="resumo">${esc(n.toma_nome)} · ${brl(n.valor)} · competência ${fdata(n.competencia)}</div>
  <label class="f"><span>Motivo</span><select id="ncCod"><option value="1">Erro na emissão</option><option value="2">Serviço não prestado</option><option value="9">Outros</option></select></label>
  <label class="f"><span>Justificativa (mínimo 15 caracteres)</span><textarea id="ncMot" rows="3" placeholder="Ex.: Nota emitida em duplicidade por engano."></textarea></label>
  <div class="err" id="ncErr"></div><div id="ncProg" class="muted" style="font-size:13px"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Voltar</button><button class="btn danger" id="ncOk">Cancelar a nota</button></div>`);
  $('#ncOk').onclick=async()=>{ const motivo=$('#ncMot').value.trim(); if(motivo.length<15){ $('#ncErr').textContent='Escreva a justificativa com pelo menos 15 caracteres.'; return; }
    $('#ncOk').disabled=true; $('#ncErr').textContent=''; $('#ncProg').innerHTML='<div class="prog"><div class="spin"></div>Enviando o pedido de cancelamento...</div>';
    try{ await api.funcao({acao:'cancelar',nota_id:n.id,codigo:Number($('#ncCod').value),motivo});
      const ini=Date.now(); while(Date.now()-ini<5*60e3){ await espera(3000); if($('#modal').classList.contains('hidden')) return; const x=await api.nota(n.id);
        if(x.cancel_status==='cancelada'){ fecharModal(); toast('Nota cancelada.'); render(); return; }
        if(x.cancel_status==='erro'){ $('#ncProg').textContent=''; $('#ncErr').textContent='O governo recusou o cancelamento: '+(x.cancel_erro||''); $('#ncOk').disabled=false; return; } }
      $('#ncProg').textContent='Está demorando. Acompanhe a situação em Notas fiscais.';
    }catch(e){ $('#ncProg').textContent=''; $('#ncErr').textContent=e.message; $('#ncOk').disabled=false; } };
};

/* ---------------- lançamentos (fluxo de caixa) ---------------- */
const SITU = { pago:{entrada:'Recebido',saida:'Pago'}, pendente:{entrada:'A receber',saida:'A pagar'} };
const somaL = (l,tipo,sit) => l.filter(x=>x.tipo===tipo&&(!sit||x.situacao===sit)).reduce((s,x)=>s+Number(x.valor),0);
async function vLanc(v){
  const [lanc,cats]=await Promise.all([api.lancamentos(S.mes+'-01',fimMes(S.mes)),api.categorias()]); S.cats=cats;
  $('#topExtra').innerHTML=`<div class="periodo"><button onclick="mudaMes(-1)" aria-label="Mês anterior">‹</button><span>${nomeMes(S.mes)}</span><button onclick="mudaMes(1)" aria-label="Próximo mês">›</button></div>`;
  const F=S.fl||(S.fl={tipo:'',sit:'',q:''});
  const ent=somaL(lanc,'entrada','pago'), sai=somaL(lanc,'saida','pago'), arec=somaL(lanc,'entrada','pendente'), apag=somaL(lanc,'saida','pendente');
  const q=F.q.toLowerCase();
  const lista=lanc.filter(x=>(!F.tipo||x.tipo===F.tipo)&&(!F.sit||x.situacao===F.sit)&&(!q||[x.descricao,x.categorias?.nome,x.responsaveis?.nome,x.forma_pagamento].join(' ').toLowerCase().includes(q)));
  window._lanc=lista;
  // por categoria
  const porCat=tipo=>{ const m={}; lanc.filter(x=>x.tipo===tipo).forEach(x=>{ const k=x.categorias?.nome||'Sem categoria'; m[k]=(m[k]||0)+Number(x.valor); });
    const arr=Object.entries(m).sort((a,b)=>b[1]-a[1]); const max=arr[0]?.[1]||1;
    return arr.length?arr.map(([k,val])=>`<div class="barcat"><div class="bc-t"><span>${esc(k)}</span><span class="num">${brl(val)}</span></div><div class="bc-b"><i class="${tipo}" style="width:${Math.max(2,val/max*100)}%"></i></div></div>`).join(''):'<div class="muted" style="font-size:13px">Nada lançado.</div>'; };
  v.innerHTML=`<div class="kpis">
    <div class="kpi"><div class="r">Entradas recebidas</div><div class="v num" style="color:var(--ok)">${brl(ent)}</div></div>
    <div class="kpi"><div class="r">Saídas pagas</div><div class="v num" style="color:var(--bad)">${brl(sai)}</div></div>
    <div class="kpi"><div class="r">Saldo do mês</div><div class="v num" style="color:${ent-sai<0?'var(--bad)':'var(--side)'}">${brl(ent-sai)}</div></div>
    <div class="kpi"><div class="r">Pendentes no mês</div><div class="v num" style="font-size:15px;line-height:1.5"><span style="color:var(--ok)">+ ${brl(arec)}</span> a receber<br><span style="color:var(--bad)">− ${brl(apag)}</span> a pagar</div></div>
  </div>
  <div class="barra"><input class="busca" id="bLanc" placeholder="Buscar descrição, categoria, cliente" value="${esc(F.q)}">
    <select id="fTipo" class="filtro"><option value="">Entradas e saídas</option><option value="entrada" ${F.tipo==='entrada'?'selected':''}>Só entradas</option><option value="saida" ${F.tipo==='saida'?'selected':''}>Só saídas</option></select>
    <select id="fSit" class="filtro"><option value="">Pagos e pendentes</option><option value="pago" ${F.sit==='pago'?'selected':''}>Pagos / recebidos</option><option value="pendente" ${F.sit==='pendente'?'selected':''}>Pendentes</option></select>
    <button class="btn" style="color:var(--ok)" onclick="editarLancamento(null,'entrada')">+ Entrada</button><button class="btn" style="color:var(--bad)" onclick="editarLancamento(null,'saida')">+ Saída</button></div>
  <div class="card">${!lista.length?`<div class="vazio">${lanc.length?'Nenhum lançamento com esses filtros.':'Nenhum lançamento em '+nomeMes(S.mes)+'.'}</div>`:`<div class="rolar"><table class="tabela"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Forma</th><th>Situação</th><th class="dir">Valor</th><th></th></tr></thead><tbody>
  ${lista.map(x=>`<tr><td class="num">${fdata(x.data)}</td><td>${esc(x.descricao)}${x.responsaveis?.nome?'<div class="muted" style="font-size:12px">'+esc(x.responsaveis.nome)+'</div>':''}${x.nota_id?' <span class="pill neu" title="Gerado pela nota fiscal">NFS-e</span>':''}</td>
    <td>${esc(x.categorias?.nome||'-')}</td><td>${esc(x.forma_pagamento||'-')}</td>
    <td>${x.situacao==='pago'?`<span class="pill ok">${SITU.pago[x.tipo]}</span>`:`<span class="pill warn">${SITU.pendente[x.tipo]}</span>${x.data<hoje()?' <span class="pill bad">vencido</span>':''}`}</td>
    <td class="dir num" style="color:${x.tipo==='entrada'?'var(--ok)':'var(--bad)'}">${x.tipo==='entrada'?'+':'−'} ${brl(x.valor)}</td>
    <td class="acoes">${x.situacao==='pendente'?`<button class="btn sm" onclick="baixarLancamento('${x.id}')">${x.tipo==='entrada'?'Recebi':'Paguei'}</button> `:''}<button class="btn sm" onclick="editarLancamento('${x.id}')">Editar</button></td></tr>`).join('')}
  <tr><td colspan="5" class="dir"><b>Resultado dos itens listados</b></td><td class="dir num"><b>${brl(somaL(lista,'entrada')-somaL(lista,'saida'))}</b></td><td></td></tr></tbody></table></div>`}
  <div class="barra no-print" style="margin:12px 0 0"><span style="flex:1"></span><button class="btn sm" onclick="exportarLancCsv()">Baixar planilha (CSV)</button></div></div>
  <div class="duas"><div class="card"><h3>Entradas por categoria</h3>${porCat('entrada')}</div><div class="card"><h3>Saídas por categoria</h3>${porCat('saida')}</div></div>`;
  const b=$('#bLanc'); b.oninput=()=>{ F.q=b.value; clearTimeout(b._t); b._t=setTimeout(()=>{ const p=b.selectionStart; vLanc(v).then(()=>{ const nb=$('#bLanc'); nb.focus(); nb.setSelectionRange(p,p); }); },250); };
  $('#fTipo').onchange=()=>{ F.tipo=$('#fTipo').value; vLanc(v); }; $('#fSit').onchange=()=>{ F.sit=$('#fSit').value; vLanc(v); };
}
window.baixarLancamento=async id=>{ const x=(window._lanc||[]).find(l=>l.id===id); if(!x) return;
  abrirModal(`<h3>${x.tipo==='entrada'?'Confirmar recebimento':'Confirmar pagamento'}</h3><div class="resumo">${esc(x.descricao)} · ${brl(x.valor)}</div>
  <div class="fgrid"><label class="f"><span>Data</span><input id="bxData" type="date" value="${hoje()}"></label><label class="f"><span>Forma</span><select id="bxForma">${optsDe(PAGAMENTOS,x.forma_pagamento,'Não informar')}</select></label></div>
  <div class="err" id="bxErr"></div><div class="modal-actions"><button class="btn" onclick="fecharModal()">Voltar</button><button class="btn pri" id="bxOk">Confirmar</button></div>`);
  $('#bxOk').onclick=async()=>{ try{ await api.salvarLancamento({id,situacao:'pago',data:$('#bxData').value||hoje(),forma_pagamento:$('#bxForma').value||null}); fecharModal(); toast('Lançamento baixado.'); render(); }catch(e){ $('#bxErr').textContent=e.message; } }; };
window.editarLancamento=async(id,tipoNovo)=>{
  if(!S.cats) S.cats=await api.categorias(); if(!S.resp.length) S.resp=await api.responsaveis().catch(()=>[]);
  const x=id?(window._lanc||[]).find(l=>l.id===id):{tipo:tipoNovo||'saida',data:S.mes===hoje().slice(0,7)?hoje():S.mes+'-01',situacao:'pago'};
  let tipo=x.tipo;
  abrirModal(`<h3>${id?'Editar lançamento':(tipo==='entrada'?'Nova entrada':'Nova saída')}</h3>
  ${x.nota_id?'<div class="aviso">Lançamento gerado pela nota fiscal. Para desfazê-lo, cancele a nota.</div>':''}
  <div class="seg" id="lTipo"><button type="button" data-t="entrada">Entrada</button><button type="button" data-t="saida">Saída</button></div>
  <div class="fgrid">
    <label class="f s2"><span>Descrição</span><input id="lDesc" value="${esc(x.descricao||'')}" placeholder="Ex.: Aluguel da sala"></label>
    <label class="f"><span>Valor (R$)</span><input id="lValor" inputmode="decimal" value="${x.valor?Number(x.valor).toFixed(2).replace('.',','):''}"></label>
    <label class="f"><span id="lDataR">Data</span><input id="lData" type="date" value="${x.data||hoje()}"></label>
    <label class="f"><span>Categoria</span><select id="lCat"></select></label>
    <label class="f"><span>Forma de pagamento</span><select id="lForma">${optsDe(PAGAMENTOS,x.forma_pagamento,'Não informar')}</select></label>
    <label class="f"><span>Situação</span><select id="lSit"><option value="pago">Pago / recebido</option><option value="pendente" ${x.situacao==='pendente'?'selected':''}>Pendente (a pagar / a receber)</option></select></label>
    <label class="f" id="lRespW"><span>Cliente <span class="muted">(opcional)</span></span><select id="lResp"><option value="">-</option>${S.resp.map(r=>`<option value="${r.id}" ${r.id===x.responsavel_id?'selected':''}>${esc(r.nome)}</option>`).join('')}</select></label>
    ${id?'':`<label class="f"><span>Repetir nos meses seguintes</span><select id="lRep"><option value="0">Não repetir</option>${[1,2,3,5,11,23].map(n=>`<option value="${n}">Mais ${n} ${n===1?'mês':'meses'}</option>`).join('')}</select></label>`}
    <label class="f s2"><span>Observações</span><input id="lObs" value="${esc(x.observacoes||'')}"></label>
  </div>
  <div class="err" id="lErr"></div>
  <div class="modal-actions">${id&&!x.nota_id?'<button class="btn danger" id="lDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="lOk">Salvar</button></div>`,'640px');
  const pintaTipo=()=>{ $('#lTipo').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.t===tipo));
    const cs=S.cats.filter(c=>c.tipo===tipo&&(c.ativo||c.id===x.categoria_id)); const atual=$('#lCat').value||x.categoria_id;
    $('#lCat').innerHTML=cs.map(c=>`<option value="${c.id}" ${c.id===atual?'selected':''}>${esc(c.nome)}</option>`).join('')+'<option value="">Sem categoria</option>';
    $('#lRespW').style.display=tipo==='entrada'?'':'none'; };
  if(x.nota_id) $('#lTipo').style.pointerEvents='none';
  $('#lTipo').onclick=e=>{ const b=e.target.closest('button'); if(!b) return; tipo=b.dataset.t; $('#lCat').value=''; pintaTipo(); };
  pintaTipo();
  if(id&&!x.nota_id) $('#lDel').onclick=async()=>{ if(!await confirmar('Excluir o lançamento <b>'+esc(x.descricao)+'</b>?','Excluir')){ editarLancamento(id); return; } try{ await api.excluirLancamento(id); toast('Lançamento excluído.'); render(); }catch(e){ toast(e.message); } };
  $('#lOk').onclick=async()=>{ const err=m=>$('#lErr').textContent=m;
    const valor=Number(($('#lValor').value||'').replace(/\./g,'').replace(',','.')), desc=$('#lDesc').value.trim(), data=$('#lData').value;
    if(desc.length<2) return err('Informe a descrição.'); if(!(valor>0)) return err('Informe o valor.'); if(!data) return err('Informe a data.');
    const o={tipo,descricao:desc,valor,data,categoria_id:$('#lCat').value||null,forma_pagamento:$('#lForma').value||null,situacao:$('#lSit').value,
      responsavel_id:tipo==='entrada'?($('#lResp').value||null):null,observacoes:$('#lObs').value.trim()||null};
    $('#lOk').disabled=true;
    try{ if(id) await api.salvarLancamento({id,...o});
      else { const rep=Number($('#lRep').value||0); const lista=[o];
        for(let i=1;i<=rep;i++){ const [y,m,d]=data.split('-').map(Number); const ult=new Date(y,m-1+i+1,0).getDate(); const dt=new Date(y,m-1+i,Math.min(d,ult));
          lista.push({...o,situacao:'pendente',data:dt.getFullYear()+'-'+String(dt.getMonth()+1).padStart(2,'0')+'-'+String(dt.getDate()).padStart(2,'0')}); }
        await api.inserirLancamentos(lista); }
      fecharModal(); toast('Lançamento salvo.'); render(); }
    catch(e){ err(e.message); $('#lOk').disabled=false; } };
};
window.exportarLancCsv=()=>{ const l=window._lanc||[]; const c=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const linhas=[['Data','Tipo','Descricao','Categoria','Cliente','Forma','Situacao','Valor'].map(c).join(';')]
    .concat(l.map(x=>[fdata(x.data),x.tipo==='entrada'?'Entrada':'Saida',x.descricao,x.categorias?.nome||'',x.responsaveis?.nome||'',x.forma_pagamento||'',SITU[x.situacao][x.tipo],(x.tipo==='saida'?'-':'')+Number(x.valor).toFixed(2).replace('.',',')].map(c).join(';')));
  const blob=new Blob(['\ufeff'+linhas.join('\r\n')],{type:'text/csv;charset=utf-8'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`Fluxo de caixa ${S.mes}.csv`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); };

/* ---------------- clientes (responsáveis e pacientes) ---------------- */
async function vResp(v){
  S.resp=await api.responsaveis();
  const q=S.busca.toLowerCase(), qd=dig(q);
  const lista=S.resp.filter(r=>!q||r.nome.toLowerCase().includes(q)||(qd&&(r.cpf.includes(qd)||dig(r.telefone).includes(qd)))||(r.cidade||'').toLowerCase().includes(q)||r.pacientes.some(p=>p.nome.toLowerCase().includes(q)));
  const nPac=S.resp.reduce((s,r)=>s+r.pacientes.length,0);
  v.innerHTML=`<div class="barra"><input class="busca" id="bResp" placeholder="Buscar por nome, CPF, telefone, cidade ou paciente" value="${esc(S.busca)}"><button class="btn pri" onclick="editarResponsavel()">+ Novo cliente</button></div>
  <p class="muted" style="margin:-6px 0 12px;font-size:13px">${S.resp.length} responsáve${S.resp.length===1?'l':'is'} · ${nPac} paciente${nPac===1?'':'s'}</p>
  <div class="card">${!lista.length?'<div class="vazio">Nenhum cadastro encontrado.</div>':`<div class="rolar"><table class="tabela"><thead><tr><th>Responsável</th><th>CPF</th><th>Contato</th><th>Cidade</th><th>Pacientes</th><th></th></tr></thead><tbody>
  ${lista.map(r=>`<tr><td><b>${esc(r.nome)}</b>${r.email?'<div class="muted" style="font-size:12px">'+esc(r.email)+'</div>':''}</td><td class="num">${fcpf(r.cpf)}</td>
  <td class="num">${r.telefone?(wa(r.telefone)?`<a href="${wa(r.telefone)}" target="_blank" rel="noopener" title="Abrir no WhatsApp">${ffone(r.telefone)}</a>`:ffone(r.telefone)):'<span class="muted">-</span>'}</td>
  <td>${r.cidade?esc(r.cidade)+(r.uf?'/'+esc(r.uf):''):'<span class="muted">-</span>'}</td>
  <td><div class="chips">${r.pacientes.map(p=>`<span class="chip">${esc(p.nome)}${p.data_nascimento?' · '+idade(p.data_nascimento):''}</span>`).join('')||'<span class="muted">-</span>'}</div></td>
  <td class="acoes"><button class="btn sm" onclick="editarResponsavel('${r.id}')">Abrir</button> <button class="btn sm peach" onclick="emitirNota('${r.id}')">Emitir nota</button></td></tr>`).join('')}</tbody></table></div>`}</div>`;
  const b=$('#bResp'); b.oninput=()=>{ S.busca=b.value; clearTimeout(b._t); b._t=setTimeout(()=>{ const p=b.selectionStart; vResp(v).then(()=>{ const nb=$('#bResp'); nb.focus(); nb.setSelectionRange(p,p); }); },250); };
}
const optsDe=(lista,atual,vazio)=>(vazio!=null?`<option value="">${vazio}</option>`:'')+lista.map(o=>`<option ${o===atual?'selected':''}>${esc(o)}</option>`).join('')+(atual&&!lista.includes(atual)?`<option selected>${esc(atual)}</option>`:'');
window.editarResponsavel=async(id,voltarParaEmissao)=>{
  if(!S.resp.length) S.resp=await api.responsaveis();
  const r=S.resp.find(x=>x.id===id)||{pacientes:[]};
  let pacs=r.pacientes.map(p=>({...p}));
  let nomeReceita=!!r.nome_receita;
  abrirModal(`<h3>${id?'Cliente':'Novo cliente'}</h3>
  <div class="secao">Responsável (quem paga e recebe a nota)</div>
  <div class="fgrid">
    <label class="f"><span>CPF</span><input id="rCpf" inputmode="numeric" autocomplete="off" value="${fcpf(r.cpf||'')}"></label>
    <label class="f"><span>Data de nascimento</span><input id="rNasc" type="date" value="${r.data_nascimento||''}"></label>
    <label class="f s2"><span>Nome completo <span id="rNomeInfo" class="muted"></span></span><input id="rNome" value="${esc(r.nome||'')}"></label>
  </div>
  <div class="err" id="rCpfMsg" style="margin-top:-6px"></div>
  <div class="secao">Contato</div>
  <div class="fgrid">
    <label class="f"><span>Celular / WhatsApp</span><input id="rFone" inputmode="tel" value="${ffone(r.telefone||'')}"></label>
    <label class="f"><span>Outro telefone</span><input id="rFone2" inputmode="tel" value="${ffone(r.telefone2||'')}"></label>
    <label class="f s2"><span>E-mail</span><input id="rEmail" type="email" value="${esc(r.email||'')}"></label>
  </div>
  <div class="secao">Endereço</div>
  <div class="fgrid g3">
    <label class="f"><span>CEP <span id="rCepInfo" class="muted"></span></span><input id="rCep" inputmode="numeric" value="${fcep(r.cep||'')}"></label>
    <label class="f s2"><span>Rua / avenida</span><input id="rLog" value="${esc(r.logradouro||'')}"></label>
    <label class="f"><span>Número</span><input id="rNum" value="${esc(r.numero||'')}"></label>
    <label class="f"><span>Complemento</span><input id="rCompl" value="${esc(r.complemento||'')}"></label>
    <label class="f"><span>Bairro</span><input id="rBairro" value="${esc(r.bairro||'')}"></label>
    <label class="f"><span>Cidade</span><input id="rCidade" value="${esc(r.cidade||'')}"></label>
    <label class="f"><span>UF</span><input id="rUf" maxlength="2" value="${esc(r.uf||'')}"></label>
  </div>
  <div class="secao">Outras informações</div>
  <div class="fgrid">
    <label class="f"><span>Como conheceu o consultório</span><select id="rOrigem">${optsDe(ORIGENS,r.origem,'Não informado')}</select></label>
    <label class="f s2"><span>Observações <span class="muted">(administrativas; não registre dados clínicos)</span></span><textarea id="rObs" rows="2">${esc(r.observacoes||'')}</textarea></label>
  </div>
  <div class="secao">Pacientes</div>
  <div id="rPacs"></div>
  <button class="btn sm" id="rAddPac" type="button">+ Adicionar paciente</button>
  ${id?'<div class="secao">Histórico de notas</div><div id="rHist" class="muted" style="font-size:13px">Carregando...</div>':''}
  <div class="err" id="rErr"></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="rDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="rOk">Salvar</button></div>`,'760px');
  const desenhaPacs=()=>{ $('#rPacs').innerHTML=pacs.map((p,i)=>`<div class="pac-card">
      <div class="fgrid g3">
        <label class="f s2"><span>Nome da criança</span><input data-i="${i}" data-k="nome" value="${esc(p.nome||'')}"></label>
        <label class="f"><span>Nascimento ${p.data_nascimento?'<span class="muted">· '+idade(p.data_nascimento)+'</span>':''}</span><input data-i="${i}" data-k="data_nascimento" type="date" value="${p.data_nascimento||''}"></label>
        <label class="f"><span>Sexo</span><select data-i="${i}" data-k="sexo"><option value="">-</option><option value="F" ${p.sexo==='F'?'selected':''}>Feminino</option><option value="M" ${p.sexo==='M'?'selected':''}>Masculino</option></select></label>
        <label class="f"><span>Parentesco</span><select data-i="${i}" data-k="parentesco">${optsDe(PARENTESCOS,p.parentesco,'-')}</select></label>
        <label class="f"><span>CPF da criança <span class="muted">(opcional)</span></span><input data-i="${i}" data-k="cpf" inputmode="numeric" value="${fcpf(p.cpf||'')}"></label>
        <label class="f s2"><span>Plano de saúde <span class="muted">(opcional)</span></span><input data-i="${i}" data-k="plano" value="${esc(p.plano||'')}"></label>
        <label class="f s4"><span>Observações <span class="muted">(administrativas)</span></span><input data-i="${i}" data-k="observacoes" value="${esc(p.observacoes||'')}"></label>
      </div>
      <button class="btn sm danger" data-del="${i}" type="button">Remover paciente</button></div>`).join('')||'<p class="muted" style="margin:0 0 8px;font-size:13px">Nenhum paciente cadastrado.</p>';
    $('#rPacs').querySelectorAll('[data-k]').forEach(inp=>{ inp.oninput=inp.onchange=()=>pacs[inp.dataset.i][inp.dataset.k]=inp.value; });
    $('#rPacs').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{ pacs.splice(Number(b.dataset.del),1); desenhaPacs(); }); };
  desenhaPacs();
  $('#rAddPac').onclick=()=>{ pacs.push({nome:'',data_nascimento:'',parentesco:'Filho(a)'}); desenhaPacs(); const c=$('#rPacs').lastElementChild; c.scrollIntoView({block:'nearest'}); c.querySelector('input').focus(); };
  if(id) api.notasDoResponsavel(id).then(ns=>{ const ok=ns.filter(n=>ativa(n)&&n.ambiente==='producao'); const t=ok.reduce((s,n)=>s+Number(n.valor),0);
    $('#rHist') && ($('#rHist').innerHTML=!ns.length?'Nenhuma nota emitida ainda.':`${ok.length} nota${ok.length===1?'':'s'} válida${ok.length===1?'':'s'} · ${brl(t)}<div style="margin-top:6px">${ns.slice(0,6).map(n=>`<div>${n.numero?'NFS-e '+esc(n.numero):'DPS '+n.ndps} · ${fdata(n.competencia)} · ${brl(n.valor)}${n.paciente_nome?' · '+esc(n.paciente_nome):''} ${statusPill(n)}${tagTeste(n)}</div>`).join('')}</div>`); }).catch(()=>{ $('#rHist') && ($('#rHist').textContent=''); });
  // CPF: valida, avisa duplicidade e busca o nome no Emissor Nacional
  let ultimaBusca='';
  const info=t=>{ $('#rNomeInfo').innerHTML=t||''; };
  if(nomeReceita) info('· <span class="ok-msg">conforme a Receita Federal</span>');
  const checaCpf=()=>{ const d=dig($('#rCpf').value), m=$('#rCpfMsg'); m.innerHTML=''; if(!d) return true;
    if(d.length===11) $('#rCpf').value=fcpf(d);
    if(!cpfValido(d)){ m.textContent='CPF inválido. Confira os números.'; return false; }
    const dup=S.resp.find(x=>x.cpf===d&&x.id!==id); if(dup){ m.innerHTML=`Este CPF já está cadastrado para <b>${esc(dup.nome)}</b>. <a href="#" id="rAbrirDup">Abrir o cadastro</a>`; $('#rAbrirDup').onclick=e=>{e.preventDefault();editarResponsavel(dup.id);}; return false; }
    return true; };
  const buscarNome=async()=>{ const d=dig($('#rCpf').value); if(d.length!==11||d===ultimaBusca||!checaCpf()) return; ultimaBusca=d;
    info('· <span class="prog-ins"><span class="spin"></span>buscando na Receita...</span>');
    try{ const res=await api.funcao({acao:'consultar_cpf',cpf:d}); if(dig($('#rCpf').value)!==d) return;
      $('#rNome').value=res.nome; nomeReceita=true; info('· <span class="ok-msg">conforme a Receita Federal</span>'); }
    catch(e){ if(dig($('#rCpf').value)!==d) return; info(''); $('#rCpfMsg').innerHTML=`<span style="color:var(--warn)">${esc(e.message)}</span>`; if(!$('#rNome').value) $('#rNome').focus(); } };
  $('#rCpf').oninput=()=>{ const d=dig($('#rCpf').value); if(d.length===11) buscarNome(); else { $('#rCpfMsg').innerHTML=''; } };
  $('#rCpf').onblur=checaCpf;
  $('#rNome').oninput=()=>{ if(nomeReceita){ nomeReceita=false; info(''); } };
  for(const f of ['#rFone','#rFone2']) $(f).onblur=()=>{ $(f).value=ffone($(f).value); };
  // CEP: completa o endereço (ViaCEP)
  let codIbge=r.cod_ibge||null;
  $('#rCep').oninput=async()=>{ const c=dig($('#rCep').value); if(c.length!==8) return; $('#rCep').value=fcep(c); $('#rCepInfo').innerHTML='· buscando...';
    try{ const x=await (await fetch('https://viacep.com.br/ws/'+c+'/json/')).json(); if(x.erro) throw 0;
      $('#rLog').value=x.logradouro||$('#rLog').value; $('#rBairro').value=x.bairro||$('#rBairro').value; $('#rCidade').value=x.localidade||''; $('#rUf').value=x.uf||''; codIbge=x.ibge||null;
      $('#rCepInfo').innerHTML=''; $('#rNum').focus(); }
    catch(e){ $('#rCepInfo').innerHTML='· <span style="color:var(--warn)">CEP não encontrado</span>'; } };
  if(!id) setTimeout(()=>$('#rCpf').focus(),50);
  if(id) $('#rDel').onclick=async()=>{ if(!await confirmar('Excluir <b>'+esc(r.nome)+'</b> e os pacientes dele?','Excluir')){ editarResponsavel(id); return; } try{ await api.excluirResponsavel(id); toast('Cadastro excluído.'); render(); }catch(e){ toast(e.message); } };
  $('#rOk').onclick=async()=>{ $('#rErr').textContent='';
    if(!checaCpf()||!dig($('#rCpf').value)) { $('#rErr').textContent='Informe um CPF válido. Ele é obrigatório para emitir a nota.'; return; }
    const nome=$('#rNome').value.trim(); if(nome.length<3){ $('#rErr').textContent='Informe o nome completo.'; return; }
    const lp=pacs.filter(p=>(p.nome||'').trim());
    const pcpf=lp.find(p=>p.cpf&&!cpfValido(p.cpf)); if(pcpf){ $('#rErr').textContent='O CPF de '+pcpf.nome+' está inválido.'; return; }
    const em=$('#rEmail').value.trim(); if(em&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){ $('#rErr').textContent='E-mail inválido.'; return; }
    $('#rOk').disabled=true;
    const cidadeMudou=(r.cidade||'')!==$('#rCidade').value.trim();
    try{ const novoId=await api.salvarResponsavel({id,cpf:$('#rCpf').value,nome,data_nascimento:$('#rNasc').value,telefone:dig($('#rFone').value),telefone2:dig($('#rFone2').value),email:em,
        cep:dig($('#rCep').value),logradouro:$('#rLog').value.trim(),numero:$('#rNum').value.trim(),complemento:$('#rCompl').value.trim(),bairro:$('#rBairro').value.trim(),cidade:$('#rCidade').value.trim(),uf:$('#rUf').value.trim().toUpperCase(),
        cod_ibge:(cidadeMudou&&codIbge===r.cod_ibge)?null:codIbge,origem:$('#rOrigem').value,observacoes:$('#rObs').value.trim(),nome_receita:nomeReceita},lp);
      fecharModal(); toast('Cadastro salvo.'); S.resp=await api.responsaveis();
      if(voltarParaEmissao) emitirNota(novoId); else render(); }
    catch(e){ $('#rErr').textContent=/duplicate|unique/i.test(e.message)?'Este CPF já está cadastrado.':e.message; $('#rOk').disabled=false; } };
};

/* ---------------- relatório mensal ---------------- */
async function vRelatorio(v){
  const notas=(await api.notas(S.mes+'-01',fimMes(S.mes))).filter(n=>n.status==='emitida').sort((a,b)=>Number(a.numero)-Number(b.numero));
  const ok=notas.filter(ativa), canc=notas.filter(n=>n.cancel_status==='cancelada'), total=ok.reduce((s,n)=>s+Number(n.valor),0);
  $('#topExtra').innerHTML=`<div class="periodo no-print"><button onclick="mudaMes(-1)" aria-label="Mês anterior">‹</button><span>${nomeMes(S.mes)}</span><button onclick="mudaMes(1)" aria-label="Próximo mês">›</button></div>`;
  window._rel=notas;
  v.innerHTML=`<div class="kpis" style="grid-template-columns:repeat(3,minmax(0,1fr))">
    <div class="kpi"><div class="r">Notas válidas</div><div class="v num">${ok.length}</div></div>
    <div class="kpi"><div class="r">Total do mês</div><div class="v num">${brl(total)}</div></div>
    <div class="kpi"><div class="r">Canceladas</div><div class="v num">${canc.length}</div></div></div>
  <div class="card"><div class="barra no-print"><h3 style="margin:0;flex:1">Notas de ${nomeMes(S.mes)}</h3><button class="btn" onclick="exportarCsv()">Baixar planilha (CSV)</button><button class="btn" onclick="print()">Imprimir</button></div>
  ${!notas.length?'<div class="vazio">Nenhuma nota emitida neste mês.</div>':`<div class="rolar"><table class="tabela"><thead><tr><th>Nº</th><th>Competência</th><th>Tomador</th><th>CPF</th><th>Paciente</th><th>Pagamento</th><th class="dir">Valor</th><th>Situação</th></tr></thead><tbody>
  ${notas.map(n=>`<tr><td class="num">${esc(n.numero)}${tagTeste(n)}</td><td>${fdata(n.competencia)}</td><td>${esc(n.toma_nome)}</td><td class="num">${fcpf(n.toma_doc)}</td><td>${esc(n.paciente_nome||'-')}</td><td>${esc(n.forma_pagamento||'-')}</td><td class="dir num">${brl(n.valor)}</td><td>${n.cancel_status==='cancelada'?'<span class="pill bad">Cancelada</span>':'<span class="pill ok">Válida</span>'}</td></tr>`).join('')}
  <tr><td colspan="6" class="dir"><b>Total (sem canceladas)</b></td><td class="dir num"><b>${brl(total)}</b></td><td></td></tr></tbody></table></div>`}</div>`;
}
window.exportarCsv=()=>{ const l=window._rel||[]; const c=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const linhas=[['Numero','Competencia','Tomador','CPF','Paciente','Forma de pagamento','Valor','Situacao','Chave de acesso','Ambiente'].map(c).join(';')]
    .concat(l.map(n=>[n.numero,fdata(n.competencia),n.toma_nome,fcpf(n.toma_doc),n.paciente_nome||'',n.forma_pagamento||'',Number(n.valor).toFixed(2).replace('.',','),n.cancel_status==='cancelada'?'Cancelada':'Valida',n.chave||'',n.ambiente==='restrita'?'Teste':'Producao'].map(c).join(';')));
  const blob=new Blob(['\ufeff'+linhas.join('\r\n')],{type:'text/csv;charset=utf-8'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`Notas ${S.mes}.csv`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); };
/* ---------------- configurações ---------------- */
async function vConfig(v){
  const c=S.cfg, ro=S.titular?'':'readonly';
  const [us,cats,bs]=await Promise.all([api.usuarios().catch(()=>[]),api.categorias().catch(()=>[]),api.funcao({acao:'status_busca'}).catch(()=>null)]); S.cats=cats;
  const listaCat=tipo=>cats.filter(x=>x.tipo===tipo).map(x=>`<span class="chip ${x.ativo?'':'off'}" ${S.titular?`onclick="editarCategoria('${x.id}')" style="cursor:pointer" title="Renomear ou desativar"`:''}>${esc(x.nome)}</span>`).join('');
  v.innerHTML=`${S.titular?'':'<div class="aviso">Somente a titular pode alterar as configurações.</div>'}
  <div class="card"><h3>Ambiente de emissão</h3>
    <p style="margin:0 0 12px">${c.ambiente==='producao'?'<span class="pill ok">Produção</span> As notas emitidas são <b>reais</b>, com valor fiscal.':'<span class="pill teste">Teste</span> As notas vão para a produção restrita do governo, <b>sem valor fiscal</b>.'}</p>
    ${S.titular?`<button class="btn ${c.ambiente==='producao'?'':'pri'}" onclick="mudarAmbiente('${c.ambiente==='producao'?'restrita':'producao'}')">${c.ambiente==='producao'?'Voltar para teste':'Passar para produção'}</button>`:''}</div>
  <div class="card"><h3>Dados do consultório</h3><div class="fgrid">
    <label class="f s2"><span>Razão social</span><input id="cRazao" value="${esc(c.razao_social)}" ${ro}></label>
    <label class="f"><span>CNPJ</span><input id="cCnpj" value="${esc(c.cnpj)}" ${ro}></label>
    <label class="f"><span>Inscrição municipal</span><input id="cIm" value="${esc(c.inscricao_municipal||'')}" ${ro}></label>
    <label class="f s2"><span>Endereço</span><input id="cEnd" value="${esc(c.endereco||'')}" ${ro}></label>
    <label class="f"><span>Telefone</span><input id="cFone" value="${esc(ffone(c.telefone||''))}" ${ro}></label>
    <label class="f"><span>E-mail</span><input id="cEmail" value="${esc(c.email||'')}" ${ro}></label></div>
    <p class="muted" style="font-size:12.5px;margin:0">Na nota, o governo usa os dados do CNPJ cadastrados no Emissor Nacional. Estes campos servem para o sistema e para os relatórios.</p></div>
  <div class="card"><h3>Nota fiscal</h3><div class="fgrid">
    <label class="f"><span>Código de tributação nacional</span><input id="cTrib" value="${esc(c.c_trib_nac)}" ${ro}></label>
    <label class="f"><span>% aproximado de tributos do Simples</span><input id="cPSN" inputmode="decimal" value="${Number(c.p_tot_trib_sn).toFixed(2).replace('.',',')}" ${ro}></label>
    <label class="f"><span>Valor padrão da consulta (R$)</span><input id="cValor" inputmode="decimal" value="${c.valor_padrao?Number(c.valor_padrao).toFixed(2).replace('.',','):''}" ${ro}></label>
    <label class="f"><span>Código IBGE do município</span><input id="cMun" value="${esc(c.cod_municipio)}" ${ro}></label>
    <label class="f s2"><span>Descrição padrão</span><input id="cDesc" value="${esc(c.descricao_padrao)}" ${ro}></label></div>
    <p class="muted" style="font-size:12.5px;margin:0">O código de tributação e o percentual do Simples devem ser confirmados com a contadora.</p>
    ${S.titular?'<div class="err" id="cErr"></div><button class="btn pri" id="cSalvar">Salvar</button>':''}</div>
  <div class="card"><h3>Busca do nome pelo CPF</h3>
    <p style="margin:0 0 8px">${!bs?'<span class="muted">Não consegui verificar.</span>':!bs.configurada?'<span class="pill warn">Não configurada</span> Falta instalar o certificado digital no servidor. Até lá, o nome é digitado manualmente.':bs.erro?`<span class="pill bad">Acesso recusado</span> ${esc(bs.erro)} (${fdh(bs.erro_em)}).`:`<span class="pill ok">Ativa</span> Acesso pelo certificado digital${bs.validade?', válido até '+fdata(bs.validade):''}. ${bs.ultimo_uso?'Último uso: '+fdh(bs.ultimo_uso)+'.':'Ainda não usada.'}`}</p>
    <p class="muted" style="font-size:12.5px;margin:0">Ao digitar o CPF no cadastro, o sistema consulta o Emissor Nacional (a mesma consulta do portal do governo) e preenche o nome conforme a Receita Federal.</p>
    ${S.titular&&bs?.configurada?`<div class="barra" style="margin:12px 0 0"><input id="tCpf" class="busca" style="max-width:220px" placeholder="CPF para testar" inputmode="numeric"><button class="btn" id="tBtn">Testar</button><span id="tRes" class="muted" style="font-size:13px"></span></div>`:''}</div>
  <div class="card"><h3>Categorias do fluxo de caixa</h3>
    <div class="muted" style="font-size:12.5px;margin-bottom:6px">Entradas</div><div class="chips" style="margin-bottom:12px">${listaCat('entrada')}</div>
    <div class="muted" style="font-size:12.5px;margin-bottom:6px">Saídas</div><div class="chips">${listaCat('saida')}</div>
    ${S.titular?`<div class="fgrid" style="margin-top:14px"><label class="f"><span>Nova categoria</span><input id="ncNome" placeholder="Ex.: Vacinas"></label><label class="f"><span>Tipo</span><select id="ncTipo"><option value="saida">Saída</option><option value="entrada">Entrada</option></select></label></div><div class="err" id="ncatErr"></div><button class="btn" id="ncAdd">Adicionar categoria</button><p class="muted" style="font-size:12.5px;margin:10px 0 0">Clique numa categoria para renomear ou desativar.</p>`:''}</div>
  <div class="card"><h3>Usuários com acesso</h3>
    <table class="tabela"><tbody>${us.map(u=>`<tr><td>${esc(u.nome||'')}<div class="muted" style="font-size:12px">${esc(u.email)}</div></td><td>${u.titular?'<span class="pill neu">Titular</span>':''}</td><td class="acoes">${S.titular&&!u.titular?`<button class="btn sm danger" onclick="removerUsuario('${esc(u.email)}')">Remover</button>`:''}</td></tr>`).join('')}</tbody></table>
    ${S.titular?`<div class="fgrid" style="margin-top:14px"><label class="f"><span>Nome</span><input id="uNome" placeholder="Ex.: Recepção"></label><label class="f"><span>E-mail</span><input id="uEmail" type="email"></label></div><div class="err" id="uErr"></div><button class="btn" id="uConv">Convidar</button>`:''}</div>`;
  if(!S.titular) return;
  if($('#tBtn')) $('#tBtn').onclick=async()=>{ $('#tRes').textContent='consultando...'; try{ const r=await api.funcao({acao:'consultar_cpf',cpf:$('#tCpf').value}); $('#tRes').innerHTML='<span class="ok-msg">'+esc(r.nome)+'</span>'; }catch(e){ $('#tRes').innerHTML='<span style="color:var(--bad)">'+esc(e.message)+'</span>'; } };
  $('#ncAdd').onclick=async()=>{ const nome=$('#ncNome').value.trim(); if(nome.length<2){ $('#ncatErr').textContent='Informe o nome.'; return; }
    try{ await api.salvarCategoria({tipo:$('#ncTipo').value,nome}); toast('Categoria adicionada.'); render(); }catch(e){ $('#ncatErr').textContent=/duplicate|unique/i.test(e.message)?'Já existe uma categoria com esse nome.':e.message; } };
  $('#cSalvar').onclick=async()=>{ const num=s=>{ const x=Number(String(s||'').replace(/\./g,'').replace(',','.')); return isNaN(x)?null:x; };
    const o={razao_social:$('#cRazao').value.trim(),cnpj:dig($('#cCnpj').value),inscricao_municipal:$('#cIm').value.trim()||null,endereco:$('#cEnd').value.trim()||null,telefone:dig($('#cFone').value)||null,email:$('#cEmail').value.trim()||null,
      c_trib_nac:dig($('#cTrib').value),p_tot_trib_sn:num($('#cPSN').value),valor_padrao:num($('#cValor').value),cod_municipio:dig($('#cMun').value),descricao_padrao:$('#cDesc').value.trim()};
    if(o.c_trib_nac.length!==6){ $('#cErr').textContent='O código de tributação nacional tem 6 dígitos (ex.: 040101).'; return; }
    if(o.cod_municipio.length!==7){ $('#cErr').textContent='O código IBGE do município tem 7 dígitos.'; return; }
    if(o.p_tot_trib_sn==null||o.p_tot_trib_sn<0||o.p_tot_trib_sn>100){ $('#cErr').textContent='Informe o percentual de tributos do Simples.'; return; }
    try{ await api.salvarConfig(o); toast('Configurações salvas.'); render(); }catch(e){ $('#cErr').textContent=e.message; } };
  $('#uConv').onclick=async()=>{ $('#uErr').textContent=''; try{ await api.funcao({acao:'convidar',nome:$('#uNome').value.trim(),email:$('#uEmail').value.trim(),origem:location.origin+location.pathname}); toast('Convite enviado por e-mail.'); render(); }catch(e){ $('#uErr').textContent=e.message; } };
}
window.editarCategoria=id=>{ const x=(S.cats||[]).find(c=>c.id===id); if(!x) return;
  abrirModal(`<h3>Categoria</h3><label class="f"><span>Nome</span><input id="ecNome" value="${esc(x.nome)}"></label>
  <label style="display:flex;gap:8px;align-items:center;margin:4px 0 8px"><input type="checkbox" id="ecAtivo" ${x.ativo?'checked':''}> Ativa (aparece nos novos lançamentos)</label>
  <div class="err" id="ecErr"></div><div class="modal-actions"><button class="btn" onclick="fecharModal()">Voltar</button><button class="btn pri" id="ecOk">Salvar</button></div>`);
  $('#ecOk').onclick=async()=>{ const nome=$('#ecNome').value.trim(); if(nome.length<2){ $('#ecErr').textContent='Informe o nome.'; return; }
    try{ await api.salvarCategoria({id,nome,ativo:$('#ecAtivo').checked}); fecharModal(); toast('Categoria salva.'); render(); }catch(e){ $('#ecErr').textContent=/duplicate|unique/i.test(e.message)?'Já existe uma categoria com esse nome.':e.message; } }; };
window.mudarAmbiente=amb=>{
  abrirModal(amb==='producao'?`<h3>Passar para produção</h3><div class="aviso" style="background:var(--bad-soft);color:var(--bad)">A partir daqui, <b>toda nota emitida é real</b>, vai para a Receita e para a Prefeitura de Diamantina e só pode ser desfeita por cancelamento.</div>
    <p>Faça isso só depois de conferir as notas de teste com a contadora.</p><label class="f"><span>Digite PRODUCAO para confirmar</span><input id="aConf" autocomplete="off"></label><div class="err" id="aErr"></div>
    <div class="modal-actions"><button class="btn" onclick="fecharModal()">Voltar</button><button class="btn pri" id="aOk">Passar para produção</button></div>`
  :`<h3>Voltar para teste</h3><p>As próximas notas irão para o ambiente de testes do governo, sem valor fiscal.</p><div class="err" id="aErr"></div><div class="modal-actions"><button class="btn" onclick="fecharModal()">Voltar</button><button class="btn pri" id="aOk">Confirmar</button></div>`);
  $('#aOk').onclick=async()=>{ try{ await api.funcao({acao:'ambiente',ambiente:amb,confirmacao:($('#aConf')?.value||'').trim().toUpperCase()}); fecharModal(); toast(amb==='producao'?'Emissão em produção ativada.':'Voltou para o modo de teste.'); render(); }catch(e){ $('#aErr').textContent=e.message; } };
};
window.removerUsuario=async email=>{ if(!await confirmar('Remover o acesso de <b>'+esc(email)+'</b>?','Remover')) return; try{ await api.funcao({acao:'remover_usuario',email}); toast('Acesso removido.'); render(); }catch(e){ toast(e.message); } };

/* ---------------- login e sessão ---------------- */
function definirSenha(titulo){
  abrirModal(`<h3>${titulo}</h3><label class="f"><span>Nova senha (mínimo 8 caracteres)</span><input id="nsSenha" type="password" autocomplete="new-password"></label>
  <label class="f"><span>Repita a senha</span><input id="nsSenha2" type="password" autocomplete="new-password"></label><div class="err" id="nsErr"></div>
  <div class="modal-actions"><button class="btn" onclick="fecharModal()">Depois</button><button class="btn pri" id="nsOk">Salvar senha</button></div>`);
  $('#nsOk').onclick=async()=>{ const s=$('#nsSenha').value; if(s.length<8){ $('#nsErr').textContent='Use pelo menos 8 caracteres.'; return; } if(s!==$('#nsSenha2').value){ $('#nsErr').textContent='As senhas não conferem.'; return; }
    if(DEMO){ fecharModal(); toast('Na demonstração a senha não é salva.'); return; }
    const {error}=await sb.auth.updateUser({password:s}); if(error){ $('#nsErr').textContent=error.message; return; } fecharModal(); toast('Senha salva.'); };
}
async function entrarNoApp(email){
  S.user=email; $('#userEmail').textContent=email; $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  if(DEMO){ S.titular=true; }
  else { const {data}=await sb.from('usuarios_autorizados').select('titular').ilike('email',email).maybeSingle();
    if(!data){ await sb.auth.signOut(); $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); $('#lErr').textContent='Este e-mail não tem acesso ao sistema. Peça um convite à titular.'; return; }
    S.titular=!!data.titular; }
  montarNav(); render();
}
$('#btnMenu').onclick=()=>document.body.classList.toggle('menu-aberto');
$('#menuBg').onclick=()=>document.body.classList.remove('menu-aberto');
$('#btnEmitirLado').onclick=()=>{ document.body.classList.remove('menu-aberto'); emitirNota(); };
$('#minhaSenha').onclick=()=>definirSenha('Alterar senha');
$('#logout').onclick=async()=>{ if(DEMO){ toast('Na demonstração não há login.'); return; } await sb.auth.signOut({scope:'local'}); location.reload(); };
$('#loginForm').onsubmit=async e=>{ e.preventDefault(); $('#lErr').textContent=''; $('#lBtn').disabled=true;
  const {data,error}=await sb.auth.signInWithPassword({email:$('#lEmail').value.trim(),password:$('#lSenha').value});
  $('#lBtn').disabled=false; if(error){ $('#lErr').textContent='E-mail ou senha incorretos.'; return; } entrarNoApp(data.user.email); };
$('#lEsqueci').onclick=async e=>{ e.preventDefault(); const em=$('#lEmail').value.trim(); if(!em){ $('#lErr').textContent='Digite seu e-mail acima e clique de novo.'; return; }
  await sb.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname}); $('#lErr').innerHTML='<span class="ok-msg">Se o e-mail tiver acesso, você vai receber um link para criar nova senha.</span>'; };

(async()=>{
  if(DEMO){ const f=document.createElement('div'); f.className='demo-faixa'; f.textContent='DEMONSTRAÇÃO · dados fictícios · nenhuma nota é enviada ao governo'; document.body.appendChild(f);
    entrarNoApp('consultorio@exemplo.com.br'); return; }
  const convite=/type=(invite|recovery)/.test(location.hash);
  sb.auth.onAuthStateChange((ev)=>{ if(ev==='PASSWORD_RECOVERY') setTimeout(()=>definirSenha('Crie sua nova senha'),300); });
  const {data:{session}}=await sb.auth.getSession();
  if(session){ await entrarNoApp(session.user.email); if(convite) definirSenha('Bem-vinda! Crie sua senha'); }
  else $('#login').classList.remove('hidden');
})();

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
const CAMPOS_RESP = ['data_nascimento','genero','apelido','rg','orgao_rg','estado_civil','profissao','telefone','telefones_extra','email','email2','cep','tipo_logradouro','logradouro','numero','complemento','bairro','cidade','uf','cod_ibge','endereco','ativo','origem','indicado_por','observacoes','nome_receita'];
const CAMPOS_PAC = ['data_nascimento','sexo','parentesco','cpf','plano','observacoes'];
const PARENTESCOS = ['Filho(a)','Neto(a)','Enteado(a)','Sobrinho(a)','Irmão(ã)','Sob guarda/tutela','Outro'];
const ORIGENS = ['Indicação de paciente','Indicação de médico ou profissional','Instagram','Google','Convênio/plano','Maternidade / hospital','Já era paciente','Outro'];
const fcep = v => { const d=dig(v); return d.length===8 ? d.replace(/(\d{5})(\d{3})/,'$1-$2') : (v||''); };
const wa = v => { const d=dig(v); return d.length>=10 ? 'https://wa.me/55'+d : ''; };

const S = { user:null, titular:false, view:'painel', mes:hoje().slice(0,7), cfg:null, resp:[], busca:'', cache:{} };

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
  async notasResumo(){ const {data,error}=await sb.from('notas').select('id,responsavel_id,status,cancel_status,ambiente').eq('ambiente','producao'); if(error) throw error; return data; },
  async lancamentosDoResponsavel(id){ const {data,error}=await sb.from('lancamentos').select('*').eq('responsavel_id',id); if(error) throw error; return data; },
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
    async notasResumo(){ return copia(D.notas); },
    async lancamentosDoResponsavel(id){ return copia(D.lanc.filter(x=>x.responsavel_id===id)); },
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
function montarNav(){ $('#nav').innerHTML=NAV.map(n=>`<a data-v="${n.id}" class="${S.view===n.id||(S.view==='cliente'&&n.id==='responsaveis')?'on':''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n.id]}</svg>${n.t}</a>`).join('');
  $('#nav').querySelectorAll('a').forEach(a=>a.onclick=()=>ir(a.dataset.v)); }
function ir(v){ S.view=v; document.body.classList.remove('menu-aberto'); montarNav(); render(); }
async function render(){
  $('#title').textContent=NAV.find(n=>n.id===S.view)?.t||''; $('#topExtra').innerHTML='';
  const v=$('#view'); v.innerHTML='<div class="prog"><div class="spin"></div>Carregando...</div>';
  try{ S.cfg=await api.config(); await ({painel:vPainel,notas:vNotas,lancamentos:vLanc,responsaveis:vResp,cliente:vCliente,relatorio:vRelatorio,config:vConfig})[S.view](v); }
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

/* ---------------- filtros (mesmo modelo do sistema do escritório) ---------------- */
const lsG=(k,d)=>{ try{ const v=localStorage.getItem(k); return v==null?d:v; }catch(e){ return d; } };
const lsS=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} };
const fvKey=k=>(matchMedia('(max-width:700px)').matches?'cons_fvm_':'cons_fv_')+k;
const filtVis=k=>lsG(fvKey(k), matchMedia('(max-width:700px)').matches?'0':'1')!=='0';
function caixaFiltros(k, html, n=0){ const v=filtVis(k);
  return `<div class="no-print" style="margin-bottom:10px"><button class="btn sm" onclick="togFiltros('${k}',this)" data-n="${n}">${v?'▴ Esconder filtros':'▾ Mostrar filtros'}${n?` · ${n} ativo${n>1?'s':''}`:''}</button></div><div id="fbox-${k}" class="${v?'':'hidden'}">${html}</div>`; }
window.togFiltros=(k,b)=>{ const v=!filtVis(k); lsS(fvKey(k), v?'1':'0'); document.getElementById('fbox-'+k)?.classList.toggle('hidden',!v); const n=+b.dataset.n; b.textContent=(v?'▴ Esconder filtros':'▾ Mostrar filtros')+(n?` · ${n} ativo${n>1?'s':''}`:''); };
const FILT={}, FILT0={}, PINTA={};
function defFiltro(ctx, padrao){ FILT0[ctx]=padrao; FILT[ctx]=JSON.parse(JSON.stringify(padrao)); }
function nAtivos(ctx, ignorar=['busca','ordem','preset','de','ate']){ const P=FILT0[ctx], F=FILT[ctx]; return Object.keys(P).filter(k=>!ignorar.includes(k)&&JSON.stringify(F[k])!==JSON.stringify(P[k])).length; }
let fTimer;
function fAtualizar(ctx, recarregar){ clearTimeout(fTimer); fTimer=setTimeout(async()=>{
  const abertos=[...document.querySelectorAll('details.ms')].map(d=>d.open), foco=document.activeElement, fid=foco?.dataset?.fid, pos=foco?.selectionStart;
  if(recarregar||!PINTA[ctx]) await render(); else PINTA[ctx]();
  document.querySelectorAll('details.ms').forEach((d,i)=>{ if(abertos[i]) d.open=true; });
  if(fid){ const n=document.querySelector(`[data-fid="${fid}"]`); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos); }catch(e){} } }
},200); }
window.fSet=(ctx,k,v)=>{ const F=FILT[ctx]; F[k]=v; if(k==='de'||k==='ate') F.preset='pers'; fAtualizar(ctx, ['preset','de','ate'].includes(k)); };
window.fLimpar=ctx=>{ const b=FILT[ctx].busca; FILT[ctx]=JSON.parse(JSON.stringify(FILT0[ctx])); FILT[ctx].busca=b; fAtualizar(ctx,true); };
window.msToggle=(ctx,k,v,on)=>{ const F=FILT[ctx]; F[k]=on?[...new Set([...F[k],v])]:F[k].filter(x=>x!==v); fAtualizar(ctx); };
window.msLimpar=(ctx,k)=>{ FILT[ctx][k]=[]; fAtualizar(ctx); };
function multiSel(ctx, key, rotulo, opts){ const sel=FILT[ctx][key];
  return `<details class="ms"><summary>${esc(rotulo)}${sel.length?` <b>(${sel.length})</b>`:''}</summary><div class="ms-box">
    ${opts.length>6?`<input placeholder="Filtrar..." oninput="this.parentElement.querySelectorAll('label').forEach(x=>x.style.display=x.textContent.toLowerCase().includes(this.value.toLowerCase())?'':'none')">`:''}
    ${opts.map(([v,t])=>`<label><input type="checkbox" value="${esc(v)}" ${sel.includes(v)?'checked':''} onchange="msToggle('${ctx}','${key}',this.value,this.checked)"> ${esc(t)}</label>`).join('')||'<span class="muted" style="font-size:13px">Nada para escolher.</span>'}
    ${sel.length?`<button class="btn sm" style="margin-top:6px" onclick="msLimpar('${ctx}','${key}')">Limpar</button>`:''}</div></details>`; }
function fSel(ctx, key, opts){ const F=FILT[ctx]; return `<select onchange="fSet('${ctx}','${key}',this.value)">${opts.map(([v,t])=>`<option value="${esc(v)}" ${String(F[key])===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>`; }
function fValor(ctx){ const F=FILT[ctx]; return `<span class="muted">Valor de</span><input type="number" step="0.01" min="0" data-fid="vmin-${ctx}" value="${F.vmin}" placeholder="mín." style="width:95px" onchange="fSet('${ctx}','vmin',this.value)"><span class="muted">a</span><input type="number" step="0.01" min="0" data-fid="vmax-${ctx}" value="${F.vmax}" placeholder="máx." style="width:95px" onchange="fSet('${ctx}','vmax',this.value)">`; }
const noValor=(ctx,v)=>{ const F=FILT[ctx]; return (F.vmin===''||Number(v)>=Number(F.vmin))&&(F.vmax===''||Number(v)<=Number(F.vmax)); };
const PRESETS=[['mes','Mês selecionado'],['mesant','Mês anterior'],['tri','Trimestre'],['sem','Semestre'],['ano','Ano'],['12m','Últimos 12 meses'],['tudo','Todo o período'],['pers','Personalizado']];
function periodo(ctx){ const F=FILT[ctx], m=S.mes, ini=n=>addMes(m,-n)+'-01';
  const r={mes:[m+'-01',fimMes(m)],mesant:[addMes(m,-1)+'-01',fimMes(addMes(m,-1))],tri:[ini(2),fimMes(m)],sem:[ini(5),fimMes(m)],ano:[m.slice(0,4)+'-01-01',m.slice(0,4)+'-12-31'],'12m':[ini(11),fimMes(m)],tudo:['2000-01-01','2100-12-31']}[F.preset];
  if(r) return r; return [F.de||m+'-01', F.ate||fimMes(m)]; }
const textoPeriodo=ctx=>{ const F=FILT[ctx], [de,ate]=periodo(ctx); return F.preset==='mes'?nomeMes(S.mes):F.preset==='tudo'?'todo o período':fdata(de)+' a '+fdata(ate); };
function periodoHtml(ctx){ const F=FILT[ctx], [de,ate]=periodo(ctx);
  return `${fSel(ctx,'preset',PRESETS)}<input type="date" value="${de}" onchange="fSet('${ctx}','de',this.value)" title="De"> <span class="muted">a</span> <input type="date" value="${ate}" onchange="fSet('${ctx}','ate',this.value)" title="Até">`; }
function navMes(ctx){ $('#topExtra').innerHTML=['mes','mesant','tri','sem','ano','12m'].includes(FILT[ctx].preset)?`<div class="periodo no-print"><button onclick="mudaMes(-1)" aria-label="Mês anterior">‹</button><span>${nomeMes(S.mes)}</span><button onclick="mudaMes(1)" aria-label="Próximo mês">›</button></div>`:''; }
function baixarCsv(nome, cab, linhas){ const c=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
  const t=[cab.map(c).join(';')].concat(linhas.map(l=>l.map(c).join(';')));
  const blob=new Blob(['\ufeff'+t.join('\r\n')],{type:'text/csv;charset=utf-8'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nome+'.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); }
const brlCsv=v=>Number(v||0).toFixed(2).replace('.',',');

/* ---------------- notas fiscais ---------------- */
defFiltro('notas',{preset:'mes',de:'',ate:'',sit:'todas',amb:'',clis:[],formas:[],vmin:'',vmax:'',ordem:'data_desc',busca:''});
const sitNota=n=>n.cancel_status==='cancelada'?'cancelada':n.status==='emitida'?'emitida':n.status==='erro'?'erro':'processando';
async function vNotas(v){
  const [de,ate]=periodo('notas'); S.cache.notas=await api.notas(de,ate);
  if(!S.resp.length) S.resp=await api.responsaveis().catch(()=>[]);
  PINTA.notas=()=>pintaNotas(v); pintaNotas(v);
}
function pintaNotas(v){
  const F=FILT.notas, todas=S.cache.notas||[]; navMes('notas');
  const q=F.busca.toLowerCase().trim();
  const base=todas.filter(n=>(!F.amb||n.ambiente===F.amb)&&(!F.clis.length||F.clis.includes(n.responsavel_id))&&(!F.formas.length||F.formas.includes(n.forma_pagamento||'∅'))&&noValor('notas',n.valor)
    &&(!q||[n.numero,n.toma_nome,n.paciente_nome,fcpf(n.toma_doc),n.toma_doc,n.descricao].join(' ').toLowerCase().includes(q)));
  const L=base.filter(n=>F.sit==='todas'||sitNota(n)===F.sit);
  const ord={data_desc:(a,b)=>(b.competencia+b.created_at).localeCompare(a.competencia+a.created_at),data:(a,b)=>(a.competencia+a.created_at).localeCompare(b.competencia+b.created_at),numero:(a,b)=>Number(a.numero||0)-Number(b.numero||0),valor:(a,b)=>b.valor-a.valor,cliente:(a,b)=>(a.toma_nome||'').localeCompare(b.toma_nome||'')}[F.ordem];
  L.sort(ord); window._notas=L;
  const soma=s=>base.filter(n=>sitNota(n)===s).reduce((t,n)=>t+Number(n.valor),0), qtd=s=>base.filter(n=>sitNota(n)===s).length;
  const clisOpt=[...new Map(todas.map(n=>[n.responsavel_id,n.toma_nome])).entries()].filter(([k])=>k).sort((a,b)=>(a[1]||'').localeCompare(b[1]||''));
  const seg=(val,t)=>`<button class="${F.sit===val?'on':''}" onclick="fSet('notas','sit','${val}')">${t}</button>`;
  v.innerHTML=faixaTeste()+caixaFiltros('notas',`<div class="card no-print" style="margin-bottom:14px">
    <div class="filters" style="margin-bottom:8px">${periodoHtml('notas')}${fSel('notas','amb',[['','Produção e teste'],['producao','Só notas reais (produção)'],['restrita','Só notas de teste']])}</div>
    <div class="filters" style="margin-bottom:8px">${multiSel('notas','clis','Clientes',clisOpt)}${multiSel('notas','formas','Forma de pagamento',PAGAMENTOS.map(p=>[p,p]).concat([['∅','Não informada']]))}${fValor('notas')}</div>
    <div class="filters" style="margin-bottom:0"><span class="muted">Ordenar</span>${fSel('notas','ordem',[['data_desc','Mais recentes primeiro'],['data','Mais antigas primeiro'],['numero','Nº da nota'],['valor','Maior valor'],['cliente','Cliente (A-Z)']])}
      <span class="grow"></span><button class="btn" onclick="fLimpar('notas')">Limpar filtros</button><button class="btn" onclick="exportarNotas()">Exportar planilha</button><button class="btn" onclick="window.print()">PDF / imprimir</button></div></div>`, nAtivos('notas',['busca','ordem','sit']))+`
  <div class="filters">
    <div class="seg">${seg('todas','Todas')}${seg('emitida','Emitidas')}${seg('processando','Em processamento')}${seg('erro','Recusadas')}${seg('cancelada','Canceladas')}</div>
    <input data-fid="busca-notas" class="busca-f" placeholder="Buscar nº da nota, cliente, paciente, CPF ou descrição..." value="${esc(F.busca)}" oninput="FILT.notas.busca=this.value;fAtualizar('notas')">
    <span class="grow"></span><button class="btn peach no-print" onclick="emitirNota()">+ Emitir nota</button></div>
  <div class="kpis kpis3">
    <div class="kpi"><div class="r">Notas emitidas</div><div class="v num">${brl(soma('emitida'))}</div><div class="sub">${qtd('emitida')} nota(s) · ${esc(textoPeriodo('notas'))}</div></div>
    <div class="kpi"><div class="r">Canceladas</div><div class="v num">${brl(soma('cancelada'))}</div><div class="sub">${qtd('cancelada')} nota(s)</div></div>
    <div class="kpi"><div class="r">Recusadas ou em processamento</div><div class="v num">${qtd('erro')+qtd('processando')}</div><div class="sub">${qtd('erro')} recusada(s) · ${qtd('processando')} em processamento</div></div>
  </div>
  <div class="card" style="padding:0">${tabelaNotas(L)}${L.length?`<div class="total-l"><span>Total (${L.length})</span><b class="num">${brl(L.reduce((t,n)=>t+Number(n.valor),0))}</b></div>`:''}</div>`;
}
window.exportarNotas=()=>{ const L=window._notas||[]; if(!L.length){ toast('Nenhuma nota na lista.'); return; }
  baixarCsv('Notas '+hoje(),['Numero','Competencia','Tomador','CPF','Paciente','Forma de pagamento','Valor','Situacao','Chave de acesso','Ambiente'],
    L.map(n=>[n.numero||'DPS '+n.ndps,fdata(n.competencia),n.toma_nome,fcpf(n.toma_doc),n.paciente_nome||'',n.forma_pagamento||'',brlCsv(n.valor),{emitida:'Emitida',cancelada:'Cancelada',erro:'Recusada',processando:'Em processamento'}[sitNota(n)],n.chave||'',n.ambiente==='restrita'?'Teste':'Producao'])); };

/* ---------------- lançamentos (fluxo de caixa) ---------------- */
const SITU = { pago:{entrada:'Recebido',saida:'Pago'}, pendente:{entrada:'A receber',saida:'A pagar'} };
const somaL = (l,tipo,sit) => l.filter(x=>x.tipo===tipo&&(!sit||x.situacao===sit)).reduce((s,x)=>s+Number(x.valor),0);
defFiltro('lanc',{preset:'mes',de:'',ate:'',tipo:'',sit:'',cats:[],clis:[],formas:[],origem:'',vmin:'',vmax:'',ordem:'data',busca:''});
async function vLanc(v){
  const [de,ate]=periodo('lanc');
  const [lanc,cats]=await Promise.all([api.lancamentos(de,ate),api.categorias()]); S.cats=cats; S.cache.lanc=lanc;
  if(!S.resp.length) S.resp=await api.responsaveis().catch(()=>[]);
  PINTA.lanc=()=>pintaLanc(v); pintaLanc(v);
}
function pintaLanc(v){
  const F=FILT.lanc, lanc=S.cache.lanc||[], cats=S.cats||[]; navMes('lanc');
  const q=F.busca.toLowerCase().trim(), h=hoje();
  const L=lanc.filter(x=>(!F.tipo||x.tipo===F.tipo)
    &&(!F.sit||(F.sit==='vencido'?(x.situacao==='pendente'&&x.data<h):x.situacao===F.sit))
    &&(!F.cats.length||F.cats.includes(x.categoria_id||'∅'))&&(!F.clis.length||F.clis.includes(x.responsavel_id||'∅'))&&(!F.formas.length||F.formas.includes(x.forma_pagamento||'∅'))
    &&(!F.origem||(F.origem==='nota'?!!x.nota_id:!x.nota_id))&&noValor('lanc',x.valor)
    &&(!q||[x.descricao,x.categorias?.nome,x.responsaveis?.nome,x.forma_pagamento,x.observacoes].join(' ').toLowerCase().includes(q)));
  L.sort({data:(a,b)=>a.data.localeCompare(b.data),data_desc:(a,b)=>b.data.localeCompare(a.data),valor:(a,b)=>b.valor-a.valor,desc:(a,b)=>a.descricao.localeCompare(b.descricao)}[F.ordem]);
  window._lanc=L;
  const ent=somaL(L,'entrada','pago'), sai=somaL(L,'saida','pago'), arec=somaL(L,'entrada','pendente'), apag=somaL(L,'saida','pendente');
  const venc=L.filter(x=>x.situacao==='pendente'&&x.data<h);
  const porCat=tipo=>{ const m={}; L.filter(x=>x.tipo===tipo).forEach(x=>{ const k=x.categorias?.nome||'Sem categoria'; m[k]=(m[k]||0)+Number(x.valor); });
    const arr=Object.entries(m).sort((a,b)=>b[1]-a[1]); const max=arr[0]?.[1]||1;
    return arr.length?arr.map(([k,val])=>`<div class="barcat"><div class="bc-t"><span>${esc(k)}</span><span class="num">${brl(val)}</span></div><div class="bc-b"><i class="${tipo}" style="width:${Math.max(2,val/max*100)}%"></i></div></div>`).join(''):'<div class="muted" style="font-size:13px">Nada lançado.</div>'; };
  const catsOpt=cats.slice().sort((a,b)=>a.tipo.localeCompare(b.tipo)||a.nome.localeCompare(b.nome)).map(c=>[c.id,(c.tipo==='entrada'?'↑ ':'↓ ')+c.nome]).concat([['∅','Sem categoria']]);
  const clisOpt=S.resp.map(r=>[r.id,r.nome]).concat([['∅','Sem cliente']]);
  v.innerHTML=caixaFiltros('lanc',`<div class="card no-print" style="margin-bottom:14px">
    <div class="filters" style="margin-bottom:8px">${periodoHtml('lanc')}${fSel('lanc','tipo',[['','Entradas e saídas'],['entrada','Só entradas'],['saida','Só saídas']])}${fSel('lanc','sit',[['','Qualquer situação'],['pago','Pagos / recebidos'],['pendente','Pendentes'],['vencido','Vencidos']])}</div>
    <div class="filters" style="margin-bottom:8px">${multiSel('lanc','cats','Categorias',catsOpt)}${multiSel('lanc','clis','Clientes',clisOpt)}${multiSel('lanc','formas','Forma de pagamento',PAGAMENTOS.map(p=>[p,p]).concat([['∅','Não informada']]))}
      ${fSel('lanc','origem',[['','Manuais e de notas'],['nota','Só gerados por nota fiscal'],['manual','Só lançados à mão']])}${fValor('lanc')}</div>
    <div class="filters" style="margin-bottom:0"><span class="muted">Ordenar</span>${fSel('lanc','ordem',[['data','Data (mais antigos primeiro)'],['data_desc','Mais recentes primeiro'],['valor','Maior valor'],['desc','Descrição (A-Z)']])}
      <span class="grow"></span><button class="btn" onclick="fLimpar('lanc')">Limpar filtros</button><button class="btn" onclick="exportarLancCsv()">Exportar planilha</button><button class="btn" onclick="window.print()">PDF / imprimir</button></div></div>`, nAtivos('lanc'))+`
  <div class="filters">
    <input data-fid="busca-lanc" class="busca-f" placeholder="Buscar descrição, categoria, cliente, observação..." value="${esc(F.busca)}" oninput="FILT.lanc.busca=this.value;fAtualizar('lanc')">
    <span class="grow"></span><button class="btn no-print" style="color:var(--ok)" onclick="editarLancamento(null,'entrada')">+ Entrada</button><button class="btn no-print" style="color:var(--bad)" onclick="editarLancamento(null,'saida')">+ Saída</button></div>
  <div class="kpis">
    <div class="kpi"><div class="r">Entradas recebidas</div><div class="v num" style="color:var(--ok)">${brl(ent)}</div><div class="sub">${L.filter(x=>x.tipo==='entrada'&&x.situacao==='pago').length} lançamento(s) · ${esc(textoPeriodo('lanc'))}</div></div>
    <div class="kpi"><div class="r">Saídas pagas</div><div class="v num" style="color:var(--bad)">${brl(sai)}</div><div class="sub">${L.filter(x=>x.tipo==='saida'&&x.situacao==='pago').length} lançamento(s)</div></div>
    <div class="kpi"><div class="r">Saldo realizado</div><div class="v num" style="color:${ent-sai<0?'var(--bad)':'var(--side)'}">${brl(ent-sai)}</div><div class="sub">previsto com pendentes: ${brl(ent+arec-sai-apag)}</div></div>
    <div class="kpi"><div class="r">Pendentes</div><div class="v num" style="font-size:15px;line-height:1.5"><span style="color:var(--ok)">+ ${brl(arec)}</span> a receber<br><span style="color:var(--bad)">− ${brl(apag)}</span> a pagar</div><div class="sub">${venc.length?`<span style="color:var(--bad)">${venc.length} vencido(s)</span>`:'nenhum vencido'}</div></div>
  </div>
  <div class="card" style="padding:0">${!L.length?`<div class="vazio">${lanc.length?'Nada encontrado com esses filtros.':'Nenhum lançamento em '+esc(textoPeriodo('lanc'))+'.'}</div>`:`<div class="rolar"><table class="tabela"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Forma</th><th>Situação</th><th class="dir">Valor</th><th class="no-print"></th></tr></thead><tbody>
  ${L.map(x=>`<tr><td class="num">${fdata(x.data)}</td><td>${esc(x.descricao)}${x.responsaveis?.nome?'<div class="muted" style="font-size:12px">'+esc(x.responsaveis.nome)+'</div>':''}${x.nota_id?' <span class="pill neu" title="Gerado pela nota fiscal">NFS-e</span>':''}</td>
    <td>${esc(x.categorias?.nome||'-')}</td><td>${esc(x.forma_pagamento||'-')}</td>
    <td>${x.situacao==='pago'?`<span class="pill ok">${SITU.pago[x.tipo]}</span>`:`<span class="pill warn">${SITU.pendente[x.tipo]}</span>${x.data<h?' <span class="pill bad">vencido</span>':''}`}</td>
    <td class="dir num" style="color:${x.tipo==='entrada'?'var(--ok)':'var(--bad)'}">${x.tipo==='entrada'?'+':'−'} ${brl(x.valor)}</td>
    <td class="acoes no-print">${x.situacao==='pendente'?`<button class="btn sm" onclick="baixarLancamento('${x.id}')">${x.tipo==='entrada'?'Recebi':'Paguei'}</button> `:''}<button class="btn sm" onclick="editarLancamento('${x.id}')">Editar</button></td></tr>`).join('')}
  <tr><td colspan="5"><b>Resultado dos itens listados (${L.length})</b></td><td class="dir num"><b>${brl(somaL(L,'entrada')-somaL(L,'saida'))}</b></td><td class="no-print"></td></tr></tbody></table></div>`}</div>
  <div class="duas"><div class="card"><h3>Entradas por categoria</h3>${porCat('entrada')}</div><div class="card"><h3>Saídas por categoria</h3>${porCat('saida')}</div></div>`;
}
window.baixarLancamento=async id=>{ const x=(window._lanc||[]).find(l=>l.id===id); if(!x) return;
  abrirModal(`<h3>${x.tipo==='entrada'?'Confirmar recebimento':'Confirmar pagamento'}</h3><div class="resumo">${esc(x.descricao)} · ${brl(x.valor)}</div>
  <div class="fgrid"><label class="f"><span>Data</span><input id="bxData" type="date" value="${hoje()}"></label><label class="f"><span>Forma</span><select id="bxForma">${optsDe(PAGAMENTOS,x.forma_pagamento,'Não informar')}</select></label></div>
  <div class="err" id="bxErr"></div><div class="modal-actions"><button class="btn" onclick="fecharModal()">Voltar</button><button class="btn pri" id="bxOk">Confirmar</button></div>`);
  $('#bxOk').onclick=async()=>{ try{ await api.salvarLancamento({id,situacao:'pago',data:$('#bxData').value||hoje(),forma_pagamento:$('#bxForma').value||null}); fecharModal(); toast('Lançamento baixado.'); render(); }catch(e){ $('#bxErr').textContent=e.message; } }; };
window.editarLancamento=async(id,tipoNovo,respId)=>{
  if(!S.cats) S.cats=await api.categorias(); if(!S.resp.length) S.resp=await api.responsaveis().catch(()=>[]);
  const x=id?(window._lanc||[]).find(l=>l.id===id):{tipo:tipoNovo||'saida',data:S.view==='cliente'||S.mes===hoje().slice(0,7)?hoje():S.mes+'-01',situacao:'pago',responsavel_id:respId||null,categoria_id:respId?(S.cats.find(c=>c.tipo==='entrada'&&c.nome==='Consultas')||{}).id:null};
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
const ESTADOS_CIVIS = ['solteiro(a)','casado(a)','divorciado(a)','viúvo(a)','separado(a) judicialmente','em união estável'];
const TIPOS_LOG = ['Rua','Avenida','Travessa','Praça','Alameda','Rodovia','Estrada','Beco','Largo','Viela','Vila','Conjunto','Quadra','Loteamento','Distrito','Sítio','Fazenda','Chácara','Comunidade','Povoado'];
const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const telsExtra = c => Array.isArray(c?.telefones_extra) ? c.telefones_extra.filter(t=>t&&t.tel) : (c?.telefone2?[{tel:c.telefone2,desc:''}]:[]);
const montarEndereco = c => { const l=[c.tipo_logradouro,c.logradouro].filter(Boolean).join(' '); if(!l) return '';
  return [l, c.numero||'s/n', c.complemento, c.bairro?'bairro '+c.bairro:'', [c.cidade,c.uf].filter(Boolean).join('/'), c.cep?'CEP '+fcep(c.cep):''].filter(Boolean).join(', '); };
const ativoCli = r => r.ativo!==false;
defFiltro('cli',{busca:'',ativo:'1',cidades:[],notas:'',cad:'',aniv:'',origens:[],idade:'',plano:'',incompleto:'',receita:'',ordem:'nome'});
const idadeAnos=n=>{ if(!n) return null; const d=new Date(n+'T12:00'), h=new Date(); let a=h.getFullYear()-d.getFullYear(); if(h.getMonth()<d.getMonth()||(h.getMonth()===d.getMonth()&&h.getDate()<d.getDate())) a--; return a; };
async function vResp(v){
  const [resp,notas]=await Promise.all([api.responsaveis(),api.notasResumo().catch(()=>[])]); S.resp=resp;
  const nN={}; notas.filter(ativa).forEach(n=>{ nN[n.responsavel_id]=(nN[n.responsavel_id]||0)+1; });
  S.cache.cli={resp,nN}; PINTA.cli=()=>pintaCli(v); pintaCli(v);
}
function pintaCli(v){
  const F=FILT.cli, {resp,nN}=S.cache.cli, h=hoje(), md=s=>s?s.slice(5,10):'';
  const cidades=[...new Set(resp.map(r=>r.cidade).filter(Boolean))].sort((a,b)=>a.localeCompare(b)).map(c=>[c,c]).concat([['∅','Sem cidade']]);
  const b=F.busca.toLowerCase().trim(), bd=dig(b);
  const faixa={bebe:[0,1],pre:[2,5],escolar:[6,11],adol:[12,17]}[F.idade];
  let C=resp.filter(r=>F.ativo===''||String(ativoCli(r)?1:0)===F.ativo);
  if(F.cidades.length) C=C.filter(r=>F.cidades.includes(r.cidade||'∅'));
  if(F.origens.length) C=C.filter(r=>F.origens.includes(r.origem||'∅'));
  if(F.notas==='com') C=C.filter(r=>nN[r.id]); else if(F.notas==='sem') C=C.filter(r=>!nN[r.id]);
  if(F.cad){ const lim=new Date(Date.now()-Number(F.cad)*864e5).toISOString().slice(0,10); C=C.filter(r=>(r.criado_em||'').slice(0,10)>=lim); }
  if(F.aniv==='mes') C=C.filter(r=>r.pacientes.some(p=>p.data_nascimento&&p.data_nascimento.slice(5,7)===h.slice(5,7)));
  else if(F.aniv==='prox'){ const dias=[...Array(16)].map((_,i)=>new Date(Date.now()+i*864e5).toISOString().slice(5,10)); C=C.filter(r=>r.pacientes.some(p=>dias.includes(md(p.data_nascimento)))); }
  else if(F.aniv==='resp') C=C.filter(r=>r.data_nascimento&&r.data_nascimento.slice(5,7)===h.slice(5,7));
  if(faixa) C=C.filter(r=>r.pacientes.some(p=>{ const a=idadeAnos(p.data_nascimento); return a!=null&&a>=faixa[0]&&a<=faixa[1]; }));
  else if(F.idade==='maior') C=C.filter(r=>r.pacientes.some(p=>(idadeAnos(p.data_nascimento)??0)>=18));
  if(F.plano==='com') C=C.filter(r=>r.pacientes.some(p=>p.plano)); else if(F.plano==='sem') C=C.filter(r=>r.pacientes.length&&!r.pacientes.some(p=>p.plano));
  if(F.incompleto==='tel') C=C.filter(r=>!r.telefone); else if(F.incompleto==='end') C=C.filter(r=>!r.logradouro&&!r.endereco); else if(F.incompleto==='email') C=C.filter(r=>!r.email); else if(F.incompleto==='pac') C=C.filter(r=>!r.pacientes.length); else if(F.incompleto==='nasc') C=C.filter(r=>r.pacientes.some(p=>!p.data_nascimento));
  if(F.receita==='sim') C=C.filter(r=>r.nome_receita); else if(F.receita==='nao') C=C.filter(r=>!r.nome_receita);
  if(b) C=C.filter(r=>[r.nome,r.apelido,r.email,r.email2,r.cidade,r.bairro,r.profissao,...r.pacientes.map(p=>p.nome+' '+(p.plano||''))].join(' ').toLowerCase().includes(b)||(bd&&(r.cpf.includes(bd)||[r.telefone,...telsExtra(r).map(t=>t.tel)].map(dig).join(' ').includes(bd))));
  C.sort(F.ordem==='recentes'?(a,b)=>(b.criado_em||'').localeCompare(a.criado_em||''):F.ordem==='notas'?(a,b)=>(nN[b.id]||0)-(nN[a.id]||0):(a,b)=>a.nome.localeCompare(b.nome));
  window._cli=C; window._cliN=nN;
  v.innerHTML=`<div class="filters">
    <input data-fid="busca-cli" class="busca-f" placeholder="Buscar por nome, apelido, CPF, telefone, e-mail, cidade ou paciente..." value="${esc(F.busca)}" oninput="FILT.cli.busca=this.value;fAtualizar('cli')">
    <span class="grow"></span><span class="muted">${C.length} cliente(s)</span>
    <button class="btn no-print" onclick="exportarClientes('csv')">Exportar planilha</button><button class="btn no-print" onclick="exportarClientes('pdf')">PDF / imprimir</button><button class="btn pri no-print" onclick="editarResponsavel()">+ Novo cliente</button></div>
  ${caixaFiltros('cli',`<div class="card no-print" style="margin-bottom:14px">
    <div class="filters" style="margin-bottom:8px">
      ${fSel('cli','ativo',[['1','Ativos'],['0','Inativos'],['','Ativos e inativos']])}
      ${multiSel('cli','cidades','Cidades',cidades)}
      ${multiSel('cli','origens','Como chegou',ORIGENS.map(o=>[o,o]).concat([['∅','Não informado']]))}
      ${fSel('cli','notas',[['','Com ou sem notas'],['com','Com notas emitidas'],['sem','Sem notas']])}
      ${fSel('cli','cad',[['','Cadastrados em qualquer data'],['30','Cadastrados nos últimos 30 dias'],['90','Nos últimos 90 dias'],['365','No último ano']])}
    </div>
    <div class="filters" style="margin-bottom:8px">
      ${fSel('cli','aniv',[['','Aniversário: todos'],['mes','Pacientes aniversariantes do mês'],['prox','Pacientes: aniversário nos próximos 15 dias'],['resp','Responsáveis aniversariantes do mês']])}
      ${fSel('cli','idade',[['','Idade do paciente: todas'],['bebe','Bebês (0 a 1 ano)'],['pre','Pré-escolares (2 a 5)'],['escolar','Escolares (6 a 11)'],['adol','Adolescentes (12 a 17)'],['maior','18 anos ou mais']])}
      ${fSel('cli','plano',[['','Com ou sem plano de saúde'],['com','Paciente com plano'],['sem','Pacientes sem plano']])}
      ${fSel('cli','incompleto',[['','Cadastro: todos'],['tel','Sem telefone'],['email','Sem e-mail'],['end','Sem endereço'],['pac','Sem paciente'],['nasc','Paciente sem nascimento']])}
      ${fSel('cli','receita',[['','Nome: todos'],['sim','Nome conferido na Receita'],['nao','Nome não conferido']])}
    </div>
    <div class="filters" style="margin-bottom:0"><span class="muted">Ordenar</span>${fSel('cli','ordem',[['nome','Nome (A-Z)'],['recentes','Cadastro mais recente'],['notas','Mais notas']])}
      <span class="grow"></span><button class="btn" onclick="fLimpar('cli')">Limpar filtros</button></div></div>`, nAtivos('cli',['busca','ordem']))}
  <div class="card" style="padding:0"><div class="rolar"><table class="tabela"><thead><tr><th>Cliente</th><th>CPF</th><th>Contato</th><th>Cidade</th><th>Pacientes</th><th class="dir">Notas</th></tr></thead><tbody>
  ${C.map(r=>`<tr style="cursor:pointer" onclick="abrirCliente('${r.id}')"><td><b>${esc(r.nome)}</b>${r.apelido?' <span class="muted">('+esc(r.apelido)+')</span>':''}${ativoCli(r)?'':' <span class="pill neu">inativo</span>'}</td>
      <td class="num">${fcpf(r.cpf)}</td>
      <td>${r.telefone?'<b>'+ffone(r.telefone)+'</b>':''}${telsExtra(r).length?` <span class="muted" title="${esc(telsExtra(r).map(t=>ffone(t.tel)+(t.desc?' ('+t.desc+')':'')).join(', '))}">+${telsExtra(r).length}</span>`:''}${r.email?'<br><span class="muted" style="font-size:12px">'+esc(r.email)+'</span>':''}</td>
      <td>${esc(r.cidade||'')}${r.uf?'/'+esc(r.uf):''}</td>
      <td><div class="chips">${r.pacientes.map(p=>`<span class="chip">${esc(p.nome)}${p.data_nascimento?' · '+idade(p.data_nascimento):''}</span>`).join('')||'<span class="muted">-</span>'}</div></td>
      <td class="dir num">${nN[r.id]||''}</td></tr>`).join('')||'<tr><td colspan="6" class="vazio">Nenhum cliente com esses filtros.</td></tr>'}</tbody></table></div></div>`;
}
// exportação da lista de clientes: escolhe as colunas, baixa planilha ou imprime
function colunasCliente(){ const nN=window._cliN||{};
  return [['nome','Nome',r=>r.nome],['apelido','Apelido',r=>r.apelido||''],['cpf','CPF',r=>fcpf(r.cpf)],['nasc','Nascimento',r=>fdata(r.data_nascimento)],['rg','RG',r=>[r.rg,r.orgao_rg].filter(Boolean).join(' ')],
    ['ec','Estado civil',r=>r.estado_civil||''],['prof','Profissão',r=>r.profissao||''],['tel','Telefones',r=>[ffone(r.telefone||''),...telsExtra(r).map(t=>ffone(t.tel)+(t.desc?' ('+t.desc+')':''))].filter(Boolean).join(', ')],
    ['email','E-mail',r=>[r.email,r.email2].filter(Boolean).join(', ')],['end','Endereço',r=>montarEndereco(r)||r.endereco||''],['cid','Cidade/UF',r=>[r.cidade,r.uf].filter(Boolean).join('/')],
    ['pacs','Pacientes',r=>r.pacientes.map(p=>p.nome+(p.data_nascimento?' ('+fdata(p.data_nascimento)+')':'')).join('; ')],['notas','Notas emitidas',r=>nN[r.id]||0],
    ['origem','Como chegou',r=>[r.origem,r.indicado_por].filter(Boolean).join(': ')],['sit','Situação',r=>ativoCli(r)?'Ativo':'Inativo'],['cad','Cadastrado em',r=>fdata((r.criado_em||'').slice(0,10))],['obs','Observações',r=>r.observacoes||'']]; }
const PRESETS_CLI=[['contato','Contatos',['nome','tel','email','cid']],['cadastro','Dados cadastrais',['nome','cpf','nasc','rg','end']],['pacientes','Pacientes',['nome','tel','pacs']],['notas','Notas',['nome','cpf','notas']]];
window.exportarClientes=(modo)=>{ const itens=window._cli||[]; if(!itens.length){ toast('Nenhum cliente na lista.'); return; }
  const cols=colunasCliente(); let selc=(()=>{ try{ return (localStorage.getItem('cons_cli_cols')||'nome,cpf,tel,cid,pacs').split(','); }catch(e){ return ['nome','cpf','tel','cid','pacs']; } })();
  abrirModal(`<h3>${modo==='pdf'?'Imprimir / PDF':'Exportar planilha'} · ${itens.length} cliente(s)</h3>
  <div class="barra" style="margin-bottom:8px"><span class="muted">Modelos:</span>${PRESETS_CLI.map(([k,t])=>`<button class="btn sm" type="button" data-cp="${k}">${t}</button>`).join('')}<button class="btn sm" type="button" data-cp="*">Todas</button></div>
  <div id="cpBox" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 12px">${cols.map(([k,t])=>`<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" value="${k}" ${selc.includes(k)?'checked':''}> ${esc(t)}</label>`).join('')}</div>
  <div class="err" id="cpErr"></div><div class="modal-actions"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="cpOk">${modo==='pdf'?'Gerar PDF / imprimir':'Baixar planilha'}</button></div>`,'640px');
  document.querySelectorAll('[data-cp]').forEach(b=>b.onclick=()=>{ const p=b.dataset.cp==='*'?null:PRESETS_CLI.find(x=>x[0]===b.dataset.cp)[2]; document.querySelectorAll('#cpBox input').forEach(i=>i.checked=!p||p.includes(i.value)); });
  $('#cpOk').onclick=()=>{ const ks=[...document.querySelectorAll('#cpBox input:checked')].map(i=>i.value); if(!ks.length){ $('#cpErr').textContent='Escolha ao menos uma coluna.'; return; }
    try{ localStorage.setItem('cons_cli_cols',ks.join(',')); }catch(e){}
    const usa=cols.filter(c=>ks.includes(c[0])); fecharModal();
    if(modo!=='pdf'){ const c=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
      const linhas=[usa.map(u=>c(u[1])).join(';')].concat(itens.map(r=>usa.map(u=>c(u[2](r))).join(';')));
      const blob=new Blob(['\ufeff'+linhas.join('\r\n')],{type:'text/csv;charset=utf-8'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`Clientes ${hoje()}.csv`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),2000); return; }
    const html=`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Clientes ${hoje()}</title><style>@page{size:A4 ${usa.length>5?'landscape':'portrait'};margin:12mm}body{font-family:system-ui,sans-serif;font-size:${usa.length>6?'9':'10.5'}pt;color:#1d2233}h1{font-size:14pt;color:#2E3F75;margin:0 0 2px}.sub{font-size:8.5pt;color:#666;margin-bottom:10px}table{width:100%;border-collapse:collapse}th{background:#eaedf8;color:#2E3F75;text-align:left;font-size:8pt;text-transform:uppercase;padding:5px 6px}td{padding:4px 6px;border-bottom:1px solid #e2e5ee;vertical-align:top}td:first-child{font-weight:600}footer{margin-top:8px;font-size:8pt;color:#888}</style></head><body>
      <h1>Clientes · Dra. Dalila Soares · Pediatria</h1><div class="sub">${itens.length} cliente(s) · gerado em ${new Date().toLocaleString('pt-BR')}</div>
      <table><thead><tr>${usa.map(u=>`<th>${esc(u[1])}</th>`).join('')}</tr></thead><tbody>${itens.map(r=>`<tr>${usa.map(u=>`<td>${esc(String(u[2](r)??''))}</td>`).join('')}</tr>`).join('')}</tbody></table>
      <footer>Documento de uso interno com dados pessoais (LGPD).</footer></body></html>`;
    const fr=document.createElement('iframe'); fr.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(fr);
    fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close(); setTimeout(()=>{ fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(()=>fr.remove(),60000); },200); };
};
/* ficha do cliente */
window.abrirCliente=id=>{ S.cliAtual=id; S.view='cliente'; montarNav(); render(); window.scrollTo(0,0); };
async function vCliente(v){
  const [resp,ns,ls]=await Promise.all([api.responsaveis(),api.notasDoResponsavel(S.cliAtual),api.lancamentosDoResponsavel(S.cliAtual).catch(()=>[])]); S.resp=resp;
  const r=resp.find(x=>x.id===S.cliAtual); if(!r){ ir('responsaveis'); return; }
  $('#title').textContent='Cliente';
  const campo=(rot,val)=>val?`<div class="campo"><span>${rot}</span><div>${val}</div></div>`:'';
  const valid=ns.filter(n=>ativa(n)&&n.ambiente==='producao'), soma=a=>a.reduce((s,x)=>s+Number(x.valor),0);
  v.innerHTML=`<div class="barra"><button class="btn" onclick="ir('responsaveis')">‹ Clientes</button><span style="flex:1"></span>
    <button class="btn" onclick="editarResponsavel('${r.id}')">Editar cadastro</button><button class="btn" onclick="editarLancamento(null,'entrada','${r.id}')">Lançar recebimento</button><button class="btn peach" onclick="emitirNota('${r.id}')">Emitir nota</button></div>
  <div class="duas">
    <div class="card"><div style="font-size:21px;font-weight:600;color:var(--side);line-height:1.25;margin-bottom:12px">${esc(r.nome)}${r.apelido?` <span class="muted" style="font-size:15px;font-weight:400">(${esc(r.apelido)})</span>`:''}${ativoCli(r)?'':' <span class="pill neu">inativo</span>'}</div>
      <h3>Cadastro</h3>
      ${campo('CPF',fcpf(r.cpf)+(r.nome_receita?' <span class="pill ok" title="Nome conferido na Receita Federal">Receita</span>':''))}${campo('Nascimento',r.data_nascimento?fdata(r.data_nascimento)+' · '+idade(r.data_nascimento):'')}
      ${campo('RG',esc([r.rg,r.orgao_rg].filter(Boolean).join(' · ')))}${campo('Estado civil',esc(r.estado_civil||''))}${campo('Profissão',esc(r.profissao||''))}
      ${campo(telsExtra(r).length?'Telefones':'Telefone',[r.telefone?`<b>${ffone(r.telefone)}</b>${wa(r.telefone)?` <a href="${wa(r.telefone)}" target="_blank" rel="noopener">WhatsApp</a>`:''}`:'',...telsExtra(r).map(t=>esc(ffone(t.tel))+(t.desc?' <span class="muted">('+esc(t.desc)+')</span>':''))].filter(Boolean).join('<br>'))}
      ${campo('E-mail',esc(r.email||''))}${campo('E-mail secundário',esc(r.email2||''))}${campo('Endereço',esc(montarEndereco(r)||r.endereco||''))}
      ${campo('Como chegou',esc([r.origem,r.indicado_por].filter(Boolean).join(': ')))}${campo('Observações',esc(r.observacoes||''))}${campo('Cadastrado em',fdata((r.criado_em||'').slice(0,10)))}</div>
    <div>
      <div class="card"><h3>Pacientes (${r.pacientes.length})</h3>${r.pacientes.map(p=>`<div class="item-lista"><div style="flex:1"><b>${esc(p.nome)}</b>${p.sexo?' <span class="muted">'+(p.sexo==='F'?'♀':'♂')+'</span>':''}<div class="muted" style="font-size:12.5px">${[p.data_nascimento?fdata(p.data_nascimento)+' · '+idade(p.data_nascimento):'',p.parentesco,p.plano?'plano: '+p.plano:'',p.cpf?'CPF '+fcpf(p.cpf):''].filter(Boolean).map(esc).join(' · ')}</div>${p.observacoes?'<div class="muted" style="font-size:12.5px">'+esc(p.observacoes)+'</div>':''}</div></div>`).join('')||'<div class="vazio" style="padding:14px">Nenhum paciente cadastrado.</div>'}</div>
      <div class="card"><h3>Financeiro do cliente</h3><div class="kpis kpis3" style="margin:0">
        <div class="kpi"><div class="r">Recebido</div><div class="v num" style="font-size:19px;color:var(--ok)">${brl(soma(ls.filter(l=>l.tipo==='entrada'&&l.situacao==='pago')))}</div></div>
        <div class="kpi"><div class="r">A receber</div><div class="v num" style="font-size:19px">${brl(soma(ls.filter(l=>l.tipo==='entrada'&&l.situacao==='pendente')))}</div></div>
        <div class="kpi"><div class="r">Notas válidas</div><div class="v num" style="font-size:19px">${valid.length} · ${brl(soma(valid))}</div></div></div></div>
      <div class="card"><h3>Notas fiscais</h3>${ns.map(n=>`<div class="item-lista"><div style="flex:1">${n.numero?'<b>NFS-e '+esc(n.numero)+'</b>':'<span class="muted">DPS '+n.ndps+'</span>'}${tagTeste(n)} · ${fdata(n.competencia)}${n.paciente_nome?' · '+esc(n.paciente_nome):''}</div><span class="num">${brl(n.valor)}</span> ${statusPill(n)}</div>`).join('')||'<div class="vazio" style="padding:14px">Nenhuma nota.</div>'}</div>
    </div></div>`;
}
const optsDe=(lista,atual,vazio)=>(vazio!=null?`<option value="">${vazio}</option>`:'')+lista.map(o=>`<option ${o===atual?'selected':''}>${esc(o)}</option>`).join('')+(atual&&!lista.includes(atual)?`<option selected>${esc(atual)}</option>`:'');
window.editarResponsavel=async(id,voltarParaEmissao)=>{
  if(!S.resp.length) S.resp=await api.responsaveis();
  const r=S.resp.find(x=>x.id===id)||{pacientes:[],ativo:true};
  let pacs=r.pacientes.map(p=>({...p}));
  let nomeReceita=!!r.nome_receita;
  abrirModal(`<h3>${id?'Editar cliente':'Novo cliente'}</h3>
  <div class="secao">Responsável (quem paga e recebe a nota)</div>
  <div class="fgrid g3">
    <label class="f"><span>CPF</span><input id="rCpf" inputmode="numeric" autocomplete="off" value="${fcpf(r.cpf||'')}"></label>
    <div class="s3" id="rCpfMsg" style="align-self:end;margin-bottom:14px;font-size:13px"></div>
    <label class="f s3"><span>Nome completo <span id="rNomeInfo" class="muted"></span></span><input id="rNome" value="${esc(r.nome||'')}" style="font-weight:600;font-size:15px"></label>
    <label class="f"><span>Gênero</span><select id="rGen"><option value="">-</option><option value="F" ${r.genero==='F'?'selected':''}>Feminino</option><option value="M" ${r.genero==='M'?'selected':''}>Masculino</option></select></label>
    <label class="f"><span>Apelido / como é conhecido</span><input id="rApel" value="${esc(r.apelido||'')}"></label>
    <label class="f"><span>Nascimento</span><input id="rNasc" type="date" value="${r.data_nascimento||''}"></label>
    <label class="f"><span>RG</span><input id="rRg" value="${esc(r.rg||'')}"></label>
    <label class="f"><span>Órgão expedidor</span><input id="rOrg" value="${esc(r.orgao_rg||'')}" placeholder="PCMG"></label>
    <label class="f"><span>Estado civil</span><select id="rEc">${optsDe(ESTADOS_CIVIS,r.estado_civil,'-')}</select></label>
    <label class="f s2"><span>Profissão</span><input id="rProf" value="${esc(r.profissao||'')}"></label>
  </div>
  <div class="secao">Contato</div>
  <div class="fgrid g3">
    <label class="f"><span>Celular / WhatsApp</span><input id="rFone" inputmode="tel" value="${ffone(r.telefone||'')}" style="font-weight:600"></label>
    <label class="f s2"><span>E-mail</span><input id="rEmail" type="email" value="${esc(r.email||'')}"></label>
    <label style="display:flex;gap:8px;align-items:center;align-self:end;margin-bottom:14px"><input type="checkbox" id="rAtivo" ${ativoCli(r)?'checked':''}> Cliente ativo</label>
    <div class="s4" style="margin:-4px 0 12px"><div id="rTels" style="display:grid;gap:6px"></div><button type="button" class="btn sm" id="rTelMais" style="margin-top:6px">+ outro telefone</button></div>
    <label class="f"></label><label class="f s2"><span>E-mail secundário</span><input id="rEmail2" type="email" value="${esc(r.email2||'')}"></label>
  </div>
  <div class="secao">Endereço <span id="rCepInfo" class="muted" style="text-transform:none;letter-spacing:0;font-weight:400;margin-left:6px">Digite o CEP para preencher o endereço.</span></div>
  <div class="fgrid g3">
    <label class="f"><span>CEP</span><input id="rCep" inputmode="numeric" value="${fcep(r.cep||'')}" placeholder="00000-000"></label>
    <label class="f"><span>Tipo de logradouro</span><select id="rTipoLog">${optsDe(TIPOS_LOG,r.tipo_logradouro,'-')}</select></label>
    <label class="f s2"><span>Logradouro</span><input id="rLog" value="${esc(r.logradouro||'')}"></label>
    <label class="f"><span>Número</span><input id="rNum" value="${esc(r.numero||'')}" placeholder="s/n se não houver"></label>
    <label class="f"><span>Complemento</span><input id="rCompl" value="${esc(r.complemento||'')}" placeholder="Apto, casa..."></label>
    <label class="f"><span>Bairro</span><input id="rBairro" value="${esc(r.bairro||'')}"></label>
    <label class="f"><span>Cidade</span><input id="rCidade" value="${esc(r.cidade||'')}"></label>
    <label class="f"><span>UF</span><select id="rUf">${optsDe(UFS,r.uf,'-')}</select></label>
    <div class="s3 muted" id="rEndPrev" style="font-size:12.5px;align-self:end;margin-bottom:14px"></div>
  </div>
  <div class="secao">Atendimento</div>
  <div class="fgrid g3">
    <label class="f"><span>Como chegou ao consultório</span><select id="rOrigem">${optsDe(ORIGENS,r.origem,'-')}</select></label>
    <label class="f"><span>Indicado por / detalhe</span><input id="rIndic" value="${esc(r.indicado_por||'')}"></label>
    <label class="f s4"><span>Observações <span class="muted">(administrativas; não registre dados clínicos)</span></span><textarea id="rObs" rows="2">${esc(r.observacoes||'')}</textarea></label>
  </div>
  <div class="secao">Pacientes</div>
  <div id="rPacs"></div>
  <button class="btn sm" id="rAddPac" type="button">+ Adicionar paciente</button>
  <div class="err" id="rErr"></div>
  <div class="modal-actions">${id?'<button class="btn danger" id="rDel" style="margin-right:auto">Excluir</button>':''}<button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn pri" id="rOk">Salvar</button></div>`,'860px');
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
  // outros telefones, com descrição (recado, trabalho, avó...)
  const addTel=(t={})=>{ const d=document.createElement('div'); d.className='rTelX'; d.style.cssText='display:flex;gap:8px';
    d.innerHTML=`<input class="rTelN filtro" placeholder="Outro telefone" value="${esc(ffone(t.tel||''))}" style="width:190px"><input class="rTelD filtro" placeholder="Descrição (ex.: pai, recado, trabalho)" value="${esc(t.desc||'')}" style="flex:1;max-width:380px"><button type="button" class="btn sm" title="Remover">✕</button>`;
    d.querySelector('.rTelN').onblur=e=>{ e.target.value=ffone(e.target.value); }; d.querySelector('button').onclick=()=>d.remove(); $('#rTels').appendChild(d); return d; };
  telsExtra(r).forEach(addTel);
  $('#rTelMais').onclick=()=>addTel().querySelector('.rTelN').focus();
  // endereço: CEP preenche (ViaCEP) e mostra como fica
  let codIbge=r.cod_ibge||null;
  const lerEnd=()=>({cep:dig($('#rCep').value),tipo_logradouro:$('#rTipoLog').value,logradouro:$('#rLog').value.trim(),numero:$('#rNum').value.trim(),complemento:$('#rCompl').value.trim(),bairro:$('#rBairro').value.trim(),cidade:$('#rCidade').value.trim(),uf:$('#rUf').value});
  const prev=()=>{ $('#rEndPrev').textContent='Endereço completo: '+(montarEndereco(lerEnd())||'-'); };
  ['rTipoLog','rLog','rNum','rCompl','rBairro','rCidade','rUf','rCep'].forEach(i=>{ $('#'+i).addEventListener('input',prev); $('#'+i).addEventListener('change',prev); });
  const buscaCep=async()=>{ const c=dig($('#rCep').value); if(c.length!==8) return; $('#rCep').value=fcep(c); $('#rCepInfo').textContent='Buscando CEP...';
    try{ const x=await (await fetch('https://viacep.com.br/ws/'+c+'/json/')).json(); if(x.erro){ $('#rCepInfo').textContent='CEP não encontrado. Preencha à mão.'; return; }
      let log=x.logradouro||'', tipo=''; const m=TIPOS_LOG.find(t=>log.toLowerCase().startsWith(t.toLowerCase()+' ')); if(m){ tipo=m; log=log.slice(m.length+1); }
      if(tipo) $('#rTipoLog').value=tipo; if(log) $('#rLog').value=log; if(x.bairro) $('#rBairro').value=x.bairro; if(x.localidade) $('#rCidade').value=x.localidade; if(x.uf) $('#rUf').value=x.uf; codIbge=x.ibge||null;
      $('#rCepInfo').textContent=log?'Endereço preenchido. Informe o número.':'CEP geral da cidade: informe logradouro e bairro.'; prev(); $(log?'#rNum':'#rLog').focus(); }
    catch(e){ $('#rCepInfo').textContent='Não foi possível consultar o CEP. Preencha à mão.'; } };
  $('#rCep').addEventListener('input',()=>{ if(dig($('#rCep').value).length===8) buscaCep(); });
  prev();
  // CPF primeiro: confere os dígitos, avisa duplicidade e busca o nome na Receita (Emissor Nacional)
  let ultimaBusca='';
  const info=t=>{ $('#rNomeInfo').innerHTML=t||''; };
  if(nomeReceita) info('· <span class="ok-msg">conforme a Receita Federal</span>');
  const msg=h=>{ $('#rCpfMsg').innerHTML=h||''; };
  const checaCpf=final=>{ const d=dig($('#rCpf').value);
    if(!d){ msg('<span class="muted">Comece pelo CPF: o sistema confere o número, avisa se já está cadastrado e traz o nome da Receita.</span>'); return !final; }
    if(d.length!==11){ if(final) msg('<span style="color:var(--bad)">CPF incompleto: são 11 dígitos.</span>'); else msg(''); return false; }
    $('#rCpf').value=fcpf(d);
    if(!cpfValido(d)){ msg('<span style="color:var(--bad)">✕ CPF inválido: os dígitos não conferem.</span>'); return false; }
    const dup=S.resp.find(x=>x.cpf===d&&x.id!==id); if(dup){ msg(`<span style="color:var(--bad)">⚠ Este CPF já está cadastrado para <b>${esc(dup.nome)}</b>.</span> <button type="button" class="btn sm" id="rAbrirDup">Abrir esse cadastro</button>`); $('#rAbrirDup').onclick=()=>{ fecharModal(); abrirCliente(dup.id); }; return false; }
    if(!/buscando|Receita/.test($('#rCpfMsg').textContent)) msg('<span style="color:var(--ok)">✓ CPF válido</span>'); return true; };
  const buscarNome=async()=>{ const d=dig($('#rCpf').value); if(d.length!==11||d===ultimaBusca||!checaCpf(true)) return; ultimaBusca=d;
    msg('<span style="color:var(--ok)">✓ CPF válido</span> <span class="prog-ins muted"><span class="spin"></span>buscando o nome na Receita...</span>');
    try{ const res=await api.funcao({acao:'consultar_cpf',cpf:d}); if(dig($('#rCpf').value)!==d) return;
      $('#rNome').value=res.nome; nomeReceita=true; info('· <span class="ok-msg">conforme a Receita Federal</span>'); msg('<span style="color:var(--ok)">✓ CPF válido · nome trazido da Receita Federal</span>'); }
    catch(e){ if(dig($('#rCpf').value)!==d) return; info(''); msg(`<span style="color:var(--ok)">✓ CPF válido</span> <span style="color:var(--warn)">${esc(e.message)}</span>`); if(!$('#rNome').value) $('#rNome').focus(); } };
  $('#rCpf').oninput=()=>{ const d=dig($('#rCpf').value); if(d.length===11) buscarNome(); else checaCpf(false); };
  $('#rCpf').onblur=()=>checaCpf(true);
  checaCpf(false);
  $('#rNome').oninput=()=>{ if(nomeReceita){ nomeReceita=false; info(''); } };
  $('#rFone').onblur=()=>{ $('#rFone').value=ffone($('#rFone').value); };
  if(!id) setTimeout(()=>$('#rCpf').focus(),50);
  if(id) $('#rDel').onclick=async()=>{ if(!await confirmar('Excluir <b>'+esc(r.nome)+'</b> e os pacientes dele? Se ele só deixou de ser atendido, prefira desmarcar "Cliente ativo".','Excluir')){ editarResponsavel(id); return; } try{ await api.excluirResponsavel(id); toast('Cadastro excluído.'); ir('responsaveis'); }catch(e){ toast(e.message); } };
  $('#rOk').onclick=async()=>{ $('#rErr').textContent='';
    if(!checaCpf(true)||!dig($('#rCpf').value)) { $('#rErr').textContent='Informe um CPF válido. Ele é obrigatório para emitir a nota.'; return; }
    const nome=$('#rNome').value.trim(); if(nome.length<3){ $('#rErr').textContent='Informe o nome completo.'; return; }
    const lp=pacs.filter(p=>(p.nome||'').trim());
    const pcpf=lp.find(p=>p.cpf&&!cpfValido(p.cpf)); if(pcpf){ $('#rErr').textContent='O CPF de '+pcpf.nome+' está inválido.'; return; }
    const emRe=/^[^@\s]+@[^@\s]+\.[^@\s]+$/, em=$('#rEmail').value.trim(), em2=$('#rEmail2').value.trim();
    if((em&&!emRe.test(em))||(em2&&!emRe.test(em2))){ $('#rErr').textContent='E-mail inválido.'; return; }
    $('#rOk').disabled=true;
    const end=lerEnd(), cidadeMudou=(r.cidade||'')!==end.cidade;
    try{ const novoId=await api.salvarResponsavel({id,cpf:$('#rCpf').value,nome,genero:$('#rGen').value,apelido:$('#rApel').value.trim(),data_nascimento:$('#rNasc').value,rg:$('#rRg').value.trim(),orgao_rg:$('#rOrg').value.trim(),
        estado_civil:$('#rEc').value,profissao:$('#rProf').value.trim(),telefone:dig($('#rFone').value),telefones_extra:[...document.querySelectorAll('#rTels .rTelX')].map(d=>({tel:dig(d.querySelector('.rTelN').value),desc:d.querySelector('.rTelD').value.trim()})).filter(t=>t.tel),
        email:em,email2:em2,...end,endereco:montarEndereco(end)||r.endereco||null,cod_ibge:(cidadeMudou&&codIbge===r.cod_ibge)?null:codIbge,ativo:$('#rAtivo').checked,
        origem:$('#rOrigem').value,indicado_por:$('#rIndic').value.trim(),observacoes:$('#rObs').value.trim(),nome_receita:nomeReceita},lp);
      fecharModal(); toast('Cadastro salvo.'); S.resp=await api.responsaveis();
      if(voltarParaEmissao) emitirNota(novoId); else if(S.view==='cliente'||!id) abrirCliente(novoId); else render(); }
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

/* DANFSe (NT 008/2026): representação da NFS-e gerada pelo próprio sistema a partir do XML da nota.
   Copiado do sistema Barbosa & Biondi. Abre numa janela para imprimir ou salvar em PDF. */
function htmlDanfse(xmlTxt, cancelada){
  const x=new DOMParser().parseFromString(xmlTxt,'application/xml');
  const g=(...p)=>{ let n=x.documentElement; for(const t of p){ n=n&&[...n.children].find(c=>c.localName===t); } return n?n.textContent.trim():''; };
  const inf=['infNFSe'], dps=[...inf,'DPS','infDPS'];
  const h=v=>esc(v||'-'), dt=v=>v?v.slice(0,10).split('-').reverse().join('/'):'-', dh=v=>v?dt(v)+' '+v.slice(11,19):'-';
  const fdoc=v=>{ const d=(v||'').replace(/\D/g,''); return d.length===14?d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/,'$1.$2.$3/$4-$5'):d.length===11?d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4'):(v||'-'); };
  const fone=v=>{ const d=(v||'').replace(/\D/g,''); return d.length===11?`(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`:d.length===10?`(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`:(v||'-'); };
  const cep=v=>{ const d=(v||'').replace(/\D/g,''); return d.length===8?d.slice(0,2)+'.'+d.slice(2,5)+'-'+d.slice(5):(v||'-'); };
  const ibge=v=>v&&v.length===7?v.slice(0,2)+'.'+v.slice(2):(v||'-');
  const rs=v=>v!==''&&v!=null&&!isNaN(Number(v))?'R$ '+Number(v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'-';
  const chave=(x.documentElement.querySelector('infNFSe')?.getAttribute('Id')||'').replace(/^NFS/,'');
  const tpAmb=g(...dps,'tpAmb'), uf=g(...inf,'emit','enderNac','UF');
  const ctn=g(...dps,'serv','cServ','cTribNac'), ctnF=ctn.length===6?ctn.slice(0,2)+'.'+ctn.slice(2,4)+'.'+ctn.slice(4):ctn;
  const end=[g(...inf,'emit','enderNac','xLgr'),g(...inf,'emit','enderNac','nro'),g(...inf,'emit','enderNac','xBairro')].filter(Boolean).join(', ');
  const opSN={'1':'Não Optante','2':'Optante - Microempreendedor Individual (MEI)','3':'Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)'}[g(...dps,'prest','regTrib','opSimpNac')]||'-';
  const regSN={'1':'Regime de apuração dos tributos federais e municipal pelo Simples Nacional','2':'Regime de apuração dos tributos federais pelo SN e o ISSQN pela NFS-e conforme respectiva legislação municipal do tributo','3':'Regime de apuração dos tributos federais e municipal pela NFS-e conforme respectivas legislações federal e municipal de cada tributo'}[g(...dps,'prest','regTrib','regApTribSN')]||'-';
  const tomaDoc=g(...dps,'toma','CPF')||g(...dps,'toma','CNPJ')||g(...dps,'toma','NIF');
  const vServ=g(...dps,'valores','vServPrest','vServ'), vLiq=g(...inf,'valores','vLiq')||vServ, pSN=g(...dps,'valores','trib','totTrib','pTotTribSN');
  const campo=(r,v,cls='')=>`<div class="c ${cls}"><div class="r">${r}</div><div class="v">${v}</div></div>`;
  const bloco=(t,html)=>`<div class="b"><div class="t">${t}</div><div class="g">${html}</div></div>`;
  const qrUrl='https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave='+chave;
  const info=['Totais aproximados dos Tributos cfe. Lei n° 12.741/2012: '+(pSN?`Simples Nacional ${pSN.replace('.',',')}% (${rs(Number(vServ)*Number(pSN)/100)})`:'Federais: -; Estaduais: -; Municipais: -')].join(' | ');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>NFS-e ${h(g(...inf,'nNFSe'))} - ${h(g(...dps,'toma','xNome'))}</title>
<style>@page{size:A4 portrait;margin:2mm}*{box-sizing:border-box}body{margin:0;font-family:"Microsoft Sans Serif",Arial,sans-serif;font-size:7pt;color:#000}
.pg{border:1pt solid #000;position:relative}.cab{display:flex;align-items:center;gap:10px;padding:6px 8px;background:#f2f2f2;border-bottom:.5pt solid #000}
.cab .m{flex:1;text-align:center;font-family:Arial;font-weight:bold;font-size:9pt}.cab .a{text-align:right;font-size:6pt}.cab .a b{font-size:8pt}
.semval{color:#e00;font-family:Arial;font-weight:bold;font-size:9pt}.b{border-bottom:.5pt solid #000}.t{font-family:Arial;font-weight:bold;font-size:7pt;text-transform:uppercase;background:#f2f2f2;padding:2px 6px;border-bottom:.5pt solid #000}
.g{display:grid;grid-template-columns:repeat(4,1fr)}.c{padding:2px 6px;min-height:24px;border-right:.5pt solid #ddd}.c.w2{grid-column:span 2}.c.w3{grid-column:span 3}.c.w4{grid-column:span 4}.c.cinza{background:#f2f2f2}
.r{font-family:Arial;font-weight:bold;font-size:6pt}.v{font-size:7pt;white-space:pre-wrap;word-break:break-word}.top{display:grid;grid-template-columns:1fr 1fr 1fr 1fr 110px}
.top .r{font-size:7pt;text-transform:uppercase}.qr{grid-row:span 3;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;font-size:6pt;text-align:center;border-left:.5pt solid #000}
.qr #q svg{width:1.8cm;height:1.8cm}.chave{font-size:8pt;letter-spacing:.5px}.nid{padding:4px 6px;font-family:Arial;font-weight:bold;font-size:7pt;text-transform:uppercase;border-bottom:.5pt solid #000}
.canc{position:absolute;top:40%;left:0;right:0;text-align:center;font:bold 64pt Arial;color:rgba(220,0,0,.18);transform:rotate(-20deg);pointer-events:none}
@media screen{body{background:#eee;padding:12px}.pg{background:#fff;max-width:206mm;margin:auto}.bar{max-width:206mm;margin:0 auto 8px;text-align:right}.bar button{font:14px Arial;padding:6px 14px}}@media print{.bar{display:none}}</style></head><body>
<div class="bar"><button onclick="print()">Imprimir / salvar em PDF</button></div>
<div class="pg">${cancelada?'<div class="canc">CANCELADA</div>':''}
<div class="cab"><div style="font:bold 16pt Arial;color:#2e7d32">NFS<span style="color:#1f3f8b">e</span></div><div class="m">DANFSe v2.0<br>Documento Auxiliar da NFS-e${tpAmb==='2'?'<div class="semval">NFS-e SEM VALIDADE JURÍDICA</div>':''}</div>
<div class="a"><b>Município: ${h(g(...inf,'xLocEmi'))} - ${h(uf)}</b><br>Ambiente Gerador: ${h(g(...inf,'ambGer'))}<br>Tipo de Ambiente: ${h(tpAmb)}</div></div>
<div class="b top">${campo('Chave de Acesso da NFS-e',`<span class="chave">${h(chave)}</span>`,'w2')}${campo('Número da NFS-e',h(g(...inf,'nNFSe')))}${campo('Competência da NFS-e',dt(g(...dps,'dCompet')))}
<div class="qr"><div id="q"></div>A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e</div>
${campo('Data e Hora da Emissão da NFS-e',dh(g(...inf,'dhProc')))}${campo('Número da DPS',h(g(...dps,'nDPS')))}${campo('Série da DPS',h(g(...dps,'serie')))}${campo('Data e Hora da Emissão da DPS',dh(g(...dps,'dhEmi')))}
${campo('Emitente da NFS-e',g(...dps,'tpEmit')==='1'?'Prestador':g(...dps,'tpEmit')==='2'?'Tomador':'Intermediário','cinza')}${campo('Situação da NFS-e',cancelada?'NFS-e Cancelada':'NFS-e Gerada')}${campo('Finalidade',{'0':'NFS-e regular','1':'NFS-e de crédito','2':'NFS-e de débito'}[g(...dps,'finNFSe')]||'-','w2')}</div>
${bloco('Prestador / Fornecedor',campo('CNPJ / CPF / NIF',fdoc(g(...inf,'emit','CNPJ')||g(...inf,'emit','CPF')))+campo('Indicador Municipal (Inscrição)',h(g(...inf,'emit','IM')))+campo('Telefone',fone(g(...inf,'emit','fone')),'w2')
  +campo('Nome / Nome Empresarial',h(g(...inf,'emit','xNome')),'w2')+campo('Município / Sigla UF',h(g(...inf,'xLocEmi'))+' / '+h(uf))+campo('Código IBGE / CEP',ibge(g(...inf,'emit','enderNac','cMun'))+' / '+cep(g(...inf,'emit','enderNac','CEP')))
  +campo('Endereço',h(end),'w2')+campo('E-mail',h((g(...inf,'emit','email')||'').toLowerCase()),'w2')+campo('Simples Nacional na Data de Competência',h(opSN),'w2')+campo('Regime de Apuração Tributária pelo SN',h(regSN),'w2'))}
${tomaDoc?bloco('Tomador / Adquirente',campo('CNPJ / CPF / NIF',fdoc(tomaDoc))+campo('Indicador Municipal (Inscrição)',h(g(...dps,'toma','IM')))+campo('Telefone',fone(g(...dps,'toma','fone')),'w2')+campo('Nome / Nome Empresarial',h(g(...dps,'toma','xNome')),'w2')+campo('Município / Sigla UF','-')+campo('Código IBGE / CEP','-')+campo('Endereço','-','w2')+campo('E-mail',h(g(...dps,'toma','email')),'w2')):'<div class="nid">Tomador / Adquirente não identificado na NFS-e</div>'}
<div class="nid">Destinatário da operação não identificado na NFS-e</div><div class="nid">Intermediário da operação não identificado na NFS-e</div>
${bloco('Serviço Prestado',campo('Código de Tributação Nacional / Municipal',h(ctnF)+' / '+h(g(...dps,'serv','cServ','cTribMun')))+campo('Código da NBS',h(g(...dps,'serv','cServ','cNBS')))+campo('Local da Prestação / Sigla UF / País',h(g(...inf,'xLocPrestacao'))+' / '+h(uf)+' / -','w2')
  +campo('',h(g(...inf,'xTribNac')),'w4')+campo('Descrição do Serviço',h(g(...dps,'serv','cServ','xDescServ')),'w4'))}
${bloco('Tributação Municipal (ISSQN)',campo('Tipo de Tributação do ISSQN',{'1':'Operação Tributável','2':'Imunidade','3':'Exportação de serviço','4':'Não Incidência'}[g(...dps,'valores','trib','tribMun','tribISSQN')]||'-')+campo('Município / Sigla UF / País de Incidência do ISSQN',h(g(...inf,'xLocIncid'))+' / '+h(uf)+' / -')
  +campo('Regime Especial de Tributação do ISSQN',g(...dps,'prest','regTrib','regEspTrib')==='0'?'Nenhum':h(g(...dps,'prest','regTrib','regEspTrib')))+campo('Tipo de Imunidade do ISSQN','-')+campo('Suspensão da Exigibilidade do ISSQN','Não')+campo('Número Processo Suspensão','-')+campo('Benefício Municipal','-')+campo('Cálculo do BM','-')
  +campo('Total Deduções/Reduções','-')+campo('Desconto Incondicionado','-')+campo('BC ISSQN',rs(g(...inf,'valores','vBC')))+campo('Alíquota Aplicada',g(...inf,'valores','pAliqAplic')?g(...inf,'valores','pAliqAplic').replace('.',',')+'%':'-')
  +campo('Retenção do ISSQN',{'1':'Não Retido','2':'Retido pelo Tomador','3':'Retido pelo Intermediário'}[g(...dps,'valores','trib','tribMun','tpRetISSQN')]||'-')+campo('ISSQN Apurado',rs(g(...inf,'valores','vISSQN')),'w3'))}
${bloco('Tributação Federal (exceto CBS)',campo('IRRF','-')+campo('Contribuição Previdenciária - Retida','-')+campo('Contribuições Sociais - Retidas','-')+campo('PIS - Débito Apuração Própria','-')+campo('COFINS - Débito Apuração Própria','-')+campo('Descrição Contrib. Sociais - Retidas','0 - PIS/COFINS/CSLL Não Retidos','w3'))}
${bloco('Valor Total da NFS-e',campo('Valor da Operação / Serviço',rs(vServ))+campo('Desconto Incondicionado','-')+campo('Desconto Condicionado','-')+campo('Total das Retenções (ISSQN / Federais)','-')
  +campo('Valor Líquido da NFS-e',rs(vLiq),'w2')+campo('Total do IBS/CBS','R$ 0,00')+campo('Valor Líquido da NFS-e + IBS/CBS',rs(vLiq),'cinza'))}
${bloco('Informações Complementares',campo('',h(info),'w4'))}
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"><\/script>
<script>try{var q=qrcode(0,'M');q.addData(${JSON.stringify(qrUrl)});q.make();document.getElementById('q').innerHTML=q.createSvgTag({scalable:true,margin:0});}catch(e){document.getElementById('q').textContent='(QR indisponível)';}<\/script>
</body></html>`;
}

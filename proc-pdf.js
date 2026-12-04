/* =====================================================================
   PDF FIEL: conversão pelo Word on-line (Microsoft Graph / OneDrive)
   ===================================================================== */
const MS_CLIENT_ID = 'cc0c49e0-18b7-4bae-91bc-e74a3bed313a';
const MS_SCOPES = ['Files.ReadWrite.AppFolder'];
let msalApp = null;
function msalInst(){
  if(!msalApp){
    const base = location.origin + location.pathname.replace(/[^/]*$/, '');
    msalApp = new msal.PublicClientApplication({ auth:{ clientId:MS_CLIENT_ID, authority:'https://login.microsoftonline.com/common', redirectUri: base+'redirect.html' }, cache:{ cacheLocation:'localStorage' } });
  }
  return msalApp;
}
async function tokenMicrosoft(){
  const app = msalInst();
  const conta = app.getAllAccounts()[0];
  if(conta){ try{ return (await app.acquireTokenSilent({scopes:MS_SCOPES, account:conta})).accessToken; }catch(e){} }
  const r = await app.loginPopup({scopes:MS_SCOPES, prompt:'select_account'});
  return (await app.acquireTokenSilent({scopes:MS_SCOPES, account:r.account})).accessToken;
}
async function converterPdf(token, blob){
  const nome = 'conv_'+uuid()+'.docx';
  const H = {Authorization:'Bearer '+token};
  if(!window.__approot){ const ar=await fetch('https://graph.microsoft.com/v1.0/me/drive/special/approot',{headers:H}); if(!ar.ok) throw new Error('pasta '+ar.status+' '+(await ar.text()).slice(0,160)); window.__approot=(await ar.json()).id; }
  const up = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${window.__approot}:/${nome}:/content`, {method:'PUT', headers:{...H,'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}, body:blob});
  if(!up.ok) throw new Error('envio '+up.status+' '+(await up.text()).slice(0,160));
  const item = await up.json();
  try{
    const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${item.id}/content?format=pdf`, {headers:H});
    if(!r.ok) throw new Error('conversão '+r.status+' '+(await r.text()).slice(0,160));
    return await r.blob();
  } finally {
    fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${item.id}`, {method:'DELETE', headers:H}).catch(()=>{});
  }
}

function tabelaFinLeitura(L){
  return `<table><thead><tr><th>Vencimento</th><th>Descrição</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>${L.sort((a,b)=>(a.vencimento||a.data).localeCompare(b.vencimento||b.data)).map(l=>{ const st=statusL(l); return `<tr><td>${fdata(l.vencimento||l.data)}</td><td>${esc(l.descricao)}${l.total_parcelas>1?` <span class="muted">(${l.parcela}/${l.total_parcelas})</span>`:''}</td><td><span class="pill ${st.cls}">${st.t}</span></td><td class="num">${l.tipo==='despesa'?'−':''}${brl(l.valor)}</td></tr>`; }).join('')}</tbody></table>`;
}

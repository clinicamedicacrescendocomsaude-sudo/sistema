/* Datas, feriados e prazos: regra única usada pelo sistema todo e pelos testes automáticos. */
const addDias = (iso,n) => { const d=new Date(iso+'T12:00'); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
const isoDe = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
// feriados nacionais (fixos + Sexta-feira Santa) e recesso forense de 20/12 a 20/01
function pascoa(y){ const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mes=Math.floor((h+l-7*m+114)/31),dia=((h+l-7*m+114)%31)+1; return new Date(y,mes-1,dia,12); }
const _fer={};
function feriados(y){ if(_fer[y]) return _fer[y]; const s=new Set(['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].map(x=>y+'-'+x)); const p=pascoa(y); p.setDate(p.getDate()-2); s.add(isoDe(p)); return _fer[y]=s; }
// dia útil bancário: sem fim de semana, feriados nacionais e carnaval (sem recesso forense)
function proxUtilBanco(iso){ const ok=v=>{ const w=new Date(v+'T12:00').getDay(); if(w===0||w===6) return false; const y=+v.slice(0,4); if(feriados(y).has(v)) return false; const p=pascoa(y), c=[48,47].map(n=>{ const d=new Date(p); d.setDate(d.getDate()-n); return isoDe(d); }); return !c.includes(v); }; let x=addDias(iso,1); while(!ok(x)) x=addDias(x,1); return x; }
window.proxUtilBanco=proxUtilBanco;
const recesso = iso => { const md=iso.slice(5); return md>='12-20' || md<='01-20'; };
const diaUtilSemRecesso = iso => { const w=new Date(iso+'T12:00').getDay(); return w!==0 && w!==6 && !feriados(+iso.slice(0,4)).has(iso); };
const diaUtil = iso => diaUtilSemRecesso(iso) && !recesso(iso);
const proxUtil = iso => { let x=addDias(iso,1); while(!diaUtil(x)) x=addDias(x,1); return x; };
const antUtil = iso => { let x=addDias(iso,-1); while(!diaUtil(x)) x=addDias(x,-1); return x; };
// Prazo de publicação. Úteis (CPC): conta só dias úteis, suspenso no recesso de 20/12 a 20/01.
// Corridos (CPP art. 798): exclui o dia do começo, começa no 1º dia útil após a publicação, conta todos os dias,
// fica suspenso no recesso (art. 798-A) salvo réu preso/urgente, e termina prorrogado ao próximo dia útil.
// Evento na agenda: 1 dia útil antes do vencimento.
function calcPrazo(dataDisp, dias, corridos=false, urgente=false){
  if(!corridos){
    const publicacao = proxUtil(dataDisp);          // 1º dia útil após a disponibilização
    let fim = publicacao; for(let i=0;i<dias;i++) fim = proxUtil(fim);
    return {publicacao, inicio: proxUtil(publicacao), fim, evento: antUtil(fim)};
  }
  const util = x => diaUtilSemRecesso(x) && (urgente || !recesso(x));
  const prox = x => { let y=addDias(x,1); while(!util(y)) y=addDias(y,1); return y; };
  const publicacao = prox(dataDisp), inicio = prox(publicacao);
  let fim = inicio, n = 1;
  while(n < dias){ fim = addDias(fim,1); if(!urgente && recesso(fim)) continue; n++; }
  if(!util(fim)) fim = prox(fim);
  let evento = addDias(fim,-1); while(!util(evento)) evento = addDias(evento,-1);
  return {publicacao, inicio, fim, evento};
}
window.calcPrazo = calcPrazo;
// processo criminal: sugere contagem em dias corridos
const ehCriminal = t => /crim|penal|j[uú]ri|habeas|inqu[eé]rito|termo circunstanciado|viol[eê]ncia dom[eé]stica|flagrante|cust[oó]dia|seeu/i.test(t||'');
const NUM_EXT = {um:1,uma:1,dois:2,duas:2,tres:3,'três':3,cinco:5,dez:10,quinze:15,vinte:20,trinta:30,sessenta:60,noventa:90,quarenta:40};
function extrairPrazo(texto){
  const t=(texto||'').toLowerCase().replace(/\s+/g,' ');
  let m=t.match(/prazo (?:comum |legal |sucessivo )?de (\d{1,3}|[a-zêç]+)\s*(?:\([^)]*\))?\s*dias/); if(!m) m=t.match(/(?:no|em) (?:o )?prazo de (\d{1,3}|[a-zêç]+)/); if(!m) m=t.match(/(\d{1,3})\s*\([a-zêç ]+\)\s*dias/);
  if(!m) return null; const v=/^\d+$/.test(m[1])?+m[1]:NUM_EXT[m[1]]; return v&&v<=120?v:null;
}

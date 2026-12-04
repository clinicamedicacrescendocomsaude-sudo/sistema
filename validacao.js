/* Validação de CPF e CNPJ pelos dígitos verificadores (pega erro de digitação). Usada no cadastro de clientes e nos testes automáticos. */
const soDigitos = v => String(v || '').replace(/\D/g, '');
function cpfValido(v){
  const d = soDigitos(v); if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = n => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
}
function cnpjValido(v){
  const d = soDigitos(v); if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = n => { const p = n === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2]; let s = 0; for (let i = 0; i < n; i++) s += +d[i] * p[i]; const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === +d[12] && dv(13) === +d[13];
}
// '' quando vazio, 'cpf' ou 'cnpj' quando válido, 'invalido' quando os dígitos não conferem
function tipoDoc(v){ const d = soDigitos(v); if (!d) return ''; if (d.length === 11) return cpfValido(d) ? 'cpf' : 'invalido'; if (d.length === 14) return cnpjValido(d) ? 'cnpj' : 'invalido'; return 'invalido'; }
// outro cliente com o mesmo CPF/CNPJ (ignora o próprio cadastro em edição)
function clienteComDoc(lista, v, idAtual){ const d = soDigitos(v); return d ? (lista || []).find(c => c.id !== idAtual && soDigitos(c.documento) === d) || null : null; }
// processo já cadastrado com o mesmo número (principal ou vinculado a outro processo); ignora o próprio em edição
function processoComNumero(lista, numero, idAtual){ const d = soDigitos(numero); if (!d) return null;
  const outros = (lista || []).filter(p => p.id !== idAtual);
  const p = outros.find(x => soDigitos(String(x.numero || '').split('|')[0]) === d); if (p) return { processo: p, vinculado: false };
  const v = outros.find(x => (x.numeros_vinculados || []).some(n => soDigitos(String(n).split('|')[0]) === d)); return v ? { processo: v, vinculado: true } : null; }
// apensamento: processos apensados a um principal (um nível só, sem cadeia)
function apensosDe(lista, id){ return id ? (lista || []).filter(p => p.apenso_de === id && p.id !== id) : []; }
// motivo pelo qual "id" não pode ser apensado a "principalId" ('' = pode)
function erroApenso(lista, id, principalId){
  if (!principalId) return '';
  if (id && principalId === id) return 'Um processo não pode ser apensado a ele mesmo.';
  const pr = (lista || []).find(p => p.id === principalId);
  if (!pr) return 'Processo principal não encontrado.';
  if (pr.apenso_de) return 'O processo escolhido já é apenso de outro. Apense ao processo principal dele.';
  if (id && apensosDe(lista, id).length) return 'Este processo tem apensos. Ele não pode ser apensado a outro.';
  return ''; }
// etiquetas: nome limpo e chave de comparação (ignora maiúsculas, acentos e espaços repetidos)
function limpaEtq(n){ return String(n || '').replace(/\s+/g, ' ').trim(); }
function chaveEtq(n){ return limpaEtq(n).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function etiquetaIgual(lista, nome, idAtual){ const k = chaveEtq(nome); return k ? (lista || []).find(e => e.id !== idAtual && chaveEtq(e.nome) === k) || null : null; }

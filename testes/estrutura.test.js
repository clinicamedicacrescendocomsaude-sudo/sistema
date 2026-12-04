// Testes da estrutura do sistema: os arquivos carregados pelo index.html existem, não têm erro de sintaxe,
// não declaram o mesmo nome duas vezes e nenhum usa, ao carregar, algo que só é declarado num arquivo seguinte.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const walk = require('acorn-walk');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const ordem = [...html.matchAll(/<script src="([^"?:]+)(?:\?[^"]*)?"><\/script>/g)].map(m => m[1]);
const css = [...html.matchAll(/<link rel="stylesheet" href="([^"?:]+)/g)].map(m => m[1]);

test('index.html carrega os arquivos do sistema', () => {
  assert.ok(ordem.length >= 10, 'poucos scripts: ' + ordem.join(', '));
  assert.equal(ordem[0], 'prazos.js', 'prazos.js deve ser o primeiro');
  for (const f of ordem.concat(css)) assert.ok(fs.existsSync(path.join(raiz, f)), 'arquivo não existe: ' + f);
  assert.ok(!/<script>[\s\S]{2000,}<\/script>/.test(html), 'há código grande dentro do index.html');
});

const arquivos = ordem.map(f => {
  const codigo = fs.readFileSync(path.join(raiz, f), 'utf8');
  let ast = null, erro = null;
  try { ast = acorn.parse(codigo, { ecmaVersion: 'latest' }); } catch (e) { erro = e.message; }
  return { f, ast, erro };
});

test('nenhum arquivo tem erro de sintaxe', () => {
  for (const a of arquivos) assert.equal(a.erro, null, `${a.f}: ${a.erro}`);
});

const decl = {};
test('nenhum nome é declarado em dois arquivos', () => {
  const dup = [];
  arquivos.forEach(({ f, ast }, i) => {
    for (const s of ast.body) {
      const nomes = [];
      if (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') nomes.push(s.id.name);
      if (s.type === 'VariableDeclaration') for (const d of s.declarations) walk.full(d.id, n => { if (n.type === 'Identifier') nomes.push(n.name); });
      for (const n of nomes) { if (decl[n] !== undefined) dup.push(`${n}: ${ordem[decl[n]]} e ${f}`); else decl[n] = i; }
    }
  });
  assert.deepEqual(dup, []);
});

test('nenhum arquivo usa, ao carregar, algo declarado num arquivo seguinte', () => {
  const adiados = ['addEventListener', 'setTimeout', 'setInterval', 'then', 'catch', 'onAuthStateChange'];
  const problemas = [];
  arquivos.forEach(({ f, ast }, i) => {
    const usados = new Set();
    const visita = (no, diferido) => {
      if (!no || typeof no.type !== 'string' || no.type === 'FunctionDeclaration') return;
      if ((no.type === 'FunctionExpression' || no.type === 'ArrowFunctionExpression') && diferido) return;
      if (no.type === 'Identifier') usados.add(no.name);
      for (const k in no) {
        if (k === 'start' || k === 'end' || k === 'loc') continue;
        const v = no[k];
        let dif = (no.type === 'VariableDeclarator' && k === 'init') || (no.type === 'AssignmentExpression' && k === 'right') || (no.type === 'Property' && k === 'value');
        if (no.type === 'CallExpression' && k === 'arguments') { const c = no.callee; dif = adiados.includes(c.type === 'MemberExpression' ? c.property.name : c.name); }
        if (Array.isArray(v)) v.forEach(x => visita(x, dif)); else if (v && typeof v.type === 'string') visita(v, dif);
      }
    };
    for (const s of ast.body) visita(s, false);
    for (const n of usados) if (decl[n] !== undefined && decl[n] > i) problemas.push(`${f} usa "${n}" de ${ordem[decl[n]]}`);
  });
  assert.deepEqual(problemas, []);
});

// Testes da regra de prazos (prazos.js). Rodam sozinhos no GitHub a cada alteração.
// Para rodar no computador: node --test testes/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({ window: {}, console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'prazos.js'), 'utf8'), ctx);
const f = nome => vm.runInContext(nome, ctx);
const calcPrazo = f('calcPrazo'), feriados = f('feriados'), proxUtilBanco = f('proxUtilBanco'), extrairPrazo = f('extrairPrazo'), ehCriminal = f('ehCriminal');
const so = o => ({ fim: o.fim, evento: o.evento });

test('dias úteis: 5 dias, disponibilizado numa quinta', () => {
  assert.deepEqual(so(calcPrazo('2026-12-03', 5)), { fim: '2026-12-11', evento: '2026-12-10' });
});

test('dias úteis: atravessa o recesso de 20/12 a 20/01', () => {
  assert.deepEqual(so(calcPrazo('2026-12-10', 15)), { fim: '2027-02-03', evento: '2027-02-02' });
});

test('dias corridos: fica suspenso no recesso e prorroga para dia útil', () => {
  assert.deepEqual(so(calcPrazo('2026-12-10', 10, true)), { fim: '2027-01-25', evento: '2027-01-22' });
});

test('dias corridos com réu preso/urgente: corre no recesso', () => {
  assert.deepEqual(so(calcPrazo('2026-12-10', 10, true, true)), { fim: '2026-12-23', evento: '2026-12-22' });
});

test('dias corridos: começa no 1º dia útil após a publicação (Sexta-feira Santa no meio)', () => {
  const r = calcPrazo('2026-04-01', 5, true);
  assert.equal(r.publicacao, '2026-04-02');
  assert.equal(r.inicio, '2026-04-06');
  assert.equal(r.fim, '2026-04-10');
});

test('evento sempre cai 1 dia útil antes do vencimento', () => {
  for (const [d, n, c] of [['2026-03-02', 15, false], ['2026-06-01', 5, true], ['2026-11-13', 10, false]]) {
    const r = calcPrazo(d, n, c);
    assert.ok(r.evento < r.fim, `${d} ${n}`);
    const w = new Date(r.evento + 'T12:00').getDay();
    assert.ok(w !== 0 && w !== 6, 'evento em fim de semana: ' + r.evento);
  }
});

test('feriados nacionais, inclusive Sexta-feira Santa e Consciência Negra', () => {
  const s = feriados(2026);
  for (const d of ['2026-01-01', '2026-04-03', '2026-04-21', '2026-11-20', '2026-12-25']) assert.ok(s.has(d), d);
  assert.ok(!s.has('2026-04-06'));
});

test('dia útil bancário pula fim de semana e carnaval (antecipação do cartão)', () => {
  assert.equal(proxUtilBanco('2026-02-13'), '2026-02-18');
  assert.equal(proxUtilBanco('2026-12-10'), '2026-12-11');
  assert.equal(proxUtilBanco('2026-12-24'), '2026-12-28');
});

test('leitura do prazo no texto da publicação', () => {
  assert.equal(extrairPrazo('Intime-se para, no prazo de 15 (quinze) dias, apresentar réplica.'), 15);
  assert.equal(extrairPrazo('no prazo de cinco dias'), 5);
  assert.equal(extrairPrazo('prazo comum de 10 dias'), 10);
  assert.equal(extrairPrazo('Ficam as partes intimadas do retorno dos autos.'), null);
});

test('processo criminal sugere dias corridos', () => {
  assert.equal(ehCriminal('Ação Penal - Procedimento Ordinário'), true);
  assert.equal(ehCriminal('Vara Criminal de Diamantina'), true);
  assert.equal(ehCriminal('Ação de Cobrança'), false);
});

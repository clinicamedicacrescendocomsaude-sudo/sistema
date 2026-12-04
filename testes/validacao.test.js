// Testes da validação de CPF/CNPJ e do bloqueio de cliente repetido (validacao.js).
// Os CPFs usados aqui são gerados na hora pelo próprio teste: nenhum é de pessoa real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'validacao.js'), 'utf8'), ctx);
const f = n => vm.runInContext(n, ctx);
const cpfValido = f('cpfValido'), cnpjValido = f('cnpjValido'), tipoDoc = f('tipoDoc'), clienteComDoc = f('clienteComDoc');

// gera um CPF válido a partir de 9 dígitos (cálculo independente do validacao.js)
const gerarCpf = base => { const d = base.split('').map(Number);
  for (const n of [9, 10]) { let s = 0; for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i); const r = (s * 10) % 11; d.push(r === 10 ? 0 : r); }
  return d.join(''); };
const mascarar = c => c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');

test('CPF válido é aceito, com ou sem pontuação', () => {
  for (const base of ['123456789', '987654321', '100200300', '555444333', '019283746']) {
    const c = gerarCpf(base);
    assert.equal(cpfValido(c), true, c);
    assert.equal(cpfValido(mascarar(c)), true, mascarar(c));
    assert.equal(tipoDoc(mascarar(c)), 'cpf');
  }
});

test('CPF com um dígito trocado é recusado', () => {
  // trocar um dos 2 dígitos verificadores sempre é detectado; nos demais, a regra da Receita pega quase todos os erros
  let pegos = 0, total = 0;
  for (const base of ['123456789', '987654321', '100200300', '555444333']) {
    const c = gerarCpf(base);
    for (let i = 0; i < 11; i++) for (let k = 1; k <= 9; k++) {
      const errado = c.slice(0, i) + ((+c[i] + k) % 10) + c.slice(i + 1);
      if (i >= 9) assert.equal(cpfValido(errado), false, 'dígito verificador ' + i);
      total++; if (!cpfValido(errado)) pegos++;
    }
  }
  assert.ok(pegos / total > 0.9, `detectou ${pegos} de ${total}`);
});

test('CPF com números repetidos ou tamanho errado é recusado', () => {
  for (const c of ['00000000000', '11111111111', '999.999.999-99', '1234567890', '123456789012']) assert.equal(cpfValido(c), false, c);
  assert.equal(tipoDoc(''), '');
  assert.equal(tipoDoc('123'), 'invalido');
});

test('CNPJ válido é aceito e CNPJ com dígito trocado é recusado', () => {
  assert.equal(cnpjValido('00.000.000/0001-91'), true);   // Banco do Brasil (dado público)
  assert.equal(tipoDoc('00000000000191'), 'cnpj');
  assert.equal(cnpjValido('00.000.000/0001-92'), false);
  assert.equal(cnpjValido('11.111.111/1111-11'), false);
});

test('cliente com o mesmo CPF é encontrado, mesmo com pontuação diferente', () => {
  const c = gerarCpf('123456789');
  const lista = [{ id: 'a', nome: 'Fulano', documento: mascarar(c) }, { id: 'b', nome: 'Beltrano', documento: '' }];
  assert.equal(clienteComDoc(lista, c, null)?.nome, 'Fulano');
  assert.equal(clienteComDoc(lista, c, 'a'), null, 'o próprio cadastro em edição não conta');
  assert.equal(clienteComDoc(lista, '', null), null, 'sem documento não bloqueia');
  assert.equal(clienteComDoc(lista, gerarCpf('987654321'), null), null);
});

test('processo com o mesmo número é encontrado, inclusive como número vinculado', () => {
  const vf = f('processoComNumero');
  const lista = [{ id: 'p1', numero: '5000001-11.2026.8.13.0433', numeros_vinculados: ['1000002-22.2026.8.13.0000 | agravo'] }, { id: 'p2', numero: null, numeros_vinculados: [] }];
  assert.equal(vf(lista, '50000011120268130433', null)?.processo.id, 'p1');
  assert.equal(vf(lista, '5000001-11.2026.8.13.0433', null)?.vinculado, false);
  assert.equal(vf(lista, '1000002-22.2026.8.13.0000', null)?.vinculado, true);
  assert.equal(vf(lista, '5000001-11.2026.8.13.0433', 'p1'), null, 'o próprio processo em edição não conta');
  assert.equal(vf(lista, '', null), null, 'sem número não bloqueia');
  assert.equal(vf(lista, '5000009-99.2026.8.13.0433', null), null);
});

test('apensamento: só um nível, sem apensar a si mesmo', () => {
  const apensosDe = f('apensosDe'), erroApenso = f('erroApenso');
  const L = [{ id: 'A' }, { id: 'B', apenso_de: 'A' }, { id: 'C' }, { id: 'D', apenso_de: 'C' }, { id: 'E' }];
  assert.deepEqual(apensosDe(L, 'A').map(p => p.id), ['B']);
  assert.equal(apensosDe(L, 'E').length, 0);
  assert.equal(erroApenso(L, 'E', 'A'), '');
  assert.equal(erroApenso(L, 'E', ''), '');
  assert.match(erroApenso(L, 'A', 'A'), /ele mesmo/);
  assert.match(erroApenso(L, 'E', 'B'), /já é apenso/);
  assert.match(erroApenso(L, 'A', 'C'), /tem apensos/);
  assert.match(erroApenso(L, 'E', 'X'), /não encontrado/);
  assert.equal(erroApenso(L, null, 'A'), '');
});

test('etiqueta repetida é reconhecida mesmo com acento, maiúscula ou espaço diferente', () => {
  const etiquetaIgual = f('etiquetaIgual'), limpaEtq = f('limpaEtq');
  const L = [{ id: '1', nome: 'Êxito' }, { id: '2', nome: 'Previdenciário' }];
  assert.equal(etiquetaIgual(L, 'exito').id, '1');
  assert.equal(etiquetaIgual(L, '  ÊXITO ').id, '1');
  assert.equal(etiquetaIgual(L, 'previdenciario').id, '2');
  assert.equal(etiquetaIgual(L, 'Previdenciário', '2'), null);
  assert.equal(etiquetaIgual(L, 'Trabalhista'), null);
  assert.equal(etiquetaIgual(L, '   '), null);
  assert.equal(limpaEtq('  Urgente   hoje '), 'Urgente hoje');
});

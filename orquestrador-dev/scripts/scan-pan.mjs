#!/usr/bin/env node
// Procura números de cartão (PAN) em arquivos de texto: código, logs, fixtures, exports.
// Uso: node scan-pan.mjs <pasta-ou-arquivo> [...]
// Saída: uma linha por achado, com o número mascarado (BIN + últimos 4). Nunca imprime o PAN completo.
// Código de saída: 1 se houver possível PAN real (não é cartão de teste conhecido); 0 caso contrário.
// Cartões de teste conhecidos fora de pastas de teste geram apenas AVISO.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname, basename } from 'node:path';

const IGNORAR_PASTAS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt', 'cdk.out', '.terraform', '.turbo', '.cache']);
const IGNORAR_ARQUIVOS = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'npm-shrinkwrap.json']);
const EXT_BINARIAS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.tgz', '.woff', '.woff2', '.ttf', '.eot', '.mp4', '.mp3', '.p12', '.pfx', '.der', '.map', '.wasm', '.exe', '.dll', '.so', '.dylib', '.jar']);
const TAMANHO_MAX = 10 * 1024 * 1024;
const PASTA_TESTE = /(^|[\\/])(test|tests|__tests__|spec|specs|fixture|fixtures|__mocks__|mocks|e2e|cypress|playwright)([\\/]|$)|\.(test|spec)\.[cm]?[jt]sx?$/i;

// Cartões de teste públicos de PSPs e bandeiras mais comuns.
const CARTOES_TESTE = new Set([
  '4242424242424242', '4000056655665556', '4000000000000002', '4000000000009995', '4000000000000077', '4000002500003155', '4000000000003220',
  '5555555555554444', '2223003122003222', '5200828282828210', '5105105105105100',
  '378282246310005', '371449635398431', '6011111111111117', '6011000990139424', '3056930009020004', '36227206271667', '3566002020360505',
  '4111111111111111', '4012888888881881', '4222222222222', '5500000000000004', '5454545454545454', '6062825624254001', '4012001037141112',
  '4000000000000010', '5448280000000007', '6362970000457013', '6363680000457013', '6062826786276634',
]);

const BANDEIRAS = [
  { nome: 'Visa', re: /^4/, tam: [13, 16, 19] },
  { nome: 'Mastercard', re: /^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/, tam: [16] },
  { nome: 'Amex', re: /^3[47]/, tam: [15] },
  { nome: 'Diners', re: /^3(0[0-5]|[689])/, tam: [14, 16] },
  { nome: 'Hipercard', re: /^(606282|3841)/, tam: [13, 16, 19] },
  { nome: 'Elo', re: /^(50|63|65)/, tam: [16] },
  { nome: 'Discover', re: /^6(011|4[4-9]|5)/, tam: [16, 19] },
  { nome: 'JCB', re: /^35(2[89]|[3-8])/, tam: [16, 17, 18, 19] },
];

const CANDIDATO = /(?<![\d.])(?:\d[ -]?){12,18}\d(?![\d.])/g;

function luhn(num) {
  let soma = 0;
  let dobrar = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = num.charCodeAt(i) - 48;
    if (dobrar) { d *= 2; if (d > 9) d -= 9; }
    soma += d;
    dobrar = !dobrar;
  }
  return soma % 10 === 0;
}

function bandeira(num) {
  return BANDEIRAS.find((b) => b.re.test(num) && b.tam.includes(num.length))?.nome;
}

function mascarar(num) {
  return `${num.slice(0, 6)}${'*'.repeat(num.length - 10)}${num.slice(-4)}`;
}

function* arquivos(caminho) {
  let st;
  try { st = statSync(caminho); } catch { return; }
  if (st.isDirectory()) {
    if (IGNORAR_PASTAS.has(basename(caminho))) return;
    for (const nome of readdirSync(caminho)) yield* arquivos(join(caminho, nome));
  } else if (st.isFile()) {
    if (IGNORAR_ARQUIVOS.has(basename(caminho)) || EXT_BINARIAS.has(extname(caminho).toLowerCase()) || st.size > TAMANHO_MAX) return;
    yield caminho;
  }
}

const alvos = process.argv.slice(2);
if (alvos.length === 0) {
  console.error('Uso: node scan-pan.mjs <pasta-ou-arquivo> [...]');
  process.exit(2);
}

let erros = 0;
let avisos = 0;
let lidos = 0;
for (const alvo of alvos) {
  for (const arq of arquivos(alvo)) {
    let texto;
    try { texto = readFileSync(arq, 'utf8'); } catch { continue; }
    if (texto.includes('\u0000')) continue; // binário
    lidos++;
    const emTeste = PASTA_TESTE.test(arq);
    const linhas = texto.split(/\r?\n/);
    linhas.forEach((linha, i) => {
      for (const m of linha.matchAll(CANDIDATO)) {
        const num = m[0].replace(/[ -]/g, '');
        if (num.length < 13 || num.length > 19 || !luhn(num)) continue;
        const b = bandeira(num);
        if (!b) continue;
        const local = `${relative(process.cwd(), arq) || arq}:${i + 1}`;
        if (CARTOES_TESTE.has(num)) {
          if (!emTeste) { avisos++; console.log(`AVISO  ${local}  ${b} ${mascarar(num)}  cartão de teste fora de pasta de teste`); }
        } else {
          erros++;
          console.log(`ERRO   ${local}  ${b} ${mascarar(num)}  possível PAN real${emTeste ? ' (em pasta de teste)' : ''}`);
        }
      }
    });
  }
}

console.log(`\nArquivos lidos: ${lidos} | ERROS: ${erros} | AVISOS: ${avisos}`);
if (erros > 0) console.log('Confirme cada ERRO. Se for PAN real: remova, troque por cartão de teste do PSP e verifique logs, backups e histórico do git.');
process.exit(erros > 0 ? 1 : 0);

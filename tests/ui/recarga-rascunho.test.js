// (1) A atualização automática nunca recarrega no meio de um lançamento: mostra um aviso e espera.
// (2) A entrada (Recebimento) guarda um rascunho: se a página recarregar, o que foi digitado volta.
const fs = require('fs');
const path = require('path');
const H = require('../lib/harness.js');
const ROOT = path.resolve(__dirname, '..', '..');
const T = 'vicencia-pe';

// ---- (1) o script de auto-atualização do index.html, isolado
function scriptAtualizacao() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const a = html.indexOf('window.__FC_VERSION=');
  const b = html.indexOf('})();\n</script>', a) + 5;
  return html.slice(a, b);
}
async function testeAtualizacao(br, ok) {
  const ctx = await br.newContext();
  const pg = await ctx.newPage();
  await pg.goto('file://' + path.join(ROOT, 'tests', 'lib', 'blank.html'));
  await pg.evaluate((src) => {
    window.__marca = 'viva'; window.__fcSujo = true;
    // o servidor "responde" que existe uma versão mais nova
    window.fetch = () => Promise.resolve({ text: () => Promise.resolve('<script>window.__FC_VERSION=99999999999;</script>') });
    (0, eval)(src);
    const orig = Date.now.bind(Date); Date.now = () => orig() + 120000; // "passaram 2 minutos" desde a abertura
  }, scriptAtualizacao());
  await pg.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
  await pg.waitForTimeout(600);
  ok((await pg.evaluate(() => window.__marca)) === 'viva', 'com lançamento em andamento a página NÃO recarrega');
  ok(!!(await pg.$('#fc-nova-versao')), 'aparece o aviso "Nova versão disponível"');
  // terminou o lançamento e ficou parada
  await pg.evaluate(() => { window.__fcSujo = false; window.__fcDigitou = 0; window.__fcAtiv = 0; });
  const nav = pg.waitForNavigation({ timeout: 4000 }).then(() => true, () => false);
  await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  ok(await nav, 'sem lançamento e parada, atualiza sozinha');
  await ctx.close();
}

// ---- (2) rascunho da entrada
function seed() {
  const t0 = new Date(Date.now() - 5 * 864e5).toISOString();
  return { tenants: { [T]: { nome: T, ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg', categoria: 'medicamento', estoqueAtual: 10, tenant_id: T } },
    entries: { e1: { medicamentoId: 'm1', medicamentoNome: 'Dipirona 500mg', tipo: 'entrada', quantidade: 10, lote: 'L1', validade: '01/2030', criadoEm: t0, date: t0.slice(0, 10), tenant_id: T } },
    atas: {}, users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
async function abrirReceb(br, store, rascunho) {
  const user = { uid: 't1', name: 'Fulana', role: 'tecnico' };
  const o = { store: store, uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', email: 'x@x', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const r = await H.abrir(br, o);
  if (rascunho) await r.pg.evaluate((x) => { localStorage.setItem('fc_rec_rasc_' + x.t + '_t1', JSON.stringify(x.r)); }, { t: T, r: rascunho });
  return r;
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  await testeAtualizacao(br, ok);

  const { pg, errs } = await abrirReceb(br, seed(), null);
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await pg.click('.bnav-row [data-tour="nav-recebimento"]'); await pg.waitForTimeout(500);
  await pg.fill('input[placeholder="Nome do fornecedor"]', 'Distribuidora Alfa'); await pg.waitForTimeout(300);
  const salvo = await pg.evaluate(() => localStorage.getItem('fc_rec_rasc_vicencia-pe_t1'));
  ok(!!salvo && salvo.includes('Distribuidora Alfa'), 'ao digitar, o rascunho da entrada é guardado');
  ok((await pg.evaluate(() => window.__fcSujo)) === true, 'a entrada em andamento avisa a atualização automática (não recarregar)');
  await pg.context().close();

  // simula a página recarregando com o rascunho guardado
  const r2 = await abrirReceb(br, seed(), { em: Date.now(), data: '2026-12-01', fornecedor: 'Distribuidora Alfa', modoRec: 'simples', nfNumero: '', nfValorTotal: '', responsavel: 'Fulana', itens: [{ key: 'it1', medId: 'm1', medNome: 'Dipirona 500mg', busca: 'Dipirona 500mg', qtd: '25', lote: 'LX9', validade: '05/2028', obs: '', semLote: false, real: null }] });
  await r2.pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await r2.pg.click('.bnav-row [data-tour="nav-recebimento"]'); await r2.pg.waitForTimeout(600);
  ok(!!(await r2.pg.$('[data-fc="rasc-aviso"]')), 'depois de recarregar, aparece "Recuperamos o que você já tinha digitado"');
  ok((await r2.pg.inputValue('input[placeholder="Nome do fornecedor"]')) === 'Distribuidora Alfa', 'o fornecedor volta preenchido');
  const txt = await r2.pg.evaluate(() => Array.from(document.querySelectorAll('input')).map((i) => i.value).join('|'));
  ok(txt.includes('25') && txt.includes('LX9') && txt.includes('05/2028'), 'quantidade, lote e validade do item voltam preenchidos');
  await r2.pg.click('[data-fc="rasc-descartar"]'); await r2.pg.waitForTimeout(400);
  ok((await r2.pg.inputValue('input[placeholder="Nome do fornecedor"]')) === '', 'Descartar limpa a entrada');
  ok((await r2.pg.evaluate(() => localStorage.getItem('fc_rec_rasc_vicencia-pe_t1'))) === null, 'e apaga o rascunho guardado');
  ok(errs.concat(r2.errs).filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS');
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

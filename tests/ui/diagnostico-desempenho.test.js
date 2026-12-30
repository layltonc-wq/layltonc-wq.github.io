// Meu Perfil: cartão "Diagnóstico de desempenho" (tempo até abrir, nº de movimentações, aparelho, internet) com botão Copiar.
const H = require('../lib/harness.js');
const T = 'vicencia-pe';
function seed(n) {
  const entries = {};
  const base = Date.now() - 30 * 864e5;
  for (let i = 0; i < n; i++) {
    const t = new Date(base + i * 36e5).toISOString();
    entries['e' + i] = { medicamentoId: 'm1', medicamentoNome: 'Dipirona 500mg', tipo: i % 4 === 0 ? 'entrada' : 'saida', quantidade: 2, lote: 'L1', validade: '12/2028', criadoEm: t, date: t.slice(0, 10), autorNome: 'Fulana', destino: 'sus', tenant_id: T };
  }
  return { tenants: { [T]: { nome: T, ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg', categoria: 'medicamento', estoqueAtual: 100, tenant_id: T } },
    entries, atas: {}, users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 't1', name: 'Fulana', role: 'tecnico' };
  const o = { store: seed(120), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg, errs } = await H.abrir(br, o);
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await pg.evaluate(() => { window.__copiado = null; Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => { window.__copiado = t; return Promise.resolve(); } }, configurable: true }); });
  await pg.evaluate(() => document.querySelector('[data-tour="nav-menu"]').click()); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => /Meu Perfil/.test(x.innerText)); b && b.click(); }); await pg.waitForTimeout(500);
  ok(!!(await pg.$('[data-fc="diag-desempenho"]')), 'o cartão de diagnóstico aparece no Meu Perfil (técnico)');
  const mov = await pg.$eval('[data-fc="diag-mov"]', (e) => e.innerText).catch(() => '');
  ok(/120/.test(mov), 'mostra a quantidade de movimentações do histórico (120) ' + mov);
  const tempo = await pg.$eval('[data-fc="diag-tempo"]', (e) => e.innerText).catch(() => '');
  ok(/^\d+(\.\d)? s$/.test(tempo.trim()), 'mostra quanto tempo levou para abrir ' + tempo);
  const nivel = await pg.$eval('[data-fc="diag-nivel"]', (e) => e.innerText).catch(() => '');
  ok(/Rápido|Um pouco lento|Lento/.test(nivel), 'mostra uma avaliação (Rápido / Um pouco lento / Lento): ' + nivel);
  const fonte = await pg.$eval('[data-fc="diag-fonte"]', (e) => e.innerText).catch(() => '');
  ok(/Histórico veio de: (servidor|cache|delta|remendo)/.test(fonte), 'mostra de onde o histórico veio (servidor ou cache) ' + fonte);
  await pg.click('[data-fc="diag-copiar"]'); await pg.waitForTimeout(300);
  const txt = await pg.evaluate(() => window.__copiado);
  ok(!!txt && txt.includes('Movimentações no histórico: 120') && txt.includes('Histórico veio de:') && txt.includes('Abriu em:') && txt.includes('Prefeitura: ' + T), 'Copiar entrega o texto do diagnóstico ' + String(txt).slice(0, 60).replace(/\n/g, ' | '));
  ok(!!txt && !txt.includes('Fulana'), 'o texto copiado não leva o nome da pessoa');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

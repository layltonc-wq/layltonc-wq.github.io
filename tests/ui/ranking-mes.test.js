// Visão Geral: Ranking do Mês (mês do calendário, conta registros, ignora ajuste) + Destaque do mês anterior. Só gestor/técnico.
const H = require('../lib/harness.js');
const T = 'itaquitinga-pe';
const hoje = new Date(); const ym = (d) => d.toISOString().slice(0, 7);
const mesAtual = ym(hoje);
const ant = new Date(hoje); ant.setDate(1); ant.setMonth(ant.getMonth() - 1); const mesAnt = ym(ant);
let n = 0;
function en(autor, tipo, mes, extra) { n++; return Object.assign({ medicamentoId: 'm1', medicamentoNome: 'Dipirona', tipo, quantidade: tipo === 'saida' ? 500 : 5, autorNome: autor, criadoEm: mes + '-02T12:00:00.000Z', date: mes + '-02', tenant_id: T }, extra || {}); }
function seed() {
  const e = {};
  const add = (x) => { e['e' + n] = x; };
  for (let i = 0; i < 3; i++) add(en('Ana', 'saida', mesAtual));       // Ana: 3 registros (unidades baixas)
  add(en('Ana', 'entrada', mesAtual));                                  // +1 = 4
  add(en('Bia', 'saida', mesAtual, { quantidade: 9999 }));              // Bia: 1 registro, mas muitas unidades
  add(en('Bia', 'saida', mesAtual, { isAjuste: true }));                // ajuste não conta
  add(en('Bia', 'saida', mesAtual, { observacao: 'balanço' }));         // balanço não conta
  for (let i = 0; i < 5; i++) add(en('Caio', 'saida', mesAnt));         // mês anterior: Caio 5
  for (let i = 0; i < 2; i++) add(en('Ana', 'saida', mesAnt));          // Ana 2
  return { tenants: { [T]: { nome: 'Itaquitinga', ativo: true } }, medicamentos: { m1: { nome: 'Dipirona', categoria: 'medicamento', estoqueAtual: 10, tenant_id: T } },
    entries: e, atas: {}, users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
async function abrir(br, role) {
  const user = { uid: 't1', name: 'Fulana', role };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', email: 'x@x', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  return H.abrir(br, o);
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  for (const role of ['gestor', 'tecnico']) {
    const { pg, errs } = await abrir(br, role);
    await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
    await pg.click('[data-tour="nav-menu"]');
    await pg.click('.menu-drawer-item:has-text("Visão Geral")'); await pg.waitForTimeout(600);
    const txt = await pg.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    const i = txt.indexOf('Ranking do Mês');
    const rk = i >= 0 ? txt.slice(i, i + 200) : '';
    ok(i >= 0, role + ' vê o Ranking do Mês na Visão Geral');
    ok(/Ana\s*4\s*\(80%\)\s*\S*\s*Bia\s*1\s*\(20%\)/.test(rk), role + ': conta registros (Ana 4, Bia 1; ajuste e balanço fora), com % da equipe ' + rk);
    const d = await pg.$eval('[data-fc="vg-destaque"]', (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
    ok(/destaque de/i.test(d) && /Caio/.test(d) && /5 registros/.test(d) && /71%/.test(d), role + ': Destaque do mês anterior = Caio, 5 registros, 71% ' + d);
    ok(errs.filter((x) => !x.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
    await pg.context().close();
  }
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

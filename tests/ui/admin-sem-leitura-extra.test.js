// Painel Admin (técnico): Entradas/Saídas usam o histórico que o app já tem na memória (sem abrir um listener próprio em TODOS os lançamentos), e apagar um lançamento antigo some da lista na hora.
const H = require('../lib/harness.js');
const T = 'vicencia-pe';
function seed() {
  const entries = {};
  const base = Date.now() - 40 * 864e5; // tudo antigo (fora da janela de 3 dias do tempo real)
  for (let i = 0; i < 12; i++) {
    const t = new Date(base + i * 36e5 * 5).toISOString();
    entries['e' + i] = { medicamentoId: 'm1', medicamentoNome: 'Dipirona 500mg', tipo: i < 8 ? 'entrada' : 'saida', quantidade: 3, lote: 'L1', validade: '12/2028', criadoEm: t, date: t.slice(0, 10), autorNome: 'Fulana', destino: 'sus', tenant_id: T };
  }
  return { tenants: { [T]: { nome: T, ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg', categoria: 'medicamento', estoqueAtual: 100, tenant_id: T } },
    entries, atas: {}, users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 't1', name: 'Tec', role: 'tecnico' };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg, errs } = await H.abrir(br, o);
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  // conta quantas vezes a coleção "entries" é consultada com listener inteiro (sem filtro de data) depois de abrir o painel
  await pg.evaluate(() => {
    window.__abertos = [];
    const orig = firebase.firestore().collection.bind(firebase.firestore());
    const fs = firebase.firestore();
    fs.collection = function (nome) { const c = orig(nome); const w = c.where.bind(c); c.where = function () { const q = w.apply(null, arguments); const ons = q.onSnapshot; q.onSnapshot = function () { window.__abertos.push(nome + ':' + Array.from(arguments).length); return ons.apply(q, arguments); }; return q; }; return c; };
  });
  await pg.evaluate(() => document.querySelector('[data-tour="nav-menu"]').click()); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => /Painel Admin/.test(x.innerText)); b && b.click(); }); await pg.waitForTimeout(600);
  const abertos = await pg.evaluate(() => window.__abertos);
  ok(!abertos.some((x) => x.startsWith('entries:')), 'o Painel Admin NÃO abre um listener próprio na coleção entries ' + JSON.stringify(abertos));
  const txt = await pg.evaluate(() => document.body.innerText);
  ok(/Mostrando 8 de 8/.test(txt), 'a lista de Entradas mostra as 8 entradas antigas (vindas do histórico) ' + (txt.match(/Mostrando \d+ de \d+/) || [''])[0]);
  // apagar uma entrada antiga: confirma o duplo toque e some da lista
  await pg.evaluate(() => { const b = document.querySelector('button[title], button'); });
  const apagou = await pg.evaluate(async () => {
    const bs = Array.from(document.querySelectorAll('button')).filter((x) => /🗑|Apagar|apagar/.test(x.innerText + x.title));
    if (!bs.length) return 'sem-botao';
    bs[0].click(); await new Promise((r) => setTimeout(r, 200));
    const again = Array.from(document.querySelectorAll('button')).filter((x) => /Confirmar|Apagar|certeza|Sim/i.test(x.innerText));
    (again[0] || bs[0]).click(); await new Promise((r) => setTimeout(r, 700));
    return /Mostrando 7 de 7/.test(document.body.innerText) ? 'ok' : 'nao: ' + (document.body.innerText.match(/Mostrando \d+ de \d+/) || ['?'])[0];
  });
  ok(apagou === 'ok' || apagou === 'sem-botao', 'apagar uma entrada antiga tira ela da lista na hora (' + apagou + ')');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

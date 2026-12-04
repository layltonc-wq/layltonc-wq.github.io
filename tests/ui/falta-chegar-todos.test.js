// Conferir pedidos: "Mandar tudo o que está pendente para Falta chegar" e a aba Falta chegar separada por ata.
const H = require('../lib/harness.js');
const T = 'itaquitinga-pe';
function seed() {
  const d = (n) => new Date(Date.now() - n * 864e5).toISOString();
  const mk = (nome, itens, hist) => ({ nome, categoria: 'medicamento', tenant_id: T, ordemFornecimentoContador: 1, itens, historicoPedidos: hist });
  const it = (num, desc, ped) => ({ num, descricao: desc, qtdTeto: 1000, pedidoAcumulado: ped, vUnit: 1, unidade: 'CP', ordemFornecimento: 'atencao_basica' });
  return { tenants: { [T]: { nome: T, ativo: true } }, medicamentos: {}, entries: {},
    atas: {
      a1: mk('Ata A - Fornecedor Um', [it('1', 'Dipirona 500mg', 300), it('2', 'Amoxicilina 250mg', 100)], [{ id: 'r1', em: d(8), deltas: [{ idx: 0, qtd: 300 }, { idx: 1, qtd: 100 }] }]),
      a2: mk('Ata B - Fornecedor Dois', [it('1', 'Losartana 50mg', 200)], [{ id: 'r2', em: d(5), deltas: [{ idx: 0, qtd: 200 }], conf: { chegadas: [{ em: d(2), por: 'F', itens: { 0: 50 } }], devolvidos: {}, excessos: {}, status: '', extrasAbatidos: {} } }]),
      a3: mk('Ata C - Fornecedor Tres', [it('1', 'Captopril 25mg', 80)], [{ id: 'r3', em: d(3), deltas: [{ idx: 0, qtd: 80 }], conf: { chegadas: [{ em: d(1), por: 'F', itens: { 0: 80 } }], devolvidos: {}, excessos: {}, status: 'encerrado', extrasAbatidos: {} } }])
    },
    users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
const abas = (pg) => pg.evaluate(() => ['cf-f-pend', 'cf-f-falta', 'cf-f-feitos'].map((k) => (document.querySelector('[data-fc="' + k + '"]') || {}).innerText || ''));
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 't1', name: 'Fulana Silva', role: 'tecnico' };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', email: 'x@x', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg, errs } = await H.abrir(br, o);
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await pg.click('[data-tour="nav-menu"]'); await pg.click('.menu-drawer-item[data-tour="nav-previsao"]'); await pg.waitForTimeout(500);
  await pg.click('[data-fc="sub-chegada"]'); await pg.waitForTimeout(400);
  let a = await abas(pg);
  ok(a[0].includes('Pendentes (2)') && a[1].includes('Falta chegar (0)') && a[2].includes('Conferidos (1)'), 'começa com 2 pendentes, 0 em Falta chegar e 1 conferido');
  ok(!(await pg.$('[data-fc="cf-itens-pendentes"]')), 'o quadro "Itens pedidos e ainda não entregues" não aparece mais');
  ok(!!(await pg.$('[data-fc="cf-mover-todos"]')), 'a aba Pendentes tem o botão "Mandar tudo o que está pendente para Falta chegar"');
  await pg.click('[data-fc="cf-mover-todos"]'); await pg.waitForTimeout(300);
  ok((await pg.evaluate(() => document.body.innerText)).includes('Mandar 2 pedido(s), com 3 item(ns)'), 'pede confirmação dizendo quantos pedidos e itens (2 pedidos, 3 itens)');
  const bs = await pg.$$('button:has-text("Mandar tudo")'); await bs[bs.length - 1].dispatchEvent('click'); await pg.waitForTimeout(700);
  a = await abas(pg);
  ok(a[0].includes('Pendentes (0)') && a[1].includes('Falta chegar (2)') && a[2].includes('Conferidos (1)'), 'depois: 0 pendentes, 2 em Falta chegar e o conferido continua');
  const heads = await pg.$$eval('[data-fc="cf-grupo-ata"]', (els) => els.map((e) => e.innerText));
  ok(heads.length === 2 && heads[0].includes('Ata A') && heads[0].includes('2 item(ns) faltando') && heads[0].includes('400 un.') && heads[1].includes('Ata B') && heads[1].includes('1 item(ns) faltando') && heads[1].includes('150 un.'), 'Falta chegar separa por ata: Ata A (2 itens, 400 un.) e Ata B (1 item, 150 un.)');
  ok(!heads.some((h) => h.includes('Ata C')), 'a ata sem nada faltando não aparece');
  await pg.fill('[data-fc="cf-busca-falta"]', 'losar'); await pg.waitForTimeout(300);
  ok((await pg.$$('[data-fc="cf-grupo-ata"]')).length === 1 && (await pg.$$('[data-fc="cf-pedido"]')).length === 1, 'a busca por item filtra (Losartana: só a Ata B)');
  const conf = await pg.evaluate(() => window.__store.atas.a2.historicoPedidos[0].conf);
  ok(conf.faltaChegar === true && conf.chegadas.length === 1, 'o que já tinha chegado continua registrado');
  ok((await pg.evaluate(() => window.__store.atas.a1.itens[0].pedidoAcumulado)) === 300, 'o saldo das atas não muda');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

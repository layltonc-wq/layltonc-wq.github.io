// Conferir pedidos: 3 abas (Pendentes / Falta chegar / Conferidos). Chegou certinho sai de Pendentes; o que falta vai pra "Falta chegar" por um botão.
const H = require('../lib/harness.js');
const T = 'itaquitinga-pe';
function seed() {
  const em = new Date(Date.now() - 6 * 864e5).toISOString();
  return { tenants: { [T]: { nome: T, ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg comprimido', categoria: 'medicamento', estoqueAtual: 10, tenant_id: T }, m2: { nome: 'Amoxicilina 250mg', categoria: 'medicamento', estoqueAtual: 10, tenant_id: T } },
    entries: {},
    atas: { a1: { nome: 'Ata 001 - Fornecedor A', categoria: 'medicamento', tenant_id: T, ordemFornecimentoContador: 3,
      itens: [
        { num: '1', descricao: 'Dipirona 500mg comprimido', medicamentoId: 'm1', qtdTeto: 1000, pedidoAcumulado: 700, vUnit: 0.1, unidade: 'CP', ordemFornecimento: 'atencao_basica' },
        { num: '2', descricao: 'Amoxicilina 250mg', medicamentoId: 'm2', qtdTeto: 200, pedidoAcumulado: 100, vUnit: 5, unidade: 'FR', ordemFornecimento: 'atencao_basica' }],
      historicoPedidos: [
        { id: 'r1', em, deltas: [{ idx: 0, qtd: 500 }, { idx: 1, qtd: 100 }] },
        { id: 'r2', em: new Date(Date.now() - 3 * 864e5).toISOString(), deltas: [{ idx: 0, qtd: 200 }] }] } },
    users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
const digitar = (pg, sel, v) => pg.evaluate(([s, val]) => { const i = document.querySelector(s); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, val); i.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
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
  ok(a[0].includes('Pendentes (2)') && a[1].includes('Falta chegar (0)') && a[2].includes('Conferidos (0)'), 'três abas: Pendentes (2), Falta chegar (0) e Conferidos (0)');
  // pedido mais novo (r2): chegou certinho -> sai de Pendentes e vai para Conferidos
  let cards = await pg.$$('[data-fc="cf-pedido"]');
  await (await cards[0].$('[data-fc="cf-abrir"]')).click(); await pg.waitForTimeout(300);
  await digitar(pg, '[data-fc="cf-qtd"]', '200'); await pg.waitForTimeout(200);
  await pg.click('[data-fc="cf-registrar"]'); await pg.waitForTimeout(600);
  a = await abas(pg);
  ok(a[0].includes('Pendentes (1)') && a[2].includes('Conferidos (1)'), 'chegou certinho: o pedido sai de Pendentes e vai para Conferidos');
  // pedido r1: chegou só parte -> botão manda o que falta para "Falta chegar"
  cards = await pg.$$('[data-fc="cf-pedido"]');
  await (await cards[0].$('[data-fc="cf-abrir"]')).click(); await pg.waitForTimeout(300);
  ok((await pg.$$('[data-fc="cf-qtd"]')).length === 2, 'o pedido pendente mostra os 2 itens');
  await digitar(pg, '[data-fc="cf-qtd"]', '500'); await pg.waitForTimeout(200);
  ok(!!(await pg.$('[data-fc="cf-mover-falta"]')), 'existe o botão "Mandar o que falta para Falta chegar"');
  await pg.click('[data-fc="cf-mover-falta"]'); await pg.waitForTimeout(600);
  const conf = await pg.evaluate(() => window.__store.atas.a1.historicoPedidos[0].conf);
  ok(conf && conf.faltaChegar === true && conf.chegadas.length === 1 && conf.chegadas[0].itens[0] === 500, 'registra o que chegou (Dipirona 500) e marca o pedido como "falta chegar"');
  ok((await pg.evaluate(() => window.__store.atas.a1.itens[1].pedidoAcumulado)) === 100, 'o saldo da ata não muda');
  a = await abas(pg);
  ok(a[0].includes('Pendentes (0)') && a[1].includes('Falta chegar (1)'), 'o pedido saiu de Pendentes e está em Falta chegar (1)');
  // aba Falta chegar mostra só o que falta
  await pg.click('[data-fc="cf-f-falta"]'); await pg.waitForTimeout(300);
  await pg.click('[data-fc="cf-abrir"]'); await pg.waitForTimeout(300);
  const itensFalta = await pg.$$eval('[data-fc="cf-item"]', (els) => els.map((e) => e.innerText));
  ok(itensFalta.length === 1 && itensFalta[0].includes('Amoxicilina'), 'em Falta chegar aparece só o item que falta (Amoxicilina)');
  ok(!!(await pg.$('[data-fc="cf-sem-estoque"]')) && !!(await pg.$('[data-fc="cf-voltar-pend"]')), 'tem "Fornecedor sem estoque" e "Voltar para Pendentes"');
  // chegando o que faltava: vai para Conferidos
  await digitar(pg, '[data-fc="cf-qtd"]', '100'); await pg.waitForTimeout(200);
  await pg.click('[data-fc="cf-registrar"]'); await pg.waitForTimeout(600);
  a = await abas(pg);
  ok(a[1].includes('Falta chegar (0)') && a[2].includes('Conferidos (2)'), 'quando o resto chega, sai de Falta chegar e vai para Conferidos');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

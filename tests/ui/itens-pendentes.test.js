// Conferir pedidos: o que foi pedido e não chegou fica PENDENTE, dá pra marcar "fornecedor sem estoque", e o novo pedido avisa pra não duplicar.
const H = require('../lib/harness.js');
const T = 'itaquitinga-pe';
function seed() {
  const em = new Date(Date.now() - 6 * 864e5).toISOString();
  const chegada = { em: new Date(Date.now() - 2 * 864e5).toISOString(), por: 'Fulana', itens: { 0: 300 } };
  return { tenants: { [T]: { nome: T, ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg comprimido', categoria: 'medicamento', estoqueAtual: 10, tenant_id: T }, m2: { nome: 'Amoxicilina 250mg', categoria: 'medicamento', estoqueAtual: 10, tenant_id: T } },
    entries: {},
    atas: { a1: { nome: 'Ata 001 - Fornecedor A', categoria: 'medicamento', tenant_id: T, ordemFornecimentoContador: 3,
      itens: [
        { num: '1', descricao: 'Dipirona 500mg comprimido', medicamentoId: 'm1', qtdTeto: 1000, pedidoAcumulado: 500, vUnit: 0.1, unidade: 'CP', ordemFornecimento: 'atencao_basica' },
        { num: '2', descricao: 'Amoxicilina 250mg', medicamentoId: 'm2', qtdTeto: 200, pedidoAcumulado: 100, vUnit: 5, unidade: 'FR', ordemFornecimento: 'atencao_basica' }],
      historicoPedidos: [{ id: 'r1', em, deltas: [{ idx: 0, qtd: 500 }, { idx: 1, qtd: 100 }], conf: { chegadas: [chegada], devolvidos: {}, excessos: {}, status: '', extrasAbatidos: {} } }] } },
    users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 't1', name: 'Fulana Silva', role: 'tecnico' };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', email: 'x@x', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg, errs } = await H.abrir(br, o);
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await pg.click('[data-tour="nav-menu"]'); await pg.click('.menu-drawer-item[data-tour="nav-previsao"]'); await pg.waitForTimeout(500);
  // ---- Conferir pedidos
  await pg.click('[data-fc="sub-chegada"]'); await pg.waitForTimeout(400);
  const painel = await pg.$eval('[data-fc="cf-itens-pendentes"]', (e) => e.textContent).catch(() => '');
  ok(painel.includes('Itens pedidos e ainda não entregues (2)') && /Dipirona[^]*200 un\./.test(painel) && /Amoxicilina[^]*100 un\./.test(painel), 'o painel lista o que ainda não chegou: Dipirona 200 e Amoxicilina 100');
  await pg.click('[data-fc="cf-abrir"]'); await pg.waitForTimeout(300);
  const botoes = await pg.$$('[data-fc="cf-sem-estoque"]');
  ok(botoes.length === 2, 'cada item que falta tem o botão "Fornecedor sem estoque"');
  await botoes[1].click(); await pg.waitForTimeout(500);
  const conf = await pg.evaluate(() => window.__store.atas.a1.historicoPedidos[0].conf);
  ok(conf.semEstoque && conf.semEstoque[1] && !conf.status, 'marca a Amoxicilina como sem estoque e o pedido continua aberto (não encerra, não mexe no saldo)');
  ok((await pg.evaluate(() => window.__store.atas.a1.itens[1].pedidoAcumulado)) === 100, 'o saldo da ata não muda ao marcar');
  ok(!!(await pg.$('[data-fc="cf-sem-estoque-marca"]')), 'aparece a marca "Fornecedor sem estoque" no item');
  // ---- novo pedido avisa
  await pg.click('[data-fc="sub-lista"]'); await pg.waitForTimeout(400);
  await pg.click('[data-fc="lp-cat-cab"]'); await pg.waitForTimeout(200);
  await pg.evaluate(() => document.querySelector('[data-fc="lp-ata-cab"]').click()); await pg.waitForTimeout(300);
  const linhas = await pg.$$eval('[data-fc="lp-pendente"]', (els) => els.map((e) => e.innerText));
  ok(linhas.length === 2 && linhas.some((t) => t.includes('200 un.')) && linhas.some((t) => t.includes('100 un.') && t.includes('sem estoque')), 'no novo pedido os dois itens mostram "Já pedido e ainda não entregue", e a Amoxicilina avisa fornecedor sem estoque');
  await pg.evaluate(() => { const i = document.querySelectorAll('[data-fc="lp-qtd"]')[1]; const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, '30'); i.dispatchEvent(new Event('input', { bubbles: true })); });
  await pg.waitForTimeout(300);
  ok((await pg.$$eval('[data-fc="lp-pendente"]', (els) => els.map((e) => e.innerText))).some((t) => t.includes('duplicar')), 'ao digitar quantidade num item pendente, avisa que pode duplicar');
  await pg.click('[data-fc="lp-fechar"]'); await pg.waitForTimeout(400);
  ok((await pg.evaluate(() => document.body.innerText)).includes('ATENÇÃO: estes itens já foram pedidos'), 'ao fechar o pedido, o aviso lista os itens que já estavam pendentes');
  // ---- encerrar: a falta é lembrada
  await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent.trim() === 'Cancelar'); b && b.click(); });
  await pg.click('[data-fc="sub-chegada"]'); await pg.waitForTimeout(300);
  if (!(await pg.$('[data-fc="cf-encerrar"]'))) { await pg.click('[data-fc="cf-abrir"]'); await pg.waitForTimeout(300); }
  await pg.click('[data-fc="cf-encerrar"]'); await pg.waitForTimeout(300);
  const bs = await pg.$$('button:has-text("Encerrar")'); await bs[bs.length - 1].dispatchEvent('click'); await pg.waitForTimeout(600);
  const ne = await pg.evaluate(() => window.__store.atas.a1.historicoPedidos[0].conf);
  ok(ne.status === 'encerrado' && ne.naoEntregues && ne.naoEntregues[0] && ne.naoEntregues[0].qtd === 200 && ne.naoEntregues[1] && ne.naoEntregues[1].semEstoque === true, 'ao encerrar, a falta fica registrada (Dipirona 200; Amoxicilina 100, fornecedor sem estoque)');
  ok((await pg.evaluate(() => window.__store.atas.a1.itens[0].pedidoAcumulado)) === 300, 'o que faltou volta ao saldo da ata, como antes');
  await pg.click('[data-fc="sub-lista"]'); await pg.waitForTimeout(400);
  for (const sel of ['[data-fc="lp-cat-cab"]', '[data-fc="lp-ata-cab"]']) {
    if (await pg.$('[data-fc="lp-item"]')) break;
    await pg.evaluate((q) => { const c = document.querySelector(q); c && c.click(); }, sel); await pg.waitForTimeout(250);
  }
  const lembra = await pg.$$eval('[data-fc="lp-faltou"]', (els) => els.map((e) => e.innerText));
  ok(lembra.length === 2 && lembra.some((t) => t.includes('não chegaram')), 'mesmo encerrado, o novo pedido lembra que o item não chegou (90 dias)');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

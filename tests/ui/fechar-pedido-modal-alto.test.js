// Fechar pedido: o aviso com muitos itens "já pedidos e ainda não entregues" NÃO pode empurrar os botões pra fora da tela (antes a janela ficava mais alta que o notebook).
const H = require('../lib/harness.js');
const T = 'vicencia-pe';
function seed() {
  const em = new Date(Date.now() - 6 * 864e5).toISOString();
  const itens = [], deltas = [];
  for (let i = 0; i < 14; i++) {
    itens.push({ num: String(i + 1), descricao: 'MEDICAMENTO DE NOME BEM COMPRIDO PARA OCUPAR ESPACO NUMERO ' + (i + 1) + ' SOLUCAO INJETAVEL 10 ML', qtdTeto: 5000, pedidoAcumulado: 1000, vUnit: 1, unidade: 'CP', ordemFornecimento: 'atencao_basica' });
    deltas.push({ idx: i, qtd: 1000 });
  }
  return { tenants: { [T]: { nome: T, ativo: true } },
    medicamentos: {}, entries: {},
    atas: { a1: { nome: 'ARP 026.2025 - LPS', categoria: 'medicamento', tenant_id: T, itens, historicoPedidos: [{ id: 'r1', em, deltas }] } },
    users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 't1', name: 'Coord', role: 'gestor' };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', email: 'x@x', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg, errs } = await H.abrir(br, o);
  await pg.setViewportSize({ width: 1280, height: 520 });
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await pg.evaluate(() => document.querySelector('[data-tour="nav-menu"]').click());
  await pg.evaluate(() => document.querySelector('.menu-drawer-item[data-tour="nav-previsao"]').click()); await pg.waitForTimeout(500);
  await pg.evaluate(() => document.querySelector('[data-fc="sub-lista"]').click()); await pg.waitForTimeout(400);
  for (const sel of ['[data-fc="lp-cat-cab"]', '[data-fc="lp-ata-cab"]']) {
    if (await pg.$('[data-fc="lp-item"]')) break;
    await pg.evaluate((q) => { const c = document.querySelector(q); c && c.click(); }, sel); await pg.waitForTimeout(250);
  }
  // quantidade em todos os itens
  await pg.evaluate(() => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; document.querySelectorAll('[data-fc="lp-qtd"]').forEach((i) => { s.call(i, '10'); i.dispatchEvent(new Event('input', { bubbles: true })); }); });
  await pg.waitForTimeout(400);
  await pg.evaluate(() => document.querySelector('[data-fc="lp-fechar"]').click()); await pg.waitForTimeout(500);
  ok(!!(await pg.$('[data-fc="modal-confirm"]')), 'abre a janela "Fechar pedido"');
  const txt = await pg.evaluate(() => document.querySelector('[data-fc="modal-confirm"]').innerText);
  ok(txt.includes('ATENÇÃO') && txt.includes('e mais 6'), 'a janela lista os itens já pedidos (8 + "e mais 6")');
  const r = await pg.evaluate(() => { const m = document.querySelector('[data-fc="modal-confirm"]').getBoundingClientRect(); const bs = Array.from(document.querySelectorAll('[data-fc="modal-confirm"] button')); const c = bs.find((b) => /Fechar pedido|Confirmar/.test(b.innerText)); const rc = c.getBoundingClientRect(); return { alturaJanela: m.height, vh: window.innerHeight, topo: m.top, base: m.bottom, botBase: rc.bottom, botTopo: rc.top, n: bs.length }; });
  ok(r.base <= r.vh + 1 && r.topo >= -1, 'a janela cabe na tela (altura ' + Math.round(r.alturaJanela) + 'px numa tela de ' + r.vh + 'px)');
  ok(r.botBase <= r.vh && r.botTopo >= 0, 'os botões ficam visíveis na tela, sem precisar rolar');
  ok(await pg.evaluate(() => { const c = document.querySelector('[data-fc="modal-corpo"]'); return c.scrollHeight > c.clientHeight; }), 'o texto comprido rola dentro da janela');
  await pg.evaluate(() => { const bs = Array.from(document.querySelectorAll('[data-fc="modal-confirm"] button')); bs.find((b) => /Fechar pedido|Confirmar/.test(b.innerText)).click(); }); await pg.waitForTimeout(800);
  ok((await pg.evaluate(() => window.__store.atas.a1.itens[0].pedidoAcumulado)) === 1010, 'ao confirmar, o pedido é fechado e o saldo é descontado');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

// Retrospectiva 2026: abre sozinha uma vez por pessoa (31/12 a 20/01), mostra só os números da própria pessoa + equipe, ignora ajustes,
// pode ser reaberta em Meu Perfil e tem botão de compartilhar imagem (com plano B de baixar).
const path = require('path');
const H = require('../lib/harness.js');
const T = 'retro-pe';
const d = (iso) => iso + 'T12:00:00.000Z';
function seed() {
  const e = {};
  let k = 0;
  const add = (o) => { e['e' + (k++)] = Object.assign({ medicamentoId: 'm1', medicamentoNome: 'Dipirona 500mg', lote: 'L1', validade: '12/2028', destino: 'sus', tenant_id: T }, o, { date: o.criadoEm.slice(0, 10) }); };
  // Ana: 3 saídas de Dipirona em março (10 un cada), 2 de Amoxicilina em julho (5 un), 2 entradas em setembro; 1 ajuste (não conta)
  ['2026-03-02', '2026-03-09', '2026-03-16'].forEach((x) => add({ tipo: 'saida', quantidade: 10, autorNome: 'Ana Souza', criadoEm: d(x) }));
  ['2026-07-01', '2026-07-01'].forEach((x) => add({ tipo: 'saida', quantidade: 5, medicamentoId: 'm2', medicamentoNome: 'Amoxicilina 500mg', autorNome: 'Ana Souza', criadoEm: d(x) }));
  ['2026-09-05', '2026-09-06'].forEach((x) => add({ tipo: 'entrada', quantidade: 100, autorNome: 'Ana Souza', criadoEm: d(x) }));
  add({ tipo: 'saida', quantidade: 999, autorNome: 'Ana Souza', criadoEm: d('2026-10-10'), isAjuste: true });
  // Bia: 4 saídas de 7 un
  ['2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04'].forEach((x) => add({ tipo: 'saida', quantidade: 7, autorNome: 'Bia Lima', criadoEm: d(x) }));
  // 2025 não entra
  add({ tipo: 'saida', quantidade: 50, autorNome: 'Ana Souza', criadoEm: d('2025-12-20') });
  return { tenants: { [T]: { nome: 'Retro', ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg', categoria: 'medicamento', estoqueAtual: 100, tenant_id: T }, m2: { nome: 'Amoxicilina 500mg', categoria: 'medicamento', estoqueAtual: 40, tenant_id: T } },
    entries: e, atas: {}, users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
async function abrir(br, nome, role, hojeFalso, antes) {
  const user = { uid: 'u-' + nome.split(' ')[0], name: nome, role };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: nome, role, status: 'approved', tenant_id: T };
  const { pg, errs, ctx } = await H.preparar(br, o);
  await pg.addInitScript((h) => { try { if (h) localStorage.setItem('fc_retro_teste', h); } catch (e) {} }, hojeFalso);
  if (antes) await pg.addInitScript(antes);
  const rp = H.reactPaths();
  await pg.goto('file://' + path.join(H.ROOT, 'tests', 'lib', 'blank.html'));
  await pg.addScriptTag({ path: rp.react });
  await pg.addScriptTag({ path: rp.reactDom });
  await pg.evaluate(() => { window.XLSX = { utils: { book_new() {}, aoa_to_sheet() {}, book_append_sheet() {} }, writeFile() {} }; });
  await pg.addScriptTag({ path: path.join(H.ROOT, 'app.js') });
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => /^Abrir Plantão$/.test((x.innerText || '').trim())); if (b) b.click(); });
  await pg.waitForTimeout(1200);
  return { pg, errs, ctx, user };
}
const textos = (pg) => pg.evaluate(() => (document.querySelector('[data-fc="retro-slide"]') || {}).innerText || '');
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();

  // 1) dentro da janela: abre sozinha
  let { pg, errs, ctx } = await abrir(br, 'Ana Souza', 'farmaceutico', '2027-01-02');
  ok(!!(await pg.$('[data-fc="retro"]')), 'dentro da janela (31/12 a 20/01) a retrospectiva abre sozinha');
  let t = await textos(pg);
  ok(/Seu 2026 no FarmaControl/i.test(t) && /Ana/.test(t), 'abre com o primeiro nome da pessoa ' + t.replace(/\n/g, ' | '));
  const vistos = [t];
  for (let i = 0; i < 8; i++) { if (!(await pg.$('[data-fc="retro-compartilhar"]'))) { await pg.click('[data-fc="retro-prox"]'); await pg.waitForTimeout(150); vistos.push(await textos(pg)); } }
  const tudo = vistos.join(' || ').replace(/\n/g, ' ');
  ok(/Você registrou\s*7/i.test(tudo.replace(/\s+/g, ' ')) && /5 saídas e 2 entradas/.test(tudo), 'lançamentos da Ana: 7 (5 saídas e 2 entradas); o ajuste e o ano de 2025 não contam');
  ok(/presente em\s*6/i.test(tudo.replace(/\s+/g, ' ')), 'dias de trabalho da Ana: 6 (02, 09 e 16/03, 01/07 [duas saídas no mesmo dia], 05 e 06/09)');
  ok(/mais movimentado\s*Março/i.test(tudo.replace(/\s+/g, ' ')), 'mês mais movimentado: março');
  ok(/Dipirona 500mg/.test(tudo) && /30 unidades/.test(tudo), 'medicamento que mais passou pelas mãos: Dipirona (30 unidades)');
  ok(/a equipe\s*11/i.test(tudo.replace(/\s+/g, ' ')) && /68 unidades/.test(tudo), 'equipe: 11 lançamentos e 68 unidades dispensadas (soma de Ana e Bia, sem ajuste)');
  ok(!tudo.includes('Bia'), 'nenhum colega é citado pelo nome (sem ranking)');
  ok(/Feliz 2027/.test(tudo), 'termina com "Feliz 2027!"');
  ok(!!(await pg.$('[data-fc="retro-compartilhar"]')) && !!(await pg.$('[data-fc="retro-fim"]')), 'o último cartão tem Compartilhar e Fechar');

  // 2) compartilhar: usa o compartilhamento do aparelho com uma imagem PNG
  await pg.evaluate(() => { window.__comp = null; navigator.canShare = () => true; navigator.share = (d) => { window.__comp = { n: d.files.length, tipo: d.files[0] && d.files[0].type, tam: d.files[0] && d.files[0].size, nome: d.files[0] && d.files[0].name }; return Promise.resolve(); }; });
  await pg.click('[data-fc="retro-compartilhar"]'); await pg.waitForFunction(() => window.__comp || /Imagem salva|Não foi/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => {});
  const comp = await pg.evaluate(() => window.__comp);
  ok(!!comp && comp.n === 1 && comp.tipo === 'image/png' && comp.tam > 5000 && /retrospectiva/.test(comp.nome), 'Compartilhar entrega uma imagem PNG ao compartilhamento do aparelho ' + JSON.stringify(comp));
  // plano B: sem compartilhamento, baixa a imagem
  await pg.evaluate(() => { window.__baixou = 0; navigator.share = undefined; const o = URL.createObjectURL; URL.createObjectURL = function (b) { window.__baixou = b.size; return o.call(URL, b); }; });
  await pg.click('[data-fc="retro-compartilhar"]'); await pg.waitForFunction(() => window.__baixou > 0, null, { timeout: 8000 }).catch(() => {});
  ok((await pg.evaluate(() => window.__baixou)) > 5000, 'sem compartilhamento no aparelho, a imagem é baixada');
  // fechar e não voltar a abrir sozinha
  await pg.click('[data-fc="retro-fim"]'); await pg.waitForTimeout(300);
  ok(!(await pg.$('[data-fc="retro"]')), 'Fechar encerra a retrospectiva');
  const flag = await pg.evaluate(() => localStorage.getItem('fc_retro2026_u-Ana'));
  ok(flag === '1', 'fica guardado que a pessoa já viu (não abre de novo sozinha)');
  // reabrir por Meu Perfil
  await pg.evaluate(() => { const m = document.querySelector('[data-tour="nav-menu"]'); if (m) m.click(); });
  await pg.waitForTimeout(300);
  await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => /Meu Perfil/.test(x.innerText)); b && b.click(); });
  await pg.waitForTimeout(500);
  if (!(await pg.$('[data-fc="retro-abrir"]'))) await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('div')).find((x) => /Perfil/.test(x.innerText) && x.onclick); b && b.click(); });
  const temBotao = !!(await pg.$('[data-fc="retro-abrir"]'));
  ok(temBotao, 'Meu Perfil tem o botão "Ver minha retrospectiva 2026"');
  if (temBotao) { await pg.click('[data-fc="retro-abrir"]'); await pg.waitForTimeout(300); ok(!!(await pg.$('[data-fc="retro"]')), 'o botão reabre a retrospectiva'); }
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await ctx.close();

  // 3) fora da janela: não abre sozinha
  ({ pg, errs, ctx } = await abrir(br, 'Ana Souza', 'farmaceutico', '2027-02-10'));
  ok(!(await pg.$('[data-fc="retro"]')), 'fora da janela (depois de 20/01) não abre sozinha');
  await ctx.close();

  // 4) pessoa sem lançamentos: vê mensagem amigável e os números da equipe
  ({ pg, errs, ctx } = await abrir(br, 'Carla Nova', 'auxiliar', '2027-01-02'));
  ok(!!(await pg.$('[data-fc="retro"]')), 'conta sem lançamentos também recebe a retrospectiva');
  const v2 = [];
  for (let i = 0; i < 6; i++) { v2.push(await textos(pg)); if (await pg.$('[data-fc="retro-compartilhar"]')) break; await pg.click('[data-fc="retro-prox"]'); await pg.waitForTimeout(150); }
  const t2 = v2.join(' || ').replace(/\s+/g, ' ');
  ok(/Em 2027 eles aparecem aqui/.test(t2) && /a equipe\s*11/i.test(t2) && /Feliz 2027/.test(t2), 'sem lançamentos: mensagem de boas-vindas, números da equipe e Feliz 2027');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS (conta nova)');
  await ctx.close();
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

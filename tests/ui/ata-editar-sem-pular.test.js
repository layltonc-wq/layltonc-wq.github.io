// Gerenciar Atas: ao clicar em Editar numa ata grande, a tela NÃO pula pro fim da ata (antes o cursor ia sozinho pro campo de busca lá embaixo).
const H = require('../lib/harness.js');
const T = 'vicencia-pe';
function seed() {
  const itens = [], meds = {};
  for (let i = 1; i <= 78; i++) { itens.push({ num: String(i), descricao: 'Item ' + i, medicamentoId: 'm' + i, qtdTeto: 100, pedidoAcumulado: 10, vUnit: 1, unidade: 'CP' }); meds['m' + i] = { nome: 'Item ' + i, categoria: 'medicamento', estoqueAtual: 10, ataId: 'a2', tenant_id: T }; }
  const atas = { a1: { nome: 'Ata Um', categoria: 'medicamento', tenant_id: T, itens: itens.slice(0, 3) }, a2: { nome: 'Ata Grande', categoria: 'medicamento', tenant_id: T, itens }, a3: { nome: 'Ata Tres', categoria: 'medicamento', tenant_id: T, itens: itens.slice(0, 3) } };
  return { tenants: { [T]: { nome: 'Vicencia', ativo: true } }, medicamentos: meds, entries: {}, atas, users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 't1', name: 'Tec', role: 'tecnico' };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', email: 'x@x', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg } = await H.abrir(br, o);
  await pg.setViewportSize({ width: 390, height: 800 });
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  await pg.dispatchEvent('[data-tour="nav-menu"]','click'); await pg.dispatchEvent('.menu-drawer-item[data-tour="nav-previsao"]','click'); await pg.waitForTimeout(500);
  await pg.click('button.pill:has-text("Gerenciar Atas")'); await pg.waitForTimeout(500);
  // abre pastas
  for (const b of await pg.$$('button')) { const t = (await b.innerText()).trim(); if (/Medicamento/i.test(t) && /\(\d+\)|atas?/i.test(t)) { await b.click().catch(()=>{}); await pg.waitForTimeout(300); break; } }
  const btns = await pg.$$('button:has-text("✏️ Editar")');
  
  const alvo = btns[1] || btns[0];
  await alvo.scrollIntoViewIfNeeded(); await pg.waitForTimeout(200);
  const antes = await pg.evaluate(() => ({ y: window.scrollY, top: Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('✏️ Editar')) && 0 }));
  const posBtn = await alvo.evaluate(e => e.getBoundingClientRect().top);
  await alvo.evaluate(e => e.scrollIntoView({block:'center'})); await pg.waitForTimeout(200); const posBtn2 = await alvo.evaluate(e => e.getBoundingClientRect().top); await alvo.dispatchEvent('click'); await pg.waitForTimeout(600); 
  const y2 = await pg.evaluate(() => window.scrollY);
  const inp = await pg.$('[data-fc="ata-licitacao"]');
  const rect = inp ? await inp.evaluate(e => e.getBoundingClientRect().top) : null;
  
  ok(Math.abs(y2 - antes.y) < 200, 'a tela não pula ao clicar em Editar (rolagem mudou ' + (y2 - antes.y) + 'px)');
  ok(rect !== null && rect > 0 && rect < 800, 'os campos da ata (licitação/vigência) aparecem na tela, sem precisar rolar');
  ok(!(await pg.evaluate(() => { const a = document.activeElement; return a && a.getAttribute && a.getAttribute('data-fc') === 'ata-edit-busca'; })), 'o cursor não vai sozinho pro campo de busca do fim da ata');
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

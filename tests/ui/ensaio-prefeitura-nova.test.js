// ENSAIO DE IMPLANTAÇÃO: uma prefeitura NOVA (só o cadastro/ficha, sem nada no código) abre, navega por todas as abas e movimenta estoque
// sem aparecer nada de Vicência ou Itaquitinga, e tudo que ela grava leva o código da própria prefeitura.
const H = require('../lib/harness.js');
const T = 'delta-pe';
function seed() {
  const t0 = new Date(Date.now() - 20 * 864e5).toISOString();
  return { tenants: { [T]: { nome: 'Prefeitura Municipal de Delta', subtitulo: 'Secretaria Municipal de Saúde', cnpj: '11.222.333/0001-44', endereco: 'Rua das Flores, 10 - Delta - PE', cidadeUf: 'Delta/PE', ativo: true } },
    medicamentos: { m1: { nome: 'Dipirona 500mg', categoria: 'medicamento', estoqueAtual: 100, tenant_id: T }, m2: { nome: 'Amoxicilina 500mg', categoria: 'medicamento', estoqueAtual: 40, tenant_id: T } },
    entries: { e0: { medicamentoId: 'm1', medicamentoNome: 'Dipirona 500mg', tipo: 'entrada', quantidade: 100, lote: 'L1', validade: '12/2028', criadoEm: t0, date: t0.slice(0, 10), autorNome: 'Gestora Delta', tenant_id: T },
      e1: { medicamentoId: 'm2', medicamentoNome: 'Amoxicilina 500mg', tipo: 'entrada', quantidade: 40, lote: 'A1', validade: '10/2028', criadoEm: t0, date: t0.slice(0, 10), autorNome: 'Gestora Delta', tenant_id: T } },
    atas: { a1: { nome: 'Ata 001 - Fornecedor Delta', categoria: 'medicamento', tenant_id: T, itens: [{ num: '1', descricao: 'Dipirona 500mg', medicamentoId: 'm1', qtdTeto: 1000, pedidoAcumulado: 0, vUnit: 0.1, unidade: 'CP' }] } },
    users: {}, ubs: {}, ubs_periodos: {}, ubs_solicitacoes: {}, ubs_envios: {}, plantoes: {}, config: {}, reposicoes: {}, ubs_conferencias: {} };
}
const semAc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
(async () => {
  const { ok, fim } = H.verificador();
  const br = await H.launch();
  const user = { uid: 'g1', name: 'Gestora Delta', role: 'gestor' };
  const o = { store: seed(), uid: user.uid, tenant: T, user: Object.assign({ status: 'approved', tenant_id: T, homeTenant: T, color: '#1351B4', sessionTimeout: 12 }, user) };
  o.store.users[user.uid] = { name: user.name, role: user.role, status: 'approved', tenant_id: T };
  const { pg, errs } = await H.abrir(br, o);
  await pg.waitForSelector('[data-tour="nav-menu"]', { timeout: 15000 });
  const proibidos = ['vicencia', 'itaquitinga'];
  const vazou = [];
  const olha = async (rotulo) => { const t = semAc(await pg.evaluate(() => document.body.innerText)); proibidos.forEach((p) => { if (t.includes(p)) vazou.push(rotulo + ' -> ' + p); }); };
  await olha('início');
  ok(!!(await pg.$('.stat-card')), 'a tela inicial abre para a prefeitura nova');
  // percorre todas as abas do menu
  const nomes = await pg.evaluate(() => { document.querySelector('[data-tour="nav-menu"]').click(); return Array.from(document.querySelectorAll('.menu-drawer-item')).map((b) => (b.getAttribute('data-tour') || '') + '|' + b.innerText.trim().split('\n')[0]); });
  ok(nomes.length >= 8, 'o menu tem as abas principais (' + nomes.length + ')');
  for (let i = 0; i < nomes.length; i++) {
    const rotulo = nomes[i].split('|')[1] || ('aba ' + i);
    if (/sair/i.test(rotulo)) continue;
    await pg.evaluate((k) => { if (!document.querySelector('.menu-drawer-item')) document.querySelector('[data-tour="nav-menu"]').click(); const b = document.querySelectorAll('.menu-drawer-item')[k]; b && b.click(); }, i);
    await pg.waitForTimeout(450);
    await olha(rotulo);
  }
  ok(vazou.length === 0, 'nenhuma aba mostra nome de outra prefeitura (Vicência/Itaquitinga) ' + JSON.stringify(vazou));
  // movimenta o estoque: saída para o SUS
  await pg.evaluate(() => { const b = document.querySelector('[data-tour="nav-saida"]'); b && b.click(); });
  await pg.waitForTimeout(400);
  if (!(await pg.$('input[placeholder="Digite o nome do medicamento..."]'))) { await pg.evaluate(() => { const m = document.querySelector('[data-tour="nav-menu"]'); m && m.click(); }); await pg.waitForTimeout(200); await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('.menu-drawer-item')).find((x) => /Sa[ií]da/.test(x.innerText)); b && b.click(); }); await pg.waitForTimeout(400); }
  await pg.fill('input[placeholder="Digite o nome do medicamento..."]', 'Dipi'); await pg.waitForTimeout(300);
  await pg.click('text=Dipirona 500mg >> nth=0'); await pg.waitForTimeout(200);
  await pg.click('button:has-text("10") >> nth=0');
  await pg.click('button:has-text("Registrar saída para")'); await pg.waitForTimeout(600);
  const saidas = await pg.evaluate(() => Object.values(window.__store.entries).filter((e) => e.tipo === 'saida'));
  ok(saidas.length === 1 && saidas[0].tenant_id === T && saidas[0].quantidade === 10, 'a saída é gravada com o código da prefeitura nova (' + T + ')');
  const todos = await pg.evaluate(() => Object.values(window.__store).filter((c) => c && typeof c === 'object').flatMap((c) => Object.values(c)).filter((d) => d && d.tenant_id));
  ok(todos.every((d) => d.tenant_id === T), 'tudo que existe no banco do ensaio pertence a ' + T);
  // a ficha (nome da prefeitura) aparece onde o sistema mostra a identidade
  await pg.evaluate(() => { const m = document.querySelector('[data-tour="nav-menu"]'); m && m.click(); });
  await pg.waitForTimeout(200);
  await pg.evaluate(() => { const b = Array.from(document.querySelectorAll('button')).find((x) => /Meu Perfil/.test(x.innerText)); b && b.click(); });
  await pg.waitForTimeout(500);
  const perfil = await pg.evaluate(() => document.body.innerText);
  ok(/delta/i.test(perfil), 'o Meu Perfil mostra a prefeitura nova (Delta)');
  ok(errs.filter((e) => !e.includes('ERR_FAILED')).length === 0, 'sem erros JS ' + errs.join('|'));
  await fim(br);
})().catch((e) => { console.error(e); process.exit(2); });

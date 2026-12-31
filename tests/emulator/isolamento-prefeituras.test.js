// ISOLAMENTO ENTRE PREFEITURAS (3 cidades + uma de nome parecido): nenhuma conta enxerga, cria, altera ou apaga dados de outra prefeitura.
// Roda em TODAS as coleções que guardam dados de município. Toda cidade nova entra no mesmo molde (basta ser um tenant_id diferente).
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const fs = require('fs');
const A = 'alfa-pe', B = 'beta-pe', C = 'gama-pe', A2 = 'alfa-pe2'; // A2 parece com A: testa colisão de nome
const COLECOES = ['medicamentos', 'entries', 'conferencias', 'tratamentos_atb', 'pacientes_leite', 'retiradas_leite', 'pacientes_controlados', 'saidas_controladas',
  'plantoes', 'plantao_solicitacoes', 'plantao_convites', 'avisos', 'alertas', 'solicitacoes', 'notas_fiscais', 'vinculos_nfe', 'atas', 'divergencias',
  'pacientes_judiciais', 'retiradas_judiciais', 'logs_acesso', 'logs_contas', 'recebimentos', 'ubs', 'ubs_periodos', 'ubs_solicitacoes', 'ubs_envios',
  'reposicoes', 'medicos_crm', 'ubs_conferencias'];
(async () => {
  const env = await initializeTestEnvironment({ projectId: process.env.FC_PROJ, firestore: { host: 'localhost', port: 8085, rules: fs.readFileSync(require('path').resolve(__dirname, '..', '..', 'firestore.rules'), 'utf8') } });
  const papeis = ['gestor', 'tecnico', 'farmaceutico', 'auxiliar'];
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    for (const t of [A, B, C, A2]) {
      await d.doc('tenants/' + t).set({ nome: t, ativo: true });
      for (const p of papeis) await d.doc('users/' + p + '__' + t).set({ role: p, status: 'approved', tenant_id: t, name: p + ' de ' + t });
      for (const col of COLECOES) await d.doc(col + '/x__' + t).set({ tenant_id: t, nome: 'dado de ' + t, status: 'aberto', uid: 'gestor__' + t });
      await d.doc('config/destinos__' + t).set({ destinos: [t] });
      await d.doc('config/reldia__' + t + '__2026-01-01').set({ ok: 1 });
      await d.doc('_meta/entries_version__' + t).set({ v: 1, tenant_id: t });
      await d.doc('chamados_suporte/ch__' + t).set({ tenant_id: t, uid: 'gestor__' + t, status: 'aberto', texto: 'x' });
    }
    await d.doc('super_admins/root').set({ ok: true });
    await d.doc('config_avisos/principal').set({ senha: 'segredo' });
    await d.doc('erros_app/er1').set({ tenant_id: A, mensagem: 'x' });
  });
  let f = 0, n = 0;
  const ok = async (m, p) => { n++; try { await p; console.log('OK  ' + m); } catch (e) { console.log('FALHA ' + m + ' ' + String(e.message).slice(0, 90)); f++; } };
  const como = (papel, t, extra) => env.authenticatedContext(papel + '__' + t, Object.assign({ tenant_id: t, ativo: true }, extra || {})).firestore();
  const anon = env.unauthenticatedContext().firestore();

  // 1) Quem é de GAMA (qualquer cargo) não mexe em nada de ALFA, BETA nem ALFA2
  for (const col of COLECOES) {
    for (const papel of papeis) {
      const db = como(papel, C);
      for (const alvo of [A, B, A2]) {
        await ok(`[${col}] ${papel} de ${C} NÃO lê documento de ${alvo}`, assertFails(db.doc(col + '/x__' + alvo).get()));
        await ok(`[${col}] ${papel} de ${C} NÃO atualiza documento de ${alvo}`, assertFails(db.doc(col + '/x__' + alvo).update({ nome: 'invadido' })));
        await ok(`[${col}] ${papel} de ${C} NÃO apaga documento de ${alvo}`, assertFails(db.doc(col + '/x__' + alvo).delete()));
      }
    }
    const g = como('gestor', C);
    await ok(`[${col}] lista com filtro de ${A} é recusada para quem é de ${C}`, assertFails(g.collection(col).where('tenant_id', '==', A).get()));
    await ok(`[${col}] ninguém cria documento em nome de ${A} estando em ${C}`, assertFails(g.doc(col + '/novo').set({ tenant_id: A, nome: 'x', status: 'aberto' })));
    await ok(`[${col}] não dá para "mover" um documento de ${C} para ${A}`, assertFails(g.doc(col + '/x__' + C).update({ tenant_id: A })));
    await ok(`[${col}] sem login nada é lido`, assertFails(anon.doc(col + '/x__' + A).get()));
    await ok(`[${col}] sem login nada é criado`, assertFails(anon.doc(col + '/novo').set({ tenant_id: A })));
    await ok(`[${col}] conta ainda não aprovada (sem a marca "ativo") não lê nem os dados da própria cidade`, assertFails(env.authenticatedContext('pendente__' + C, { tenant_id: C }).firestore().doc(col + '/x__' + C).get()));
  }

  // 2) A própria cidade continua funcionando (garante que o teste acima não passa "à toa")
  for (const col of ['medicamentos', 'entries', 'atas', 'notas_fiscais', 'ubs']) {
    await ok(`[${col}] gestor de ${C} lê o documento da própria cidade`, assertSucceeds(como('gestor', C).doc(col + '/x__' + C).get()));
  }
  await ok(`gestor de ${C} cria medicamento da própria cidade`, assertSucceeds(como('gestor', C).doc('medicamentos/novo').set({ tenant_id: C, nome: 'Dipirona' })));
  await ok(`gestor de ${C} lista os medicamentos da própria cidade`, assertSucceeds(como('gestor', C).collection('medicamentos').where('tenant_id', '==', C).get()));

  // 3) Cadastro de usuários e ficha da prefeitura
  for (const papel of papeis) {
    for (const alvo of [A, B, A2]) {
      await ok(`[users] ${papel} de ${C} NÃO lê conta de ${alvo}`, assertFails(como(papel, C).doc('users/gestor__' + alvo).get()));
      await ok(`[users] ${papel} de ${C} NÃO muda cargo/aprovação de conta de ${alvo}`, assertFails(como(papel, C).doc('users/gestor__' + alvo).update({ role: 'tecnico' })));
      await ok(`[tenants] ${papel} de ${C} NÃO lê a ficha de ${alvo}`, assertFails(como(papel, C).doc('tenants/' + alvo).get()));
      await ok(`[tenants] ${papel} de ${C} NÃO altera a ficha de ${alvo}`, assertFails(como(papel, C).doc('tenants/' + alvo).update({ nome: 'x' })));
    }
    await ok(`[tenants] ${papel} de ${C} lê a ficha da própria cidade`, assertSucceeds(como(papel, C).doc('tenants/' + C).get()));
    await ok(`[tenants] ${papel} de ${C} NÃO altera a ficha da própria cidade (só o administrador)`, assertFails(como(papel, C).doc('tenants/' + C).update({ nome: 'x' })));
  }
  await ok(`[users] ninguém se muda para outra cidade (tenant_id do próprio cadastro)`, assertFails(como('gestor', C).doc('users/gestor__' + C).update({ tenant_id: A })));
  await ok(`[users] ninguém se promove de cargo`, assertFails(como('auxiliar', C).doc('users/auxiliar__' + C).update({ role: 'gestor' })));
  await ok(`[users] ninguém cria cadastro já aprovado`, assertFails(env.authenticatedContext('novo1').firestore().doc('users/novo1').set({ role: 'gestor', status: 'approved', tenant_id: C })));
  await ok(`[users] cadastro novo em cidade que não existe é recusado`, assertFails(env.authenticatedContext('novo2').firestore().doc('users/novo2').set({ role: 'auxiliar', status: 'pending', tenant_id: 'cidade-que-nao-existe' })));
  await ok(`[users] cadastro novo (pendente) em cidade que existe é aceito`, assertSucceeds(env.authenticatedContext('novo3').firestore().doc('users/novo3').set({ role: 'auxiliar', status: 'pending', tenant_id: C })));

  // 4) Configurações por cidade (nome do documento termina com __<cidade>), inclusive nome parecido (alfa-pe x alfa-pe2)
  for (const alvo of [A, B, A2]) {
    await ok(`[config] gestor de ${C} NÃO lê configuração de ${alvo}`, assertFails(como('gestor', C).doc('config/destinos__' + alvo).get()));
    await ok(`[config] gestor de ${C} NÃO grava configuração de ${alvo}`, assertFails(como('gestor', C).doc('config/destinos__' + alvo).set({ destinos: ['x'] })));
    await ok(`[config] gestor de ${C} NÃO lê relatório diário de ${alvo}`, assertFails(como('gestor', C).doc('config/reldia__' + alvo + '__2026-01-01').get()));
    await ok(`[_meta] gestor de ${C} NÃO lê nem grava versão do histórico de ${alvo}`, assertFails(como('gestor', C).doc('_meta/entries_version__' + alvo).set({ v: 99 })));
  }
  await ok(`[config] gestor de ${A} NÃO lê configuração de ${A2} (nome parecido)`, assertFails(como('gestor', A).doc('config/destinos__' + A2).get()));
  await ok(`[config] gestor de ${A2} NÃO lê configuração de ${A} (nome parecido)`, assertFails(como('gestor', A2).doc('config/destinos__' + A).get()));
  await ok(`[_meta] gestor de ${A2} NÃO grava a versão do histórico de ${A} (nome parecido)`, assertFails(como('gestor', A2).doc('_meta/entries_version__' + A).set({ v: 99 })));
  await ok(`[config] gestor de ${C} lê a configuração da própria cidade`, assertSucceeds(como('gestor', C).doc('config/destinos__' + C).get()));
  await ok(`[_meta] gestor de ${C} grava a versão do histórico da própria cidade`, assertSucceeds(como('gestor', C).doc('_meta/entries_version__' + C).set({ v: 2, tenant_id: C })));

  // 5) Suporte, erros e áreas só do administrador do FarmaControl
  await ok(`[chamados_suporte] gestor de ${C} NÃO lê chamado de outra cidade`, assertFails(como('gestor', C).doc('chamados_suporte/ch__' + A).get()));
  await ok(`[chamados_suporte] não abre chamado em nome de outra cidade`, assertFails(como('gestor', C).doc('chamados_suporte/n1').set({ tenant_id: A, uid: 'gestor__' + C, status: 'aberto', texto: 'x' })));
  await ok(`[erros_app] não registra erro em nome de outra cidade`, assertFails(como('gestor', C).doc('erros_app/n1').set({ tenant_id: A, mensagem: 'x' })));
  await ok(`[erros_app] gestor não lê os erros`, assertFails(como('gestor', C).doc('erros_app/er1').get()));
  await ok(`[config_avisos] gestor não lê a configuração de avisos (guarda senha de e-mail)`, assertFails(como('gestor', C).doc('config_avisos/principal').get()));
  await ok(`[avisos_estado] ninguém lê`, assertFails(como('gestor', C).doc('avisos_estado/x').get()));
  await ok(`[super_admins] gestor não se cadastra como administrador`, assertFails(como('gestor', C).doc('super_admins/gestor__' + C).set({ ok: true })));
  await ok(`[super_admins] ninguém lê a lista de administradores`, assertFails(como('gestor', C).doc('super_admins/root').get()));

  // 6) O administrador do FarmaControl (conta listada em super_admins) enxerga todas as cidades
  const adm = env.authenticatedContext('root', { tenant_id: C, ativo: true }).firestore();
  await ok(`administrador lê a ficha de qualquer cidade`, assertSucceeds(adm.doc('tenants/' + A).get()));
  await ok(`administrador cria uma prefeitura nova`, assertSucceeds(adm.doc('tenants/delta-pe').set({ nome: 'delta-pe', ativo: true })));

  console.log(`\n${n} verificações`);
  await env.cleanup();
  process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

// Isolamento entre prefeituras: gestor/técnico de uma prefeitura não consegue mudar o tenant_id de um cadastro
// (o próprio ou de outro usuário) para outra prefeitura, nem ler/gravar dados de outra prefeitura.
const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing');
const fs=require('fs');
(async()=>{
 const env=await initializeTestEnvironment({projectId:process.env.FC_PROJ,firestore:{host:'localhost',port:8085,rules:fs.readFileSync(require('path').resolve(__dirname,'..','..','firestore.rules'),'utf8')}});
 await env.withSecurityRulesDisabled(async c=>{const d=c.firestore();
  await d.doc('tenants/a-pe').set({ativo:true});await d.doc('tenants/b-pe').set({ativo:true});
  await d.doc('users/gA').set({role:'gestor',status:'approved',tenant_id:'a-pe'});
  await d.doc('users/tA').set({role:'tecnico',status:'approved',tenant_id:'a-pe'});
  await d.doc('users/auxA').set({role:'auxiliar',status:'approved',tenant_id:'a-pe'});
  await d.doc('users/gB').set({role:'gestor',status:'approved',tenant_id:'b-pe'});
  await d.doc('medicamentos/mB').set({tenant_id:'b-pe',nome:'X'});
  await d.doc('entries/eB').set({tenant_id:'b-pe',tipo:'entrada',medicamentoId:'mB'});});
 let f=0;const ok=async(m,p)=>{try{await p;console.log('OK  '+m);}catch(e){console.log('FALHA '+m+' '+e.message.slice(0,80));f++;}};
 const as=(uid,t)=>env.authenticatedContext(uid,{tenant_id:t,ativo:true}).firestore();
 await ok('gestor A não muda o próprio tenant_id para B',assertFails(as('gA','a-pe').doc('users/gA').update({tenant_id:'b-pe'})));
 await ok('técnico A não move usuário de A para B',assertFails(as('tA','a-pe').doc('users/auxA').update({tenant_id:'b-pe'})));
 await ok('gestor A não altera usuário de B',assertFails(as('gA','a-pe').doc('users/gB').update({role:'auxiliar'})));
 await ok('gestor A não apaga usuário de B',assertFails(as('gA','a-pe').doc('users/gB').delete()));
 await ok('gestor A não lê usuário de B',assertFails(as('gA','a-pe').doc('users/gB').get()));
 await ok('gestor A não lê medicamento de B',assertFails(as('gA','a-pe').doc('medicamentos/mB').get()));
 await ok('consulta de entries sem filtro de tenant é negada',assertFails(as('gA','a-pe').collection('entries').get()));
 await ok('gestor A não cria movimentação com tenant B',assertFails(as('gA','a-pe').doc('entries/x').set({tenant_id:'b-pe',tipo:'entrada',quantidade:1})));
 await ok('gestor A aprova usuário da própria prefeitura (mantém tenant)',assertSucceeds(as('gA','a-pe').doc('users/auxA').update({status:'approved',acessoLocal:'caf'})));
 await env.cleanup();process.exit(f?1:0);
})();

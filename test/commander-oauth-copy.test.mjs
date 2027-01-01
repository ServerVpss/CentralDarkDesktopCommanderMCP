import test from 'node:test';
import assert from 'node:assert/strict';
import {commanderOAuthConsentBody,commanderOAuthRecoveryBody} from '../src/commander-oauth-consent-html.ts';

const devices=[{id:'device',name:'Casa',bindingMode:'persistent',allowedTools:['list_processes'],policySet:[{tool:'list_processes'}]}];
for(const scope of ['mcp.read','mcp.tools']) {
 test(`${scope}: consentimento identifica somente o cliente informado e preserva controles`,()=>{
  for(const app of ['seu aplicativo','ChatGPT','<cliente>']) {
   const html=commanderOAuthConsentBody(scope,'user@example.invalid',devices,'ticket','csrf',app);
   assert.match(html,new RegExp('Autorizar '+(app==='<cliente>'?'&lt;cliente&gt;':app)));
   assert.equal(html.includes('ChatGPT'),app==='ChatGPT');
   assert.match(html,/name="ticket" value="ticket"/);
   assert.match(html,/name="csrf" value="csrf"/);
   assert.match(html,/name="decision" value="deny" formnovalidate/);
  }
 });
}
test('recuperação sem identidade validada não atribui cliente',()=>{
 const html=commanderOAuthRecoveryBody();
 assert.doesNotMatch(html,/ChatGPT/);
 assert.match(html,/aplicativo que iniciou a conexão/);
 assert.match(html,/Nenhuma nova autorização foi concedida/);
});
test('cliente omitido usa nome neutro',()=>assert.doesNotMatch(commanderOAuthConsentBody('mcp.read','x',devices,'t','c'),/ChatGPT/));

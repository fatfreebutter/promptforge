import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { startWebServer } from '../src/web/server.mjs';
import { selectGuardedCandidate, optimizeGuardedPrompt } from '../src/core/guarded.mjs';

const run = args => spawnSync(process.execPath, ['./bin/promptforge.mjs', ...args], {encoding:'utf8'});
test('v2 CLI guard detects polarity change, strict exit code is 2', () => {
  const result = run(['guard','Fix login. Do not change API.','--against','Fix login. Change API.','--json','--strict']);
  assert.equal(result.status,2,result.stderr); const payload=JSON.parse(result.stdout);
  assert.equal(payload.verdict,'review'); assert.ok(payload.checks.some(c=>c.status==='changed'));
});
test('v2 CLI Relay produces capsule without a native session claim', () => {
  const result = run(['relay','{"goal":"Fix login","pending":["test"]}','--json']);
  assert.equal(result.status,0,result.stderr); const payload=JSON.parse(result.stdout);
  assert.equal(payload.schema,'promptforge.relay'); assert.equal(payload.provenance,'user-supplied-unverified');
});
test('v2 CLI Bench reports genuine estimates and no model consumption', () => {
  const result=run(['bench','--json']);assert.equal(result.status,0,result.stderr);
  const payload=JSON.parse(result.stdout); assert.equal(payload.tokenCountType,'heuristic-estimate'); assert.ok(payload.summary.cases>0); assert.ok(payload.summary.guardedEstimatedTokens<=payload.summary.originalEstimatedTokens); assert.ok(payload.summary.guardedFallbacks>0);
});
test('v2 guarded gate keeps original verbatim on drift or expansion', async () => {
  const original='Fix login. Do not change the API.';
  const rejected=selectGuardedCandidate(original,{optimizedPrompt:'Fix login. Change the API.',metrics:{}});
  assert.equal(rejected.gate.decision,'original'); assert.equal(rejected.optimizedPrompt,original);
  const output=await optimizeGuardedPrompt(original);
  assert.ok(output.metrics.optimizedTokens <= output.metrics.rawTokens);
  assert.equal(output.gate.decision,'original'); assert.equal(output.optimizedPrompt,original);
});
test('v2 local website serves each browser module and rejects arbitrary file paths', async t => {
  let started; try{started=await startWebServer({port:0});}catch(error){if(['EACCES','EPERM'].includes(error.code)){t.skip(error.code);return;}throw error;}
  try {
    const homepage=await fetch(started.url); const html=await homepage.text(); assert.match(html,/Run offline benchmark/); assert.doesNotMatch(html,/60–80%/);
    const studio=await (await fetch(started.url+'/studio.html')).text(); assert.match(studio,/id="guard"/);assert.match(studio,/id="relay"/);assert.match(studio,/id="bench"/);
    for (const name of ['index','analyzer','formatters','personas','llm','guard','relay','bench','guarded']) {
      const response=await fetch(`${started.url}/core/${name}.mjs`);assert.equal(response.status,200,name);assert.match(response.headers.get('content-type'),/javascript/);
    }
    assert.equal((await fetch(started.url+'/core/secret.mjs')).status,404);
  } finally {await new Promise(resolve=>started.server.close(resolve));}
});

test('v2 MCP tools invoke real Guard, Relay and Bench engines', () => {
  const requests=[
    {jsonrpc:'2.0',id:1,method:'tools/list'},
    {jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'guard_prompt',arguments:{original:'Do not change API.',candidate:'Change API.'}}},
    {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'create_relay',arguments:{handoff:{goal:'Fix login'},target:'gemini'}}},
    {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'benchmark_prompts',arguments:{}}},
  ];
  const res=spawnSync(process.execPath,['./src/mcp/server.mjs'],{input:requests.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8'});
  assert.equal(res.status,0,res.stderr);const output=res.stdout.trim().split('\n').map(line=>JSON.parse(line));const byId=new Map(output.map(x=>[x.id,x]));
  const tools=byId.get(1).result.tools.map(t=>t.name);for(const name of ['guard_prompt','create_relay','benchmark_prompts']) assert.ok(tools.includes(name));
  const body=id=>JSON.parse(byId.get(id).result.content[0].text);
  assert.equal(body(2).verdict,'review');assert.equal(body(3).capsule.goal,'Fix login');assert.equal(body(4).tokenCountType,'heuristic-estimate');
});

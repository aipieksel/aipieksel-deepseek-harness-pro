import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cliFailure,generate,parseReply,responseSchemaFor,requestText,runProcess,validatedReply} from '../lib/cli-adapter.js';

test('response schema admits only supplied tool names, including no-tool requests',()=>{
  const schema=responseSchemaFor([{name:'read'},{name:'skill'}]);
  assert.deepEqual(schema.properties.toolCalls.items.properties.name.enum,['read','skill']);
  assert.equal(responseSchemaFor([]).properties.toolCalls.maxItems,0);
  assert.throws(()=>parseReply({text:'',toolCalls:[{name:'read_file',arguments:'{}'}]},[{name:'read'}]),/unavailable tool/);
});

test('Grok process receives verbatim full history and the authoritative tool catalog',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ap-cli-test-'));
  const previous=process.env.HARNESS_PRO_GROK;
  try {
    const fake=join(dir,'grok'),capture=join(dir,'capture.json');
    await writeFile(fake,`#!${process.execPath}\nconst fs=require('node:fs');const args=process.argv.slice(2);fs.writeFileSync(${JSON.stringify(capture)},JSON.stringify({args,backendSearch:process.env.GROK_BACKEND_SEARCH,prompt:fs.readFileSync(args[args.indexOf('--prompt-file')+1],'utf8')}));console.log(JSON.stringify({structuredOutput:{text:'retained result',toolCalls:[]}}));`,{mode:0o700});
    process.env.HARNESS_PRO_GROK=fake;
    const options={provider:'grok-cli',model:'grok-4.7',tools:[{name:'read'}],messages:[{role:'user',content:[{type:'text',text:'long history '.repeat(30000)}]},{role:'tool',content:[{type:'tool-result',toolCallId:'loaded-skill',content:[{type:'text',text:'Skill already loaded: PROOF-538'}]}]}]};
    assert.equal((await generate(options)).text,'retained result');
    const result=JSON.parse(await readFile(capture,'utf8'));
    assert(result.args.includes('--verbatim'));
    assert(result.args.includes('--no-subagents'));
    assert(result.args[result.args.indexOf('--disallowed-tools')+1].includes('read_file'));
    assert(result.prompt.startsWith(requestText(options)));
    assert.equal(result.backendSearch,'0');
    assert(result.prompt.includes('PROOF-538'));
    assert.deepEqual(JSON.parse(result.args[result.args.indexOf('--json-schema')+1]).properties.toolCalls.items.anyOf[0].properties.name.enum,['read']);
    // Temporary payloads are removed on successful completion.
    await assert.rejects(readFile(result.args[result.args.indexOf('--prompt-file')+1]),{code:'ENOENT'});
  } finally {
    if(previous===undefined)delete process.env.HARNESS_PRO_GROK;else process.env.HARNESS_PRO_GROK=previous;
    await rm(dir,{recursive:true,force:true});
  }
});


test('complete Grok envelopes and structured argument objects normalize without changing content',()=>{
  const tools=[{name:'read'}];
  const reply={text:'next',toolCalls:[{name:'read',arguments:{file_path:'/tmp/a "quoted" name.md',limit:200}}]};
  for(const envelope of [reply,{structuredOutput:reply},{structured_output:JSON.stringify(reply)},{result:JSON.stringify(reply)},{text:JSON.stringify(reply),stopReason:'end_turn'}]) {
    const result=parseReply(JSON.stringify(envelope),tools);
    assert.deepEqual(JSON.parse(result.toolCalls[0].arguments),reply.toolCalls[0].arguments);
  }
  // A malformed structured result must not fall back to a conflicting text payload.
  assert.throws(()=>parseReply({structuredOutput:null,text:JSON.stringify(reply)},tools),e=>e.code==='CLI_PROTOCOL_ERROR');
});

test('malformed multi-tool batch is rejected in full, including the observed nested JSON fault',()=>{
  const tools=[{name:'read'},{name:'grep'}];
  const broken={text:'read planning files',toolCalls:[{name:'read',arguments:'{"file_path":"/tmp/planner.md"}'},{name:'grep',arguments:'{"pattern":"controls","head_limit":80}},{"'}]};
  assert.throws(()=>parseReply({structuredOutput:broken},tools),e=>e.code==='CLI_PROTOCOL_ERROR');
  for(const invalid of ['', '{"text":', {text:'next',toolCalls:[null]}, {text:'next',toolCalls:[{name:'read',arguments:[]}]}])assert.throws(()=>parseReply(invalid,tools),e=>e.code==='CLI_PROTOCOL_ERROR');
});

test('protocol correction retries once before dispatch and never retries process failures or cancellation',async()=>{
  let attempts=[];
  const reply=await validatedReply(async n=>{attempts.push(n);return n===0?'broken':{text:'ok',toolCalls:[{name:'read',arguments:{file_path:'/tmp/x'}}]};},[{name:'read'}]);
  assert.deepEqual(attempts,[0,1]);assert.equal(reply.toolCalls.length,1);
  attempts=[];await assert.rejects(validatedReply(async n=>{attempts.push(n);return '{}';},[]),e=>e.code==='CLI_PROTOCOL_ERROR');assert.deepEqual(attempts,[0,1]);
  attempts=[];await assert.rejects(validatedReply(async n=>{attempts.push(n);throw Error('process failed');},[]),/process failed/);assert.deepEqual(attempts,[0]);
  const controller=new AbortController();attempts=[];
  await assert.rejects(validatedReply(async n=>{attempts.push(n);controller.abort(Error('cancelled'));return '{}';},[],controller.signal),/cancelled/);assert.deepEqual(attempts,[0]);
});

test('Codex usage-limit stderr becomes one actionable failure instead of startup log noise',()=>{
  const stderr = [
    '2026-11-30T17:26:39.454872Z WARN codex_rollout::list: state db discrepancy during find_thread_path_by_id_str_in_subdir: falling_back',
    '2026-11-30T17:26:49.826828Z WARN codex_skills_extension::loader::metadata: ignoring file:///Users/example/agents/openai.yaml: invalid openai.yaml',
    '2026-11-30T17:26:56.062485Z WARN codex_core::session::startup_prewarm: startup websocket prewarm setup failed: You’ve hit your usage limit. Visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 5th, 2026 5:15 AM.',
  ].join('\n');
  const failure = cliFailure(1, stderr, 'Codex CLI');
  assert.equal(failure.code, 'CLI_USAGE_LIMIT');
  assert.match(failure.message, /Codex CLI usage limit reached/);
  assert.match(failure.message, /Retry at Dec 5th, 2026 5:15 AM/);
  assert.match(failure.message, /Switch the cleanup provider/);
  assert.doesNotMatch(failure.message, /state db discrepancy|openai\.yaml/);
});

test('ordinary CLI failures retain the useful diagnostic and redact keys',()=>{
  const failure = cliFailure(1, 'WARN noisy startup line\nERROR: model unavailable\nkey sk-secret-value', 'Codex CLI');
  assert.equal(failure.code, 'CLI_FAILED');
  assert.match(failure.message, /ERROR: model unavailable/);
  assert.doesNotMatch(failure.message, /sk-secret-value/);
});

test('runProcess reports the usage limit without retrying the CLI',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ap-cli-usage-'));
  try {
    const fake=join(dir,'codex');
    await writeFile(fake,`#!${process.execPath}\nprocess.stderr.write("2026-11-30T17:26:56Z WARN startup: You’ve hit your usage limit. Try again at Dec 5th, 2026 5:15 AM.\\n");process.exit(1);`,{mode:0o700});
    await assert.rejects(runProcess(fake,[],{cliLabel:'Codex CLI'}),e=>e.code==='CLI_USAGE_LIMIT'&&/Retry at Dec 5th, 2026 5:15 AM/.test(e.message)&&/Codex CLI usage limit/.test(e.message));
  } finally { await rm(dir,{recursive:true,force:true}); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { session,parseArgs,toolList,call } from '../lib/session.mjs';
const binary=fileURLToPath(new URL('../bin/letsgogo-mcp.mjs',import.meta.url));
test('exact five tools with valid bounded arguments',()=>{
  assert.equal(toolList.length,5);assert.deepEqual(parseArgs('game_status',{}),{action:'status',args:{}});
  for(const [name,args] of [['game_status',{bad:1}],['game_move',{epoch:2,x:2,z:0,ms:60}],['game_move',{epoch:0,x:0,z:0,ms:501}],['game_choose',{epoch:0,choice:'other'}],['game_stop',{epoch:-1}],['other',{}]])assert.throws(()=>parseArgs(name,args));
  assert.equal(parseArgs('game_move',{epoch:3,x:0,z:-1,ms:500}).action,'move');
});
test('session origin rejects network destinations, credentials, query and lookalikes',async()=>{
  for(const url of ['http://localhost:6789','https://127.0.0.1:6789','http://127.0.0.1:1@127.0.0.1','http://127.0.0.1:0','http://127.0.0.1:65536','http://127.0.0.1:9/tool','http://127.0.0.1:9?x=1','http://example.org:9','http://127.1:123'])await assert.rejects(session(null,{LETSGOGO_COUCH_URL:url,LETSGOGO_COUCH_TOKEN:'x'.repeat(32)}));
  await assert.rejects(session('relative.json',{}));
  await assert.rejects(session('//network/remote/share.json',{}));
  await assert.rejects(session(null,{LETSGOGO_COUCH_URL:'http://127.0.0.1:7',LETSGOGO_COUCH_TOKEN:'x'}));
});
async function withFake(run){
 const token=randomBytes(32).toString('hex'), calls=[];
 const server=http.createServer(async(req,res)=>{
   const chunks=[];for await(const p of req)chunks.push(p);
   const payload=JSON.parse(Buffer.concat(chunks).toString());
   calls.push({path:req.url,method:req.method,authorized:req.headers.authorization==='Bearer '+token,action:payload.action});
   if(req.headers.authorization!=='Bearer '+token){res.writeHead(403);res.end('{}');return;}
   if(payload.action==='choose'){res.writeHead(409);res.end('{}');return;}
   if(payload.action==='open_choice'){res.writeHead(307,{location:'http://127.0.0.1:1/should-not-be-requested'});res.end();return;}
   res.end(JSON.stringify(payload.action==='status'?{connected:true,state:{mode:'ai',epoch:7,paused:false,p2:{x:1,z:2},phase:'play'}}:{accepted:true,epoch:7}));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const p=server.address().port, dir=await mkdtemp(path.join(os.tmpdir(),'letsgogo-adapter-test-')),file=path.join(dir,'mcp-config.json');
 try{
  await writeFile(file,JSON.stringify({mcpServers:{letsgogo:{command:'NOT-A-PROGRAM',args:['do-not-execute'],env:{LETSGOGO_COUCH_URL:'http://127.0.0.1:'+p,LETSGOGO_COUCH_TOKEN:token}}}}),{mode:0o600});
  await run({token,port:p,file,calls});
 }finally{await new Promise(r=>server.close(r));await rm(file,{force:true});await rm(dir,{recursive:true,force:true});}
}
test('real stdio handshake, tools and HTTP transport against isolated game stub',async()=>{
 await withFake(async({token,file,calls})=>{
  const child=spawn(process.execPath,[binary,'--session-file',file],{stdio:['pipe','pipe','pipe']});
  let stdout='',stderr='';child.stdout.on('data',x=>stdout+=x);child.stderr.on('data',x=>stderr+=x);
  const closed=once(child,'close');const requests=[
   {id:0,method:'tools/list'}, {id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}}, {method:'notifications/initialized'},
   {id:2,method:'tools/list'},{id:3,method:'tools/call',params:{name:'game_status',arguments:{}}},
   {id:4,method:'tools/call',params:{name:'game_move',arguments:{epoch:7,x:1,z:0,ms:250}}},
   {id:5,method:'tools/call',params:{name:'game_choose',arguments:{epoch:7,choice:'burst'}}},
   {id:6,method:'tools/call',params:{name:'game_open_choice',arguments:{epoch:7}}}
  ];
  child.stdin.end(requests.map(q=>JSON.stringify({jsonrpc:'2.0',...q})).join('\n')+'\n');
  assert.equal((await closed)[0],0);const r=stdout.trim().split('\n').map(l=>JSON.parse(l));
  assert.equal(r[0].error.code,-32002);assert.equal(r[1].result.protocolVersion,'2025-11-25');assert.equal(r[2].result.tools.length,5);
  assert.equal(JSON.parse(r[3].result.content[0].text).state.epoch,7);assert.equal(JSON.parse(r[4].result.content[0].text).accepted,true);
  assert.equal(r[5].result.isError,true);assert.match(r[6].result.content[0].text,/307/);
  assert.ok(calls.every(c=>c.authorized&&c.path==='/__couch/tool'&&c.method==='POST'));assert.equal(calls.length,4);
  assert.equal((stdout+stderr).includes(token),false);
 });
});
test('wrong session fails cleanly and does not print bearer value',async()=>{
 await withFake(async({port})=>{const wrong=randomBytes(32).toString('hex');await assert.rejects(call({port,token:wrong},parseArgs('game_status')),e=>!e.message.includes(wrong)&&/rejected/.test(e.message));});
});

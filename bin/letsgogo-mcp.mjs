#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { session,versions,toolList,parseArgs,call } from '../lib/session.mjs';
const a=process.argv.slice(2);
if(a[0]==='--help'){
  console.log('letsgogo-mcp [--session-file <absolute path to the current game-issued mcp-config.json>]');process.exit(0);
}
if(a.length&&!(a.length===2&&a[0]==='--session-file'&&a[1])){
  console.error('Invalid command line. Use --help.');process.exit(2);
}
let auth,phase=0;
const out=(o)=>process.stdout.write(JSON.stringify(o)+'\n');
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false})){
  let q;
  try{if(line.length>32768)throw Error();q=JSON.parse(line);}catch{out({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});continue;}
  if(!q||q.jsonrpc!=='2.0'||typeof q.method!=='string'){out({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}});continue;}
  if(!Object.hasOwn(q,'id')){if(q.method==='notifications/initialized'&&phase===1)phase=2;continue;}
  const ok=result=>out({jsonrpc:'2.0',id:q.id,result}), err=(code,message)=>out({jsonrpc:'2.0',id:q.id,error:{code,message}});
  if(q.method==='ping'){ok({});continue;}
  if(q.method==='initialize'){
    if(phase!==0||typeof q.params?.protocolVersion!=='string'){err(-32602,'Invalid initialization');continue;}
    phase=1;ok({protocolVersion:versions.includes(q.params.protocolVersion)?q.params.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:'letsgogo-mcp',version:'0.1.0'}});continue;
  }
  if(phase!==2){err(-32002,'Initialize first');continue;}
  if(q.method==='tools/list'){ok({tools:toolList});continue;}
  if(q.method!=='tools/call'){err(-32601,'Method not found');continue;}
  let body;try{body=parseArgs(q.params?.name,q.params?.arguments);}catch(e){err(-32602,e.message);continue;}
  try{auth??=await session(a[1],process.env);const r=await call(auth,body);ok({content:[{type:'text',text:JSON.stringify(r)}]});}
  catch(e){ok({isError:true,content:[{type:'text',text:e.message}]});}
}

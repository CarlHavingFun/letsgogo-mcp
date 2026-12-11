import { readFile, stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import http from 'node:http';

export const versions = ['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const epoch = {type:'integer', minimum:0, description:'Current epoch from game_status, never a cached or guessed value.'};
const axis = {type:'number', minimum:-1, maximum:1};
const schema = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const catalog={
  status:['Read connection, game phase, epoch, P2 position and available choices.', {}],
  move:['Move only P2 on the world X/Z plane for at most 500 ms.', {epoch,x:axis,z:axis,ms:{type:'integer',minimum:1,maximum:500}}],
  stop:['Stop P2 movement while playing.', {epoch}],
  open_choice:['Open P2 stance choice; both players pause.', {epoch}],
  choose:['Select a displayed P2 stance. Never controls a P1 choice.', {epoch,choice:{type:'string',enum:['steady','burst','guard']}}]
};
export const toolList=Object.entries(catalog).map(([k,[description,p]])=>({name:'game_'+k,description,inputSchema:schema(p)}));
export function parseArgs(name,args={}) {
  const def=toolList.find(x=>x.name===name);
  if(!def||args===null||typeof args!=='object'||Array.isArray(args))throw Error('Unknown tool or invalid arguments');
  const props=def.inputSchema.properties;
  if(Object.keys(args).length!==Object.keys(props).length||Object.keys(args).some(k=>!Object.hasOwn(props,k)))throw Error('Arguments do not match tool schema');
  for(const [k,s] of Object.entries(props)){
    const v=args[k];
    if(s.type==='string'?!s.enum.includes(v):
      (!Number.isFinite(v)||(s.type==='integer'&&!Number.isSafeInteger(v))||v<s.minimum||(s.maximum!==undefined&&v>s.maximum)))throw Error('Invalid '+k);
  }
  return {action:name.slice(5),args};
}
// Read just two session properties; launcher-supplied command/args are never executed.
// Pin one session for the entire MCP process rather than silently switching between games.
export async function session(file,env){
  let pair=env;
  if(file){
    if(!isAbsolute(file))throw Error('Session file must be an absolute local path');
    if(/^(?:\\\\|\/\/)/.test(file))throw Error('Network session paths are not supported');
    try{
      const meta=await stat(file);
      if(!meta.isFile()||meta.size>32768)throw Error();
      const doc=JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
      pair=doc?.mcpServers?.letsgogo?.env;
    } catch {throw Error('Session file unavailable or invalid; obtain a fresh configuration from the game');}
  }
  const url=pair?.LETSGOGO_COUCH_URL, token=pair?.LETSGOGO_COUCH_TOKEN;
  const match=typeof url==='string'&&/^http:\/\/127\.0\.0\.1:(\d{1,5})\/?$/.exec(url);
  if(!match||+match[1]<1||+match[1]>65535||typeof token!=='string'||!/^[a-zA-Z0-9._~-]{32,256}$/.test(token))
    throw Error('A valid game-issued loopback session is required');
  return {port:+match[1],token};
}
export function call(s,body){
  return new Promise((resolve,reject)=>{
    // Node's native HTTP client, no proxy, no redirect, no browser or desktop automation.
    const req=http.request({hostname:'127.0.0.1',port:s.port,path:'/__couch/tool',method:'POST',
      agent:false,headers:{'content-type':'application/json','authorization':'Bearer '+s.token}},
      res=>{
        let n=0,buf=[];
        res.on('data',part=>{n+=part.length;if(n>32768){res.destroy();reject(Error('Invalid game response'));return;}buf.push(part);});
        res.on('error',()=>reject(Error('Game response interrupted')));
        res.on('end',()=>{
          const fail=msg=>reject(Error(msg));
          if(res.statusCode===403)return fail('Game rejected this session; reconnect with a fresh configuration');
          if(res.statusCode===409)return fail('Game state changed, P2 unavailable, or P1 owns the choice; read game_status');
          if(res.statusCode!==200)return fail('Game rejected the request (HTTP '+res.statusCode+')');
          try{
            const value=JSON.parse(Buffer.concat(buf).toString('utf8'));
            if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
            if(body.action==='status'&&typeof value.connected!=='boolean')throw Error();
            if(body.action!=='status'&&value.accepted!==true)throw Error();
            resolve(value);
          }catch{fail('Invalid game response');}
        });
      });
    const timer=setTimeout(()=>req.destroy(Error('timeout')),1800);
    req.once('close',()=>clearTimeout(timer));
    req.on('error',()=>reject(Error('Game unavailable; open a compatible local Player + AI session')));
    req.end(JSON.stringify(body));
  });
}

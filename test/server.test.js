import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createApp,validateRelease,prepareHandoff} from '../src/server.js';
const token='test-secret-over-32-characters-secure';
const release={title:'ZeroX Test Single',releaseType:'single',primaryArtist:'The Real ZeroX',rightsReviewConfirmed:true,tracks:[{title:'Test Track',audioFilename:'master.wav',songwriters:['Composer One'],explicit:false}]};
async function fixture(opts={}){
 const app=createApp({token,...opts});app.listen(0,'127.0.0.1');await once(app,'listening');
 return {app,base:'http://127.0.0.1:'+app.address().port};
}
async function rpc(base,method,params,key=token){
 return fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method,...(params?{params}:{})})});
}
test('health and bearer authorization',async t=>{
 const {app,base}=await fixture();t.after(()=>app.close());
 assert.equal((await fetch(base+'/healthz')).status,200);
 assert.equal((await rpc(base,'ping',undefined,'wrong')).status,401);
 assert.equal((await rpc(base,'ping',undefined,null)).status,401);
 assert.equal((await rpc(base,'ping')).status,200);
 assert.equal((await fetch(base+'/mcp',{headers:{authorization:'Bearer '+token}})).status,405);
});
test('initialize, tool discovery, and release handoff',async t=>{
 const {app,base}=await fixture();t.after(()=>app.close());
 const init=await(await rpc(base,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'tests',version:'1'},capabilities:{}})).json();
 assert.equal(init.result.protocolVersion,'2025-11-25');
 const list=await(await rpc(base,'tools/list')).json();assert.equal(list.result.tools.length,3);
 const result=await(await rpc(base,'tools/call',{name:'prepare_manual_handoff',arguments:release})).json();
 const payload=JSON.parse(result.result.content[0].text);
 assert.equal(payload.prepared,true);assert.equal(payload.releaseManifest.noPublishingPerformed,true);
});
test('invalid metadata and rights gate',()=>{
 assert.equal(validateRelease({}).valid,false);
 assert.equal(prepareHandoff({...release,rightsReviewConfirmed:false}).prepared,false);
});
test('malformed JSON, unknown tool, origin policy, oversized payload',async t=>{
 const {app,base}=await fixture({allowedOrigins:['https://chatgpt.com']});t.after(()=>app.close());
 const malformed=await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:'{'});
 assert.equal(malformed.status,400);
 const unknown=await(await rpc(base,'tools/call',{name:'dangerous_publish'})).json();
 assert.equal(unknown.error.code,-32602);
 const badOrigin=await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json','origin':'https://untrusted.example'},body:'{}'});
 assert.equal(badOrigin.status,403);
 const oversize=await fetch(base+'/mcp',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:' '.repeat(270000)});
 assert.equal(oversize.status,413);
});
test('no token fails closed',async t=>{
 const app=createApp({token:''});app.listen(0,'127.0.0.1');await once(app,'listening');t.after(()=>app.close());
 const response=await fetch('http://127.0.0.1:'+app.address().port+'/healthz');assert.equal(response.status,503);
});

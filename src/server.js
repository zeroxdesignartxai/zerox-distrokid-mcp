import { prepareSunoDraft, sunoInputSchema } from './suno-bridge.js';
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const VERSION = '0.4.0';
const protocolVersion = '2025-11-25';
const schema = {type:'object',additionalProperties:false,required:['title','primaryArtist','releaseType','tracks'],properties:{
 title:{type:'string'},primaryArtist:{type:'string'},releaseType:{enum:['single','ep','album']},
 rightsReviewConfirmed:{type:'boolean'},artworkFilename:{type:'string'},releaseDate:{type:'string'},
 tracks:{type:'array',minItems:1,maxItems:40,items:{type:'object',required:['title','audioFilename','songwriters','explicit'],properties:{title:{type:'string'},audioFilename:{type:'string'},songwriters:{type:'array',items:{type:'string'}},explicit:{type:'boolean'}}}}
}};
const tools=[
 {name:'get_release_capabilities',description:'Explain supported metadata-only features and explicitly unavailable DistroKid upload, account access, and publishing.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
 {name:'validate_release_metadata',description:'Validate user-provided song metadata before manual distribution handoff. Does not inspect media or verify legal rights.',inputSchema:schema},
 {name:'prepare_suno_release_draft',description:'Convert caller-supplied Suno library clip metadata into a draft release with missing requirements; no Suno API calls, downloads, DistroKid uploads, or publishing.',inputSchema:sunoInputSchema},
 {name:'prepare_manual_handoff',description:'Prepare reviewable JSON and CSV metadata for manual DistroKid entry; requires user-confirmed rights review; never publishes.',inputSchema:schema}
].map(t=>({...t,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}}));
const trim=x=>typeof x==='string'?x.trim():'';
const csv=x=>{const s=String(x??'');const safe=/^\s*[=+@\-\t\r]/.test(s)?"'"+s:s;return '"'+safe.replaceAll('"','""')+'"';};
export function validateRelease(r){
 const errors=[],warnings=[];
 if(!r||typeof r!=='object'||Array.isArray(r)) return {valid:false,errors:['Release must be an object.'],warnings,checks:{audioInspected:false,artworkInspected:false,rightsVerified:false,distroKidConnected:false}};
 for(const k of ['title','primaryArtist'])if(!trim(r[k])||trim(r[k]).length>200)errors.push(k+' must have 1 to 200 characters.');
 if(!['single','ep','album'].includes(r.releaseType))errors.push('releaseType must be single, ep, or album.');
 if(r.releaseDate&&!/^\d{4}-\d{2}-\d{2}$/.test(r.releaseDate))errors.push('releaseDate must be YYYY-MM-DD.');
 if(!Array.isArray(r.tracks)||r.tracks.length<1||r.tracks.length>40)errors.push('Provide 1 to 40 tracks.');
 else r.tracks.forEach((t,i)=>{
  if(!t||typeof t!=='object'||Array.isArray(t)){errors.push('Invalid track at '+i);return;}
  if(!trim(t.title)||trim(t.title).length>200)errors.push('Invalid track title at '+i);
  if(!trim(t.audioFilename)||trim(t.audioFilename).length>255)errors.push('Invalid audio filename at '+i);
  if(typeof t.explicit!=='boolean')errors.push('Explicit flag is required for track '+i);
  if(!Array.isArray(t.songwriters)||!t.songwriters.length||t.songwriters.length>20||t.songwriters.some(s=>!trim(s)))errors.push('Songwriter names required for track '+i);
 });
 if(!trim(r.artworkFilename))warnings.push('Artwork filename is missing.');
 if(r.rightsReviewConfirmed!==true)warnings.push('User has not confirmed rights review.');
 warnings.push('Metadata only. Audio, artwork and distribution policies are not verified.');
 return {valid:errors.length===0,errors,warnings,checks:{audioInspected:false,artworkInspected:false,rightsVerified:false,distroKidConnected:false}};
}
export function prepareHandoff(r){
 const check=validateRelease(r);
 if(!check.valid)return {prepared:false,...check};
 if(r.rightsReviewConfirmed!==true)return {prepared:false,...check,errors:['User rights review confirmation is required.']};
 const rows=[['number','release','artist','title','writers','explicit','audio']];
 r.tracks.forEach((t,i)=>rows.push([i+1,r.title,r.primaryArtist,t.title,t.songwriters.join('; '),t.explicit?'yes':'no',t.audioFilename]));
 return {prepared:true,metadataCsv:rows.map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n',
 releaseManifest:{schemaVersion:VERSION,title:trim(r.title),artist:trim(r.primaryArtist),releaseType:r.releaseType,
 tracks:r.tracks,status:'draft',noPublishingPerformed:true,audioInspected:false,artworkInspected:false,rightsReviewConfirmedByUser:true},
 warnings:check.warnings,instructions:['Verify actual audio, artwork, metadata and rights separately.','Enter release details manually in DistroKid. No upload or publishing was performed.']};
}
function invoke(name,args){
 if(name==='get_release_capabilities')return {name:'ZeroX DistroKid MCP',version:VERSION,metadataValidation:true,manualHandoff:true,distroKidConnected:false,canPublish:false,canSpendCredits:false,storesMusic:false};
 if(name==='prepare_suno_release_draft')return prepareSunoDraft(args);
 if(name==='validate_release_metadata')return validateRelease(args);
 if(name==='prepare_manual_handoff')return prepareHandoff(args);
 return null;
}
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
function auth(header,token){
 if(!token||!header?.startsWith('Bearer '))return false;
 const got=Buffer.from(header.slice(7)),expected=Buffer.from(token);
 return got.length===expected.length&&timingSafeEqual(got,expected);
}
function send(res,status,obj,extra={}){
 res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff',...extra});
 res.end(JSON.stringify(obj));
}
export function createApp({token=process.env.ZEROX_MCP_TOKEN,allowedOrigins=(process.env.ZEROX_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean)}={}){
 return http.createServer(async(req,res)=>{
  if(req.url==='/healthz'&&req.method==='GET')return send(res,token?.length>=32?200:503,{status:token?.length>=32?'ok':'configuration_missing',version:VERSION});
  if(req.url!=='/mcp')return send(res,404,{error:'not_found'});
  if(req.headers.origin&&!allowedOrigins.includes(req.headers.origin))return send(res,403,{error:'origin_not_allowed'});
  if(!auth(req.headers.authorization,token))return send(res,401,{error:'unauthorized'},{'www-authenticate':'Bearer realm="zerox-mcp"'});
  if(req.method!=='POST')return send(res,405,{error:'method_not_allowed'},{allow:'POST'});
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return send(res,415,{error:'unsupported_media_type'});
  if(Number(req.headers['content-length'])>262144)return send(res,413,{error:'request_too_large'});
  let raw='';
  try{
   for await(const piece of req){raw+=piece.toString('utf8');if(Buffer.byteLength(raw)>262144)return send(res,413,{error:'request_too_large'});}
   let m;try{m=JSON.parse(raw);}catch{return send(res,400,error(null,-32700,'Parse error'));}
   if(!m||Array.isArray(m)||m.jsonrpc!=='2.0'||typeof m.method!=='string')return send(res,400,error(null,-32600,'Invalid Request'));
   if(m.method.startsWith('notifications/')){res.writeHead(202);return res.end();}
   if(!Object.hasOwn(m,'id')||!['string','number'].includes(typeof m.id))return send(res,400,error(null,-32600,'Invalid id'));
   const id=m.id;
   let result;
   if(m.method==='initialize')result={protocolVersion,capabilities:{tools:{listChanged:false}},serverInfo:{name:'zerox-distrokid-mcp',version:VERSION}};
   else if(m.method==='ping')result={};
   else if(m.method==='tools/list')result={tools};
   else if(m.method==='tools/call'){
    const name=m.params?.name,args=m.params?.arguments??{};
    if(!tools.some(t=>t.name===name)||!args||typeof args!=='object'||Array.isArray(args))return send(res,200,error(id,-32602,'Invalid tool arguments'));
    result={content:[{type:'text',text:JSON.stringify(invoke(name,args))}],isError:false};
   }else return send(res,200,error(id,-32601,'Method not found'));
   return send(res,200,{jsonrpc:'2.0',id,result});
  }catch{if(!res.headersSent)return send(res,500,error(null,-32603,'Internal error'));res.end();}
 });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const token=process.env.ZEROX_MCP_TOKEN;
 if(!token||token.length<32){console.error('Configure ZEROX_MCP_TOKEN with at least 32 characters');process.exit(1);}
 createApp({token}).listen(Number(process.env.PORT||10000),'0.0.0.0',()=>console.log('ZeroX DistroKid MCP ready'));
}

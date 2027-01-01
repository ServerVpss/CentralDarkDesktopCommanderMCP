import {lookup} from 'node:dns';
import {get} from 'node:https';
import {BlockList,isIP} from 'node:net';
// Shared OAuth client identity rules for CIMD (draft-ietf-oauth-client-id-metadata-document)
// public clients. Keep in sync with the SQL format checks in the latest migration.
export const CHATGPT_CLIENT_ID='https://chatgpt.com/oauth/client.json';
export const CHATGPT_REDIRECT_URI='https://chatgpt.com/connector_platform_oauth_redirect';
export const isClientMetadataUrl=(value:unknown):value is string=>{
 if(typeof value!=='string'||value.length>512)return false;
 let u:URL;
 try{u=new URL(value)}catch{return false}
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.href!==value)return false;
 const host=u.hostname;
 if(host==='localhost'||/^[0-9.]+$/.test(host)||host.startsWith('[')||!host.includes('.'))return false;
 return u.pathname.length>1&&/^\/[A-Za-z0-9._~%!$&'()*+,;=:@/-]+$/.test(u.pathname);
};
export const isRedirectUri=(value:unknown):value is string=>{
 if(typeof value!=='string'||value.length<8||value.length>2048||/[\s"'<>\\]/.test(value))return false;
 let u:URL;
 try{u=new URL(value)}catch{return false}
 if(u.hash||u.username||u.password)return false;
 return !['javascript:','data:','vbscript:','file:','blob:'].includes(u.protocol);
};

// Only a globally routable address may be used for client metadata retrieval.
// The validated DNS address is passed directly to the HTTPS connection;
// TLS still verifies the requested hostname. No redirects or ambient credentials.
const privateV4=new BlockList(),privateV6=new BlockList(),globalV6=new BlockList();
for(const [address,bits] of [
 ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],
 ['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],
 ['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],
 ['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]
] as const)privateV4.addSubnet(address,bits,'ipv4');
globalV6.addSubnet('2000::',3,'ipv6');
for(const [address,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]] as const)
 privateV6.addSubnet(address,bits,'ipv6');
export function isPublicMetadataAddress(address:string):boolean{
 const family=isIP(address);
 return family===4?!privateV4.check(address,'ipv4'):
  family===6&&globalV6.check(address,'ipv6')&&!privateV6.check(address,'ipv6');
}
const metadataLimit=32768;
export async function readClientMetadata(clientId:string,fetchImpl?:typeof fetch):Promise<string>{
 if(!isClientMetadataUrl(clientId))throw Error('invalid metadata URL');
 const url=new URL(clientId);
 if(url.port&&url.port!=='443')throw Error('invalid metadata port');
 if(fetchImpl&&fetchImpl!==fetch){
  const r=await fetchImpl(clientId,{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Accept:'application/json'}});
  if(!r.ok||!r.body)throw Error('metadata response rejected');
  const reader=r.body.getReader(),chunks:Buffer[]=[];let size=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;
    size+=value.byteLength;if(size>metadataLimit)throw Error('metadata too large');
    chunks.push(Buffer.from(value));
   }
   return Buffer.concat(chunks).toString('utf8');
  }finally{await reader.cancel().catch(()=>{});}
 }
 return new Promise<string>((resolve,reject)=>{
  const request=get(url,{agent:false,...{autoSelectFamily:false},signal:AbortSignal.timeout(6000),
   headers:{Accept:'application/json','Accept-Encoding':'identity'},
   lookup:(hostname,_options,callback)=>lookup(hostname,{all:true},(error,addresses)=>{
    if(error){callback(error,'',0);return;}
    if(!addresses.length||addresses.some(a=>!isPublicMetadataAddress(a.address))){
     callback(Object.assign(new Error('metadata address rejected'),{code:'EACCES'}),'',0);return;
    }
    const chosen=addresses.find(a=>a.family===4)??addresses[0];
    callback(null,chosen.address,chosen.family);
   })
  },response=>{
   if(response.statusCode!==200){response.destroy();reject(Error('metadata response rejected'));return;}
   let size=0;const chunks:Buffer[]=[];
   response.on('data',(data:Buffer)=>{
    size+=data.length;
    if(size>metadataLimit){response.destroy(Error('metadata too large'));return;}
    chunks.push(data);
   });
   response.on('error',reject);
   response.on('aborted',()=>reject(Error('metadata response aborted')));
   response.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')));
  });
  request.on('error',reject);
 });
}

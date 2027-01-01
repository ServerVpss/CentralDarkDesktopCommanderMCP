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

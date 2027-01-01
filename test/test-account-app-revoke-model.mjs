import assert from 'node:assert/strict';
import {activeAccountApplications} from '../web/src/lib/account-app-revoke.ts';
const rows=[{client_id:'https://chatgpt.com/oauth/client.json',device_id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',device_name:'Mesa',revoked:false,device_revoked:false},{client_id:'https://chatgpt.com/oauth/client.json',device_id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',device_name:'Mesa',revoked:false,device_revoked:false},{client_id:'https://example.test/oauth/client.json',device_id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',device_name:'Mesa',revoked:true,device_revoked:false},{client_id:'https://example.test/oauth/client.json',device_id:'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',device_name:'Outra',revoked:false,device_revoked:false}];
assert.deepEqual(activeAccountApplications(rows),[rows[0],rows[3]]);
assert.throws(()=>activeAccountApplications([{client_id:'',device_id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'}]));
console.log('PASS active application/device deduplication and fail-closed projection');

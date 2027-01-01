import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { reconcileRelease } = require('../../scripts/centraldark-release-reconcile.cjs');
const files = { 'bundle.tar.gz': Buffer.from('bundle'), 'bundle.sha256': Buffer.from('manifest'), 'bundle.sig': Buffer.from('signature'), 'install.sh': Buffer.from('installer') };
function fixture() {
  let release = null;
  const bytes = new Map();
  const events = [];
  const api = {
    async read() { events.push('read'); return release && structuredClone(release); },
    async download(tag, name) { events.push(`download:${name}`); return bytes.get(name); },
    async createDraft(tag) { events.push('create'); release = { tag_name: tag, draft: true, prerelease: false, assets: [] }; },
    async upload(tag, name) { events.push(`upload:${name}`); bytes.set(name, files[name]); release.assets.push({ name, state: 'uploaded' }); },
    async publish() { events.push('publish'); release.draft = false; },
  };
  return { api, events, get release() { return release; }, bytes };
}
test('reconciles a stable draft and retries without rewriting any asset', async () => {
  const f = fixture();
  await reconcileRelease(f.api, 'v0.3.9', files);
  assert.equal(f.release.draft, false);
  assert.equal(f.release.assets.length, 4);
  f.events.length = 0;
  await reconcileRelease(f.api, 'v0.3.9', files);
  assert.ok(f.events.every(e => e === 'read' || e.startsWith('download:')));
});
test('uncertain create, upload and publish effects are resolved by readback', async () => {
  const f = fixture();
  for (const action of ['createDraft', 'upload', 'publish']) {
    const original = f.api[action];
    f.api[action] = async (...args) => { await original(...args); throw Error('connection lost after effect'); };
  }
  await reconcileRelease(f.api, 'v0.3.9', files);
  assert.equal(f.release.draft, false);
  assert.equal(f.release.assets.length, 4);
});
test('conflicts, missing readback and partial public releases fail closed', async () => {
  const f = fixture();
  await f.api.createDraft('v0.3.9');
  f.release.assets.push({name: 'install.sh', state: 'uploaded'});
  f.bytes.set('install.sh', Buffer.from('wrong'));
  await assert.rejects(reconcileRelease(f.api, 'v0.3.9', files), /differs/);
  assert.ok(!f.events.includes('publish'));
  const g = fixture();
  g.api.createDraft = async () => { throw Error('connection lost'); };
  await assert.rejects(reconcileRelease(g.api, 'v0.3.9', files), /connection lost/);
  const h = fixture();
  await h.api.createDraft('v0.3.9');
  h.release.draft = false;
  await assert.rejects(reconcileRelease(h.api, 'v0.3.9', files), /Published release is missing/);
  assert.ok(!h.events.some(e => e.startsWith('upload:')));
});

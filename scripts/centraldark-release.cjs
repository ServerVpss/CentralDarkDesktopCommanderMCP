'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFileSync, spawnSync } = require('child_process');
const { reconcileRelease } = require('./centraldark-release-reconcile.cjs');
const REPO = 'ServerVpss/CentralDarkDesktopCommanderMCP';

function run(command, args, options = {}) {
    return execFileSync(command, args, { encoding: 'utf8', ...options }).trim();
}
function validateArtifacts(tag, directory, publicKeyPath) {
    const version = tag.slice(1);
    const archive = `centraldark-linux-device-${version}.tar.gz`;
    const names = [archive, `${archive}.sha256`, `${archive}.sha256.sig`, 'install.sh'];
    const files = Object.fromEntries(names.map(name => [name, fs.readFileSync(path.join(directory, name))]));
    const manifest = files[`${archive}.sha256`];
    const expected = `${crypto.createHash('sha256').update(files[archive]).digest('hex')}  ${archive}\n`;
    if (manifest.toString('utf8') !== expected) throw new Error('Artifact checksum mismatch');
    const publicKey = fs.readFileSync(publicKeyPath);
    const key = crypto.createPublicKey(publicKey);
    if (!crypto.verify('sha256', manifest, key, files[`${archive}.sha256.sig`])) throw new Error('Artifact signature mismatch');
    const installer = files['install.sh'].toString('utf8');
    const match = installer.match(/^TRUSTED_PUBLIC_KEY_B64="([A-Za-z0-9+/=]+)"$/m);
    if (!match || !crypto.createPublicKey(Buffer.from(match[1], 'base64')).export({type:'spki',format:'der'}).equals(key.export({type:'spki',format:'der'}))) {
        throw new Error('Installer trust key mismatch');
    }
    const expectedInstaller = fs.readFileSync('scripts/remote/install-centraldark-linux.sh', 'utf8')
        .replaceAll('@CENTRALDARK_RELEASE_VERSION@', version)
        .replaceAll('@CENTRALDARK_RELEASE_BASE@', `https://github.com/${REPO}/releases/download/${tag}`)
        .replaceAll('@CENTRALDARK_TRUSTED_PUBLIC_KEY_B64@', publicKey.toString('base64'));
    if (installer !== expectedInstaller) throw new Error('Installer differs from the tagged template');
    return files;
}
function ghApi(directory) {
    return {
        async read(tag) {
            const result = spawnSync('gh', ['api', '--include', `repos/${REPO}/releases/tags/${tag}`], {encoding:'utf8'});
            const match = (result.stdout || '').match(/^HTTP\/\S+ (\d{3})[^\r\n]*\r?\n[\s\S]*?\r?\n\r?\n([\s\S]*)$/);
            if (!match) throw new Error('Cannot determine GitHub release status');
            const status = Number(match[1]);
            if (status === 404) return null;
            if (status !== 200 || result.status !== 0) throw new Error(`GitHub read failed: HTTP ${status}`);
            return JSON.parse(match[2]);
        },
        async createDraft(tag) { run('gh', ['release','create',tag,'--repo',REPO,'--verify-tag','--draft','--title',`CentralDark ${tag}`,'--generate-notes']); },
        async upload(tag, name) { run('gh', ['release','upload',tag,path.join(directory,name),'--repo',REPO]); },
        async publish(tag) { run('gh', ['release','edit',tag,'--repo',REPO,'--draft=false']); },
        async download(tag, name) {
            const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'centraldark-release-'));
            try {
                run('gh', ['release','download',tag,'--repo',REPO,'--pattern',name,'--dir',temp]);
                return fs.readFileSync(path.join(temp, name));
            } finally { fs.rmSync(temp, {recursive:true,force:true}); }
        },
    };
}
async function publishCentralDark(tag, directory, publicKeyPath) {
    if (!/^v[0-9]+\.[0-9]+\.[0-9]+$(?![\s\S])/.test(tag)) throw new Error('Stable numeric tag required');
    if (!directory || !publicKeyPath) throw new Error('Supply artifact directory and approved public key');
    if (run('git',['status','--porcelain'])) throw new Error('Checkout must be clean');
    const origin = run('git',['remote','get-url','origin']);
    if (!['https://github.com/'+REPO, 'https://github.com/'+REPO+'.git', 'git@github.com:'+REPO+'.git'].includes(origin)) throw new Error('Origin is not the official fork');
    if (JSON.parse(fs.readFileSync('package.json')).version !== tag.slice(1)) throw new Error('Tag and package version differ');
    const head = run('git',['rev-parse','HEAD']);
    if (run('git',['rev-parse',`refs/tags/${tag}^{commit}`]) !== head) throw new Error('HEAD must match tag');
    if (run('git',['ls-remote','--refs','origin',`refs/tags/${tag}`]) !== `${head}\trefs/tags/${tag}`) throw new Error('Remote tag must match HEAD as a lightweight tag');
    const remoteMain = run('git',['ls-remote','--refs','origin','refs/heads/main']).split('\t')[0];
    if (!remoteMain || run('git',['rev-parse','refs/remotes/origin/main']) !== remoteMain) throw new Error('Fetch official main first');
    run('git',['merge-base','--is-ancestor',head,remoteMain]);
    const files = validateArtifacts(tag, directory, publicKeyPath);
    await reconcileRelease(ghApi(directory), tag, files);
}
module.exports = { publishCentralDark };

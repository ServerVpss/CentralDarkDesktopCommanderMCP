'use strict';

// Reconcile a single existing tag without replacing published bytes. The adapter
// keeps GitHub I/O separate so ambiguous effects can be tested without a release.
async function reconcileRelease(api, tag, files) {
    if (!/^v[0-9]+\.[0-9]+\.[0-9]+$(?![\s\S])/.test(tag)) throw new Error('Stable numeric tag required');
    const names = Object.keys(files).sort();
    async function read() {
        const release = await api.read(tag);
        if (!release) return null;
        if (release.tag_name !== tag || release.prerelease || !Array.isArray(release.assets)) {
            throw new Error('Release metadata does not match the stable tag');
        }
        const seen = new Set();
        for (const asset of release.assets) {
            if (!names.includes(asset.name) || seen.has(asset.name) || asset.state !== 'uploaded') {
                throw new Error(`Unexpected or incomplete asset: ${asset.name}`);
            }
            seen.add(asset.name);
            const bytes = await api.download(tag, asset.name);
            if (!files[asset.name].equals(bytes)) throw new Error(`Asset differs: ${asset.name}`);
        }
        return { ...release, seen };
    }
    let current = await read();
    if (!current) {
        try { await api.createDraft(tag); } catch (error) {
            current = await read();
            if (!current) throw error;
        }
        current = current || await read();
        if (!current) throw new Error('Release creation has no readback');
    }
    for (const name of names) {
        current = await read();
        if (!current) throw new Error('Release disappeared');
        if (current.seen.has(name)) continue;
        if (!current.draft) throw new Error('Published release is missing assets; refusing mutation');
        try { await api.upload(tag, name); } catch (error) {
            current = await read();
            if (!current || !current.seen.has(name)) throw error;
        }
        current = await read();
        if (!current || !current.seen.has(name)) throw new Error(`Upload has no readback: ${name}`);
    }
    current = await read();
    if (!current || current.seen.size !== names.length) throw new Error('Release is incomplete');
    if (current.draft) {
        try { await api.publish(tag); } catch (error) {
            current = await read();
            if (!current || current.draft || current.seen.size !== names.length) throw error;
        }
    }
    current = await read();
    if (!current || current.draft || current.seen.size !== names.length) throw new Error('Publication has no complete readback');
}

module.exports = { reconcileRelease };

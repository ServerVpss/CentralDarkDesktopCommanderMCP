'use strict';

/**
 * Production version increments:
 * - 0.3.8-alpha.4 + patch -> 0.3.9 (advance from historical version)
 * - 0.3.9 + patch -> 0.3.10
 * - Explicit minor and major bumps remain supported.
 */
function nextStableVersion(version, bumpType = 'patch') {
    const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?$/.exec(version);
    if (!match) throw new Error(`Invalid release version: ${version}`);

    const major = Number(match[1]);
    const minor = Number(match[2]);
    const patch = Number(match[3]);

    switch (bumpType) {
        case 'major': return `${major + 1}.0.0`;
        case 'minor': return `${major}.${minor + 1}.0`;
        case 'patch': return `${major}.${minor}.${patch + 1}`;
        default: throw new Error(`Unknown release bump: ${bumpType}`);
    }
}

// Retain the legacy entry point to reject attempts before files or tags change.
function nextAlphaVersion() {
    throw new Error('CentralDark production uses numeric versions only. Run npm run bump without --alpha.');
}

module.exports = { nextStableVersion, nextAlphaVersion };

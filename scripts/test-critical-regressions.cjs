// Old script path retained for existing release automation. Exercises the assembled server, not an open /api/db fixture.
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const tests = ['critical','transactions','migration'].map(name => path.join(__dirname, '..', 'tests', `${name}.test.cjs`));
process.exitCode = spawnSync(process.execPath, ['--test', ...tests], {stdio:'inherit'}).status ?? 1;

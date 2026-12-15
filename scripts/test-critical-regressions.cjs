const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const EXPECTED = {
  'bt-azar-50': 5350000, 'bt-azar-55': 5850000, 'bt-azar-60': 6450000,
  'bt-azar-66': 7050000, 'bt-azar-70': 7500000, 'bt-azar-74': 7900000,
  'bt-carpile-50': 5850000, 'bt-carpile-55': 6450000, 'bt-carpile-60': 6950000,
  'bt-carpile-66': 7700000, 'bt-carpile-70': 8150000, 'bt-carpile-225': 26300000
};

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}
function launch(tempDir, port) {
  const child = childProcess.spawn(process.execPath, ['server.js'], {
    cwd: tempDir, env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  child.stderr.on('data', (chunk) => { logs += chunk.toString(); });
  return { child, getLogs: () => logs };
}
async function waitForHealth(port, processInfo) {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/api/health');
      if (response.ok) return;
    } catch (error) {}
    if (processInfo.child.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Test server did not start. ' + processInfo.getLogs());
}
function validateCatalog(db, label) {
  assert.deepStrictEqual(Object.keys(db.batteries.reduce((all, battery) => { all[battery.id] = 1; return all; }, {})).sort(), Object.keys(EXPECTED).sort(), label + ': exactly the 12 approved battery ids are present');
  assert.strictEqual(db.batteries.length, 12, label + ': exactly 12 batteries');
  for (const battery of db.batteries) {
    assert.strictEqual(battery.price, EXPECTED[battery.id], label + ': fixed official price for ' + battery.id);
    assert.strictEqual(battery.oldPrice, null, label + ': no strike-through price for ' + battery.id);
    assert.strictEqual(battery.discountPercent, 0, label + ': no discount for ' + battery.id);
  }
  assert.strictEqual(db.batteries.reduce((sum, battery) => sum + battery.price, 0), 101500000, label + ': control total');
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arminmh-safe-mode-test-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.copyFileSync(path.join(__dirname, '..', 'server.js'), path.join(tempDir, 'server.js'));
  fs.symlinkSync(path.join(__dirname, '..', 'node_modules'), path.join(tempDir, 'node_modules'), 'dir');
  fs.symlinkSync(path.join(__dirname, '..', 'dist'), path.join(tempDir, 'dist'), 'dir');
  fs.writeFileSync(path.join(dataDir, 'database.json'), JSON.stringify({
    __v: 20, __rev: 4,
    batteries: [
      { id: 'bt-azar-55', price: 1, oldPrice: 99, stock: 'out', active: false, customSpec: 'keep' },
      { id: 'bt-azar-90', price: 9 }, { id: 'bt-aplus-60', price: 8 },
      { id: 'private-model', price: 7 }
    ],
    requests: [{ id: 'private-request', customer: 'synthetic test fixture' }],
    orders: [{ id: 'private-order', status: 'new' }],
    payments: [], users: [], garage: [], messages: [], reviews: [],
    settings: { adminPassword: 'synthetic-only' }, technicians: [{ id: 'synthetic-tech' }]
  }));

  let port = await reservePort();
  let processInfo = launch(tempDir, port);
  try {
    await waitForHealth(port, processInfo);
    const publicResponse = await fetch('http://127.0.0.1:' + port + '/api/db');
    assert(publicResponse.ok, 'Public catalog API responds');
    const publicDb = await publicResponse.json();
    validateCatalog(publicDb, 'public catalog');
    for (const forbidden of ['requests', 'orders', 'payments', 'users', 'messages', 'settings', 'technicians']) {
      assert.strictEqual(Object.prototype.hasOwnProperty.call(publicDb, forbidden), false, 'Public API does not disclose ' + forbidden);
    }

    const writes = [
      ['/api/db', { __v: 21, batteries: [{ id: 'bt-azar-50', price: 1 }], requests: [{ id: 'forged' }] }],
      ['/api/customer-record', { kind: 'order', record: { id: 'fake', price: 1 } }],
      ['/api/zibal/request', { amount: 1, orderId: 'fake' }],
      ['/api/zibal/verify', { trackId: 'fake' }],
      ['/api/sms', { to: 'synthetic', text: 'fake' }]
    ];
    for (const entry of writes) {
      const response = await fetch('http://127.0.0.1:' + port + entry[0], {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry[1])
      });
      assert.strictEqual(response.status, 503, 'Sensitive write fails closed at ' + entry[0]);
    }

    const diskPath = path.join(dataDir, 'database.json');
    const backupPath = diskPath + '.pre-v21.bak';
    assert(fs.existsSync(backupPath), 'A fixture backup is created before migration');
    const upgradedOnDisk = JSON.parse(fs.readFileSync(diskPath, 'utf8'));
    assert.strictEqual(upgradedOnDisk.__v, 21, 'Fixture data migrated to v21');
    validateCatalog(upgradedOnDisk, 'persisted upgraded fixture');
    assert.strictEqual(upgradedOnDisk.requests[0].id, 'private-request', 'Synthetic historical requests remain in disk DB');
    assert.strictEqual(upgradedOnDisk.batteries.find((b) => b.id === 'bt-azar-55').stock, 'out', 'Existing stock survives product canonicalization');
    assert.strictEqual(upgradedOnDisk.batteries.find((b) => b.id === 'bt-azar-55').customSpec, 'keep', 'Non-price battery metadata survives');

    processInfo.child.kill();
    await new Promise((resolve) => processInfo.child.once('exit', resolve));
    port = await reservePort();
    processInfo = launch(tempDir, port);
    await waitForHealth(port, processInfo);
    const afterRestart = await (await fetch('http://127.0.0.1:' + port + '/api/db')).json();
    validateCatalog(afterRestart, 'after server restart');
    assert.strictEqual(JSON.parse(fs.readFileSync(diskPath, 'utf8')).__v, 21, 'Restart leaves migrated data stable');

    console.log('PASS: synthetic legacy DB migration and backup; exact 12-item/price catalog; removed models do not return; stock and historical records preserved; public DB projection omits private collections; data, customer, SMS and payment writes fail closed; catalog remains correct after restart.');
  } finally {
    if (processInfo && processInfo.child.exitCode === null) processInfo.child.kill();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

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

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arminmh-critical-test-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.copyFileSync(path.join(__dirname, '..', 'server.js'), path.join(tempDir, 'server.js'));
  fs.symlinkSync(path.join(__dirname, '..', 'node_modules'), path.join(tempDir, 'node_modules'), 'dir');
  fs.symlinkSync(path.join(__dirname, '..', 'dist'), path.join(tempDir, 'dist'), 'dir');

  fs.writeFileSync(path.join(dataDir, 'database.json'), JSON.stringify({
    __v: 19,
    __rev: 4,
    batteries: [
      {
        id: 'bt-azar-55', brand: 'AZAR', model: '55', capacity: 55,
        price: 5850000, stock: 'out', active: false, customSpec: 'keep', oldPrice: 7000000
      },
      { id: 'custom-batt', brand: 'Private', model: 'X', price: 1234567, stock: 'low', customSpec: 'custom' }
    ],
    requests: [],
    orders: [{ id: 'o-manual', status: 'پرداخت شد — ثبت دستی', updatedAt: 20 }],
    payments: [],
    users: [],
    garage: [],
    messages: [],
    reviews: [],
    settings: { deposit: { enabled: true, amount: 80000 } },
    homeContent: { offers: { title: 'مدیریت‌شده', desc: 'متن', badge: '' } },
    offers: [],
    banners: [],
    slides: [],
    technicians: [],
    areas: [],
    media: []
  }));

  const port = await reservePort();
  const child = childProcess.spawn(process.execPath, ['server.js'], {
    cwd: tempDir,
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  child.stdout.on('data', (chunk) => { logs += chunk.toString(); });
  child.stderr.on('data', (chunk) => { logs += chunk.toString(); });

  try {
    let healthResponse = null;
    for (let attempt = 0; attempt < 60 && !healthResponse; attempt++) {
      try {
        const response = await fetch('http://127.0.0.1:' + port + '/api/health');
        if (response.ok) healthResponse = response;
      } catch (error) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert(healthResponse, 'Server did not start. ' + logs);
    const health = await healthResponse.json();
    assert(health.version === '18.5.0', 'Health endpoint did not report the packaged version');
    const homeResponse = await fetch('http://127.0.0.1:' + port + '/');
    assert(homeResponse.ok && (await homeResponse.text()).includes('index-'), 'Production static bundle was not served');

    let migrated = null;
    for (let attempt = 0; attempt < 60 && !migrated; attempt++) {
      try {
        const response = await fetch('http://127.0.0.1:' + port + '/api/db');
        if (response.ok) migrated = await response.json();
      } catch (error) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    assert(migrated, 'Server did not return the fixture database. ' + logs);

    const azar55 = migrated.batteries.find((battery) => battery.id === 'bt-azar-55');
    assert(azar55, 'Existing battery was removed by upgrade');
    assert.strictEqual(azar55.price, 5850000, 'Admin price must survive upgrade');
    assert.strictEqual(azar55.stock, 'out', 'Admin stock must survive upgrade');
    assert.strictEqual(azar55.active, false, 'Admin active flag must survive upgrade');
    assert.strictEqual(azar55.customSpec, 'keep', 'Custom specifications must survive upgrade');
    assert.strictEqual(azar55.oldPrice, null, 'Legacy oldPrice should still be sanitized');
    assert(!migrated.batteries.some((battery) => battery.id === 'bt-azar-50'), 'Deleted/missing model was reintroduced');
    assert(migrated.batteries.some((battery) => battery.id === 'custom-batt' && battery.price === 1234567 && battery.stock === 'low'), 'Custom model was not preserved');

    const persist = async (kind, record) => {
      const response = await fetch('http://127.0.0.1:' + port + '/api/customer-record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: kind, record: record })
      });
      const body = await response.json();
      return { response: response, body: body };
    };
    const contact = await persist('message', { id: 'msg-test', name: 'کاربر آزمایشی', phone: '09123450876', text: 'پیام آزمایشی معتبر برای آزمون' });
    assert(contact.response.ok && contact.body.ok, 'Contact API did not confirm a stored message: HTTP ' + contact.response.status + ' ' + JSON.stringify(contact.body));
    const review = await persist('review', { id: 'review-test', name: 'کاربر آزمایشی', phone: '09123450876', rating: 5, text: 'دیدگاه آزمایشی معتبر و طولانی برای تست', approved: true });
    assert(review.response.ok && review.body.record.approved === false, 'Client must not self-approve a review');
    const validOrder = await persist('order', { id: 'order-test', batteryId: 'custom-batt', name: 'کاربر آزمایشی', phone: '09123450876', address: 'چابهار، نشانی آزمایشی', price: 1234567 });
    assert(validOrder.response.ok && validOrder.body.record.price === 1234567, 'Server-authoritative order was not accepted');
    const forgedPayment = await fetch('http://127.0.0.1:' + port + '/api/zibal/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://127.0.0.1:' + port },
      body: JSON.stringify({ kind: 'order', orderId: 'order-test', amount: 1, callbackUrl: 'http://127.0.0.1:' + port + '/pay' })
    });
    assert.strictEqual(forgedPayment.status, 409, 'Client-provided amount must not create a mismatched gateway payment');
    const unknownVerify = await fetch('http://127.0.0.1:' + port + '/api/zibal/verify', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trackId: 'unregistered-track-id' })
    });
    assert.strictEqual(unknownVerify.status, 404, 'Unregistered payment track must not be verified against an arbitrary order');
    const staleOrder = await persist('order', { id: 'order-stale', batteryId: 'custom-batt', name: 'کاربر آزمایشی', phone: '09123450876', address: 'چابهار، نشانی آزمایشی', price: 1000 });
    assert.strictEqual(staleOrder.response.status, 409, 'Stale client price must be rejected');
    const request = await persist('request', {
      id: 'req-test', code: 'TEST-123', name: 'کاربر آزمایشی', phone: '09123450876', problem: 'باتری خوابیده',
      vehicle: { brand: 'پژو', model: 'پارس' }, location: { desc: 'چابهار، نشانی آزمایشی', lat: 25.29, lng: 60.64 },
      deposit: { status: 'waived', amount: 0 }
    });
    assert(request.response.ok && request.body.record.deposit.status === 'pending' && request.body.record.deposit.amount === 80000, 'Client must not waive server-required deposit');

    const payload = Object.assign({}, migrated, {
      __baseRev: migrated.__rev,
      __changedKeys: ['orders'],

      orders: migrated.orders.map((order) => order.id === 'o-manual'
        ? Object.assign({}, order, { status: 'ارسال شد', updatedAt: 30 })
        : order)
    });
    const saveResponse = await fetch('http://127.0.0.1:' + port + '/api/db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const saved = await saveResponse.json();
    assert(saveResponse.ok, 'Database merge request failed: ' + JSON.stringify(saved));
    const manualOrder = saved.db.orders.find((order) => order.id === 'o-manual');
    assert(manualOrder, 'Order disappeared during merge');
    assert.notStrictEqual(manualOrder.paid, true, 'Manual status was incorrectly treated as payment');
    assert(!manualOrder.paymentRef && !manualOrder.paidAt, 'Manual status created payment evidence');

    console.log('PASS: migration preserves model deletions and catalog data; contact/review/order/request records persist server-side; stale prices, client-approved reviews and client-waived deposits are rejected; manual order status is not payment evidence; forged gateway amounts and unregistered tracks are rejected.');
  } finally {
    child.kill();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

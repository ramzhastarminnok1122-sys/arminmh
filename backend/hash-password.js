'use strict';
// Run from a private terminal. Never accept a password in a URL, the command line or a file.
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { hashPassword, validPassword, same } = require('./common');

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.argv.length !== 2) {
    throw Error('Run node backend/hash-password.js in an interactive terminal without arguments.');
  }
  const hidden = new Writable({ write(_data, _encoding, done) { done(); } });
  const input = createInterface({ input:process.stdin, output:hidden, terminal:true, historySize:0 });
  try {
    process.stdout.write('New password (12–128 characters; hidden): ');
    const first = await input.question('');
    process.stdout.write('\nRepeat password: ');
    const second = await input.question('');
    process.stdout.write('\n');
    if (!validPassword(first) || !same(first, second)) throw Error('Invalid or mismatching passwords.');
    console.log(await hashPassword(first));
  } finally { input.close(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });

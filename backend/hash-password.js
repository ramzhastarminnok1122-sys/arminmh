'use strict';
// Run from a private terminal. Never accept a password or PIN as a command-line argument.
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { hashPassword, hashPanelPin, validPassword, validPin, same, digits } = require('./common');

async function main() {
  const panels = process.argv.length === 3 && process.argv[2] === '--panels';
  if (!process.stdin.isTTY || !process.stdout.isTTY || (!panels && process.argv.length !== 2)) {
    throw Error('Use a private interactive terminal: node backend/hash-password.js [--panels]');
  }
  const hidden = new Writable({ write(_data, _encoding, done) { done(); } });
  const input = createInterface({ input:process.stdin, output:hidden, terminal:true, historySize:0 });
  try {
    if (panels) process.stdout.write('Admin and owner only. SMS verification remains mandatory.\n');
    process.stdout.write(panels ? 'New panel PIN (6 digits; hidden): ' : 'New password (12–128 characters; hidden): ');
    const first = await input.question('');
    process.stdout.write(panels ? '\nRepeat PIN: ' : '\nRepeat password: ');
    const second = await input.question('');
    process.stdout.write('\n');
    if (panels) {
      if (!validPin(first) || !same(digits(first), digits(second))) throw Error('Invalid or mismatching PINs.');
      const values = await hashPanelPin(first);
      for (const [name, value] of Object.entries(values)) console.log(`${name}=${value}`);
    } else {
      if (!validPassword(first) || !same(first, second)) throw Error('Invalid or mismatching passwords.');
      console.log(await hashPassword(first));
    }
  } finally { input.close(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });

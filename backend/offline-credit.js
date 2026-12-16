'use strict';
// For an operator with a private backup and an independently checked bank statement only.
// This is not an HTTP endpoint. It never edits the input database or approves a gateway payment.
const fs = require('node:fs');
const { release } = require('./legacy');
const { __v } = require('./defaults.json');

function copyWithCredits(input, ledger, output) {
  const db = JSON.parse(fs.readFileSync(input, 'utf8'));
  const verified = JSON.parse(fs.readFileSync(ledger, 'utf8'));
  if (db.__v !== __v || !Array.isArray(verified) || !verified.length) throw Error('Expected migrated backup and verified ledger.');
  const used = new Set(db.requests.map(r => r.matchedDeposit?.ref).filter(Boolean));
  for (const {code,amount,ref} of verified) {
    const row = db.requests.find(r => r.code === code);
    const dep = row?.deposit;
    const receipts = db.payments.filter(p => p.kind === 'deposit' && p.refId === code && p.status !== 'rejected');
    // Only release a hold on a *previously recorded* non-gateway credit. No new amount or receipt.
    if (!code || !row?.legacyHolds?.includes('deposit') || !dep || !['approved','paid'].includes(dep.status) ||
        !Number.isSafeInteger(amount) || amount <= 0 || amount !== dep.amount || typeof ref !== 'string' ||
        !/^\d{5,40}$/.test(ref) || used.has(ref) || String(dep.ref || receipts[0]?.refCode) !== ref ||
        dep.trackId || dep.gateway === 'zibal' || receipts.length > 1 ||
        receipts.some(p => p.trackId || p.gateway === 'zibal' || p.amount !== amount || p.status !== 'approved' || String(p.refCode) !== ref) ||
        db.gatewayIntents.some(i => i.kind === 'deposit' && i.refId === code) ||
        db.payments.some(p => !receipts.includes(p) && String(p.refCode) === ref)) {
      throw Error('Cannot match legacy deposit. No output written.');
    }
    used.add(ref);
    row.matchedDeposit = {ref,at:Date.now()};
    release(row, 'deposit');
  }
  db.__rev++;
  fs.writeFileSync(output,JSON.stringify(db),{flag:'wx',mode:0o600});
}
if (require.main === module) {
  try {
    if (process.argv.length !== 5) throw Error();
    copyWithCredits(...process.argv.slice(2));
    console.log('Reconciled copy written. Source unchanged.');
  } catch {
    console.error('Not reconciled: check the backup, ledger, gateway history and new output path.');
    process.exitCode = 1;
  }
}
module.exports = { copyWithCredits };

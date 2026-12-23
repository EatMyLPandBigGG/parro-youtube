import test from 'node:test';
import assert from 'node:assert/strict';
import '../app/license.js';
const L = globalThis.ParroLicense;
const keys = await L.newKeyPair();
const make = o => L.sign(keys.privateKey, { plan: 'year', start: '2026-01-01', days: 365, name: '小明', ...o });

test('a signed code verifies and carries its fields', async () => {
  const r = await L.verify(keys.publicKey, await make(), { now: '2026-06-01' });
  assert.equal(r.ok, true); assert.equal(r.plan, 'year'); assert.equal(r.end, '2027-01-01'); assert.equal(r.name, '小明');
});
test('works on the last day, not the day after', async () => {
  const c = await make({ days: 30 });
  assert.equal((await L.verify(keys.publicKey, c, { now: '2026-01-31' })).ok, true);
  assert.equal((await L.verify(keys.publicKey, c, { now: '2026-02-01' })).why, 'expired');
});
test('days: 0 never expires', async () => {
  assert.equal((await L.verify(keys.publicKey, await make({ days: 0 }), { now: '2099-01-01' })).ok, true);
});
test('a changed payload, a foreign key and junk are refused', async () => {
  const c = await make({ days: 30 }), [v, body, sig] = c.split('.');
  const p = JSON.parse(Buffer.from(body, 'base64url')); p.e = '2099-01-01';
  assert.equal((await L.verify(keys.publicKey, [v, Buffer.from(JSON.stringify(p)).toString('base64url'), sig].join('.'))).why, 'signature');
  assert.equal((await L.verify((await L.newKeyPair()).publicKey, c)).why, 'signature');
  assert.equal((await L.verify(keys.publicKey, 'hello')).why, 'format');
  assert.equal((await L.verify(null, c)).why, 'nokey');
});
test('accepts line breaks and a full activation link', async () => {
  const c = await make();
  const at = { now: '2026-06-01' };
  assert.equal((await L.verify(keys.publicKey, c.slice(0, 40) + '\n ' + c.slice(40), at)).ok, true);
  assert.equal((await L.verify(keys.publicKey, 'https://x.test/app/#pro=' + c, at)).ok, true);
});
test('revoked codes stop working', async () => {
  const c = await make({ id: 'BAD1' });
  assert.equal((await L.verify(keys.publicKey, c, { now: '2026-06-01', revoked: ['BAD1'] })).why, 'revoked');
});
test('the public key carries no private part', () => {
  assert.equal(keys.publicKey.d, undefined); assert.equal(L.publicOf(keys.privateKey).d, undefined);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { Wallet, amount, bridge, origin, merge } from '../src/core.ts';
function setup(wait = async () => {}) {
  let raw = null,
    writes = 0;
  const vault = {
    read: async () => raw,
    write: async (v) => {
      writes++;
      raw = v;
    },
    clear: async () => {
      raw = null;
    },
  };
  return {
    w: new Wallet(vault, wait, async () => true),
    vault,
    writes: () => writes,
  };
}
async function review(w) {
  await w.restore();
  w.connect();
  w.authorize();
  w.review('42.09', 'order-1');
}
test('strict cents and cap', () => {
  for (const bad of ['1e1', '00', '0.25', '0.259', '-1', '100.01', '1.', ''])
    assert.equal(amount(bad), null);
  assert.equal(amount('0.26'), 26);
  assert.equal(amount('100'), 10000);
});
test('permission gate and double tap', async () => {
  const { w, writes } = setup();
  w.review('10', 'a');
  assert.equal(w.ticket, undefined);
  await review(w);
  await Promise.all([w.sign('confirmed'), w.sign('confirmed')]);
  assert.equal(writes(), 1);
  assert.equal(w.phase, 'settled');
});
test('rejection never broadcasts', async () => {
  const { w, writes } = setup();
  await review(w);
  await w.sign('rejected');
  assert.equal(writes(), 0);
  assert.equal(w.phase, 'rejected');
});
test('account change cancels stale signature', async () => {
  const { w, writes } = setup();
  await review(w);
  const pending = w.sign('confirmed');
  w.reset(true);
  await pending;
  assert.equal(w.account, 'Demo B');
  assert.equal(writes(), 0);
});
test('restore uncertain receipt; no second submission', async () => {
  const { w, vault, writes } = setup();
  await review(w);
  await w.sign('timeout');
  w.reset();
  assert.equal(w.phase, 'unknown');
  const next = new Wallet(
    vault,
    async () => {},
    async () => true,
  );
  await next.restore();
  assert.equal(next.ticket.id, 'order-1');
  await next.sign('confirmed');
  await next.check();
  assert.equal(next.phase, 'settled');
  assert.equal(writes(), 1);
  assert.equal(await vault.read(), null);
});
test('fail closed if storage fails or is malformed', async () => {
  const { w, vault } = setup();
  await review(w);
  vault.write = async () => {
    throw Error();
  };
  await w.sign('confirmed');
  assert.equal(w.phase, 'blocked');
  vault.read = async () => '{}';
  await w.restore();
  assert.equal(w.phase, 'blocked');
});
test('only one bounded, scoped, read-only bridge call per id', () => {
  const handle = bridge('abc');
  const raw = JSON.stringify({ nonce: 'abc', id: 1, method: 'demo.status' });
  for (const s of [
    'null',
    '{',
    raw.replace('abc', 'bad'),
    raw.replace('demo.status', 'sign'),
    raw + ' '.repeat(512),
  ])
    assert.equal(handle(origin, s), null);
  assert.equal(handle(origin + 'other', raw), null);
  assert.equal(handle(origin, raw).feeCents, 25);
  assert.equal(handle(origin, raw), null);
});
test('late messages never regress ack and history is bounded', () => {
  let rows = [];
  for (let id = 0; id < 250; id++)
    rows = merge(rows, { id, body: 'x', sent: false });
  assert.equal(rows.length, 200);
  rows = merge(rows, { ...rows[0], sent: true });
  assert.equal(merge(rows, { ...rows[0], sent: false }), rows);
});
test('never evict unsent messages', () => {
  const list = Array.from({ length: 200 }, (_, id) => ({
    id,
    body: 'hi',
    sent: false,
  }));
  const more = { id: 201, body: 'test', sent: false };
  assert.equal(merge(list, more), list);
  const ack = merge(list, { ...list[4], sent: true });
  const next = merge(ack, more);
  assert.equal(next.length, 200);
  assert.equal(next.at(-1).id, 199);
  assert.ok(!next.some((r) => r.id === 4));
});
test('diagnostic ring cannot retain transaction payload', async () => {
  const { Diagnostics } = await import('../src/core.ts');
  const d = new Diagnostics();
  for (let i = 0; i < 50; i++)
    d.record('unknown', 12.22, { address: 'private' });
  assert.equal(d.events.length, 30);
  assert.deepEqual(d.events[0], { phase: 'unknown', ms: 12 });
});
test('Ed25519 verifies the exact intent and fails if a cent changes', async () => {
  const { prove } = await import('../src/proof.ts');
  const { vault, writes } = setup();
  for (const changed of [true, false]) {
    const seed = crypto.getRandomValues(new Uint8Array(32));
    const w = new Wallet(
      vault,
      async () => {},
      async (t, c) => prove(t, 25, seed, c),
    );
    await review(w);
    await w.sign(changed ? 'tampered' : 'confirmed');
    assert.equal(w.phase, changed ? 'invalid' : 'settled');
    assert.ok(seed.every((x) => !x));
    assert.equal(writes(), changed ? 0 : 1);
  }
});
test('session change during proof invalidates the completed proof', async () => {
  const { vault, writes } = setup();
  const started = Promise.withResolvers();
  const done = Promise.withResolvers();
  const w = new Wallet(
    vault,
    async () => {},
    async () => {
      started.resolve();
      return done.promise;
    },
  );
  await review(w);
  const pending = w.sign('confirmed');
  await started.promise;
  w.reset(true);
  done.resolve(true);
  await pending;
  assert.equal(w.phase, 'offline');
  assert.equal(writes(), 0);
});
test('storage cleanup failure requires reconciliation, never a new send', async () => {
  const { w, vault, writes } = setup();
  const clear = vault.clear;
  await review(w);
  vault.clear = async () => {
    throw Error();
  };
  await w.sign('confirmed');
  assert.equal(w.phase, 'blocked');
  await w.restore();
  assert.equal(w.phase, 'unknown');
  await w.check();
  assert.equal(w.phase, 'unknown');
  vault.clear = clear;
  await Promise.all([w.check(), w.check()]);
  assert.equal(w.phase, 'settled');
  assert.equal(writes(), 1);
});
test('page rotation invalidates messages and requests are bounded', () => {
  const receive = bridge('fresh');
  const call = (id, nonce = 'fresh') =>
    receive(origin, JSON.stringify({ nonce, method: 'demo.status', id }));
  assert.equal(call(1, 'old'), null);
  for (let i = 1; i <= 100; i++) assert.equal(call(i).id, i);
  assert.equal(call(101), null);
});
test('Android origin and iOS document URL are the only accepted senders', () => {
  const message = JSON.stringify({
    nonce: 'test',
    method: 'demo.status',
    id: 1,
  });
  for (const url of ['https://demo.invalid', 'https://demo.invalid/'])
    assert.equal(bridge('test')(url, message).feeCents, 25);
  for (const url of [
    'about:blank',
    'https://demo.invalid:8080',
    'http://demo.invalid',
    'https://demo.invalid/bad',
    'https://demo.invalid.evil.test',
  ])
    assert.equal(bridge('test')(url, message), null);
});

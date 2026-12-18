import test from 'node:test';
import assert from 'node:assert/strict';
import { decision, empty, local, validate, StudioAPI } from '../src/studio.ts';
import { sample } from '../src/sample.ts';
import { Wallet } from '../src/core.ts';

test('never infer identity from a demo, malformed score or missing model', () => {
  for (const r of [
    { mode: 'demo', decision: 'matched', score: 1 },
    { mode: 'remote', decision: 'matched', score: NaN },
    { mode: 'remote', decision: 'matched', score: 1.01 },
    { mode: 'unknown', decision: 'matched', score: 1 },
  ])
    assert.equal(decision(r), '未知结果 · 请复核');
  assert.equal(
    decision({ mode: 'remote', decision: 'matched', score: 0.83 }),
    '模型匹配 · 83.0%',
  );
});
test('consent and photo constraints', () => {
  assert.doesNotThrow(() => validate('sample', sample, true));
  for (const args of [
    ['demo', sample, false],
    ['', sample, true],
    ['x', 'data:image/gif;base64,AAAA', true],
    ['x', 'data:image/jpeg;base64,' + 'A'.repeat(4194305), true],
  ])
    assert.throws(() => validate(...args));
});
test('offline demo never stores photos or claims a match, deletion is scoped', () => {
  let list = local(empty(), 'one', 'enroll', 'A');
  list = local(list, 'two', 'enroll', 'B');
  list = local(list, 'probe', 'verify', 'one');
  assert.equal(list.records[0].decision, 'demo');
  assert.ok(!JSON.stringify(list).includes('image'));
  list = local(list, '', 'remove', 'one');
  assert.equal(list.records.length, 0);
  assert.equal(list.people[0].id, 'two');
  assert.throws(() => local(list, 'x', 'verify', 'one'));
});
test('biometric refusal and cancellation never sign or write a ticket', async () => {
  for (const deny of [
    async () => false,
    async () => {
      throw Error();
    },
  ]) {
    let calls = 0;
    const w = new Wallet(
      {
        read: async () => null,
        write: async () => calls++,
        clear: async () => {},
      },
      async () => {},
      async () => {
        calls++;
        return true;
      },
    );
    await w.restore();
    w.connect();
    w.authorize();
    w.review('10', 'id');
    await w.sign('confirmed', deny);
    assert.equal(w.phase, 'rejected');
    assert.equal(calls, 0);
  }
});
test('API failures do not reveal credentials or automatically replay a mutation', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('private detail');
  });
  await assert.rejects(
    new StudioAPI('secret').request('subjects', 'POST', {}),
    /结果未知/,
  );
  assert.equal(fetch.mock.callCount(), 1);
  fetch.mock.mockImplementation(async () => ({ ok: false, status: 401 }));
  await assert.rejects(new StudioAPI().list(), /有效的访问令牌/);
});
import { balance, eth } from '../src/rpc.ts';
test('watch-only balances retain wei precision, reject wrong chain and malformed address', async (t) => {
  assert.equal(eth('0x1'), '0.000000000000000001');
  assert.equal(eth('0xde0b6b3a7640001'), '1.000000000000000001');
  assert.throws(() => eth('0x00'));
  const signal = new AbortController().signal;
  const f = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ jsonrpc: '2.0', result: '0x5', id: 1 }),
  }));
  await assert.rejects(balance('private', signal));
  assert.equal(f.mock.callCount(), 0);
  await assert.rejects(balance('0x' + '0'.repeat(40), signal));
  assert.equal(f.mock.callCount(), 1);
});

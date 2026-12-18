import assert from 'node:assert/strict';
import { StudioAPI, decision } from '../src/studio.ts';
import { sample } from '../src/sample.ts';
const client = new StudioAPI();
assert.equal((await client.request('health')).mode, 'demo');
const person = await client.request('subjects', 'POST', {
  name: 'RN smoke',
  image: sample,
  consent: true,
});
try {
  const r = await client.request('verifications', 'POST', {
    subject_id: person.id,
    image: sample,
    consent: true,
  });
  assert.equal(decision(r), '演示完成 · 未识别身份');
  assert.ok((await client.list()).records.some((x) => x.id === r.id));
  const msg = { id: crypto.randomUUID(), text: 'demo' };
  await Promise.all([
    client.request('room', 'POST', msg),
    client.request('room', 'POST', msg),
  ]);
  assert.equal(
    (await client.request('room')).filter((x) => x.id === msg.id).length,
    1,
  );
} finally {
  await client.request('subjects/' + person.id, 'DELETE');
}
const snapshot = await client.list();
assert.ok(
  !snapshot.people.some((x) => x.id === person.id) &&
    !snapshot.records.some((x) => x.subject_id === person.id),
);
console.log('Go demo enrollment, verification, room and cascade delete OK');

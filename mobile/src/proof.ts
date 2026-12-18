import { ed25519 } from '@noble/curves/ed25519.js';
import type { Ticket } from './core';

// ASCII-only demo intent, versioned separately from any blockchain protocol.
function payload(t: Ticket, fee: number) {
  const message = JSON.stringify([
    'nemo-lab/v1',
    'sandbox',
    'USD',
    t.id,
    t.account,
    'Alice',
    t.cents,
    fee,
  ]);
  return Uint8Array.from(message.split('').map((c) => c.charCodeAt(0)));
}
export function prove(
  t: Ticket,
  fee: number,
  seed: Uint8Array,
  changeAmount: boolean,
) {
  try {
    const pub = ed25519.getPublicKey(seed);
    const sig = ed25519.sign(payload(t, fee), seed);
    const received = changeAmount ? { ...t, cents: t.cents + 1 } : t;
    return ed25519.verify(sig, payload(received, fee), pub);
  } finally {
    seed.fill(0);
  }
}

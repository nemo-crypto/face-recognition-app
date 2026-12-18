export type Scenario = 'confirmed' | 'rejected' | 'timeout' | 'tampered';
export type Ticket = { id: string; cents: number; account: string };
export type Vault = {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  clear(): Promise<void>;
};
export type Phase =
  | 'boot'
  | 'offline'
  | 'connected'
  | 'authorized'
  | 'review'
  | 'signing'
  | 'unknown'
  | 'settled'
  | 'rejected'
  | 'invalid'
  | 'blocked';
export const fee = 25;
export const money = (n: number) => (n / 100).toFixed(2);

export function amount(text: string) {
  if (!/^(0|[1-9]\d{0,2})(\.\d{1,2})?$/.test(text)) return null;
  const [units, fraction = ''] = text.split('.');
  const n = Number(units) * 100 + Number(fraction.padEnd(2, '0'));
  return n > fee && n <= 10000 ? n : null;
}

// One in-flight intent. Only a simulated receipt can unlock an ambiguous send.
export class Wallet {
  phase: Phase = 'boot';
  account = 'Demo A';
  ticket?: Ticket;
  private epoch = 0;
  private busy = false;
  private vault: Vault;
  private wait: () => Promise<void>;
  private verify: (t: Ticket, changed: boolean) => Promise<boolean>;
  constructor(
    vault: Vault,
    wait: () => Promise<void>,
    verify: (t: Ticket, changed: boolean) => Promise<boolean>,
  ) {
    this.verify = verify;
    this.vault = vault;
    this.wait = wait;
  }
  async restore() {
    if (this.busy || !['boot', 'blocked'].includes(this.phase)) return;
    this.busy = true;
    try {
      const raw = await this.vault.read();
      if (raw === null) {
        this.ticket = undefined;
        this.phase = 'offline';
        return;
      }
      const t: Ticket = JSON.parse(raw);
      if (
        typeof t.id !== 'string' ||
        !/^[a-z0-9-]{1,64}$/i.test(t.id) ||
        !['Demo A', 'Demo B'].includes(t.account) ||
        !Number.isInteger(t.cents) ||
        t.cents <= fee ||
        t.cents > 10000
      )
        throw Error();
      this.ticket = { id: t.id, cents: t.cents, account: t.account };
      this.account = t.account;
      this.phase = 'unknown';
    } catch {
      this.phase = 'blocked';
    } finally {
      this.busy = false;
    }
  }
  connect() {
    if (this.phase === 'offline') this.phase = 'connected';
  }
  authorize() {
    if (this.phase === 'connected') this.phase = 'authorized';
  }
  reset(switchAccount = false) {
    if (this.busy || ['boot', 'unknown', 'blocked'].includes(this.phase))
      return;
    this.epoch++;
    this.ticket = undefined;
    if (switchAccount)
      this.account = this.account === 'Demo A' ? 'Demo B' : 'Demo A';
    this.phase = 'offline';
  }
  review(value: string, id: string) {
    const cents = amount(value);
    if (this.phase !== 'authorized' || cents === null) return;
    this.ticket = { id, cents, account: this.account };
    this.phase = 'review';
  }
  async sign(result: Scenario, authenticate?: () => Promise<boolean>) {
    const t = this.ticket;
    if (!t || this.phase !== 'review') return;
    this.phase = 'signing';
    const version = this.epoch;
    try {
      if (authenticate) {
        const granted = await authenticate().catch(() => false);
        if (version !== this.epoch) return;
        if (!granted) {
          this.phase = 'rejected';
          return;
        }
      }
      await this.wait();
      if (version !== this.epoch) return;
      if (result === 'rejected') {
        this.phase = 'rejected';
        return;
      }
      const valid = await this.verify(t, result === 'tampered');
      if (version !== this.epoch) return;
      if (!valid) {
        this.phase = 'invalid';
        return;
      }
      this.busy = true;
      // Persist before the simulated broadcast. Never persist a signature.
      await this.vault.write(JSON.stringify(t));
      this.phase = 'unknown';
      if (result === 'confirmed') {
        await this.vault.clear();
        this.phase = 'settled';
      }
    } catch {
      if (version === this.epoch) this.phase = 'blocked';
    } finally {
      if (version === this.epoch) this.busy = false;
    }
  }
  async check() {
    if (this.phase !== 'unknown' || this.busy) return;
    this.busy = true;
    try {
      await this.wait();
      await this.vault.clear();
      this.phase = 'settled';
    } catch {
      this.phase = 'unknown';
    } finally {
      this.busy = false;
    }
  }
}

const trustedHost = 'https://demo.invalid';
export const origin = trustedHost + '/';
// Android posts a serialized origin; WKWebView reports the full base URL.
export function trustedPage(url: string) {
  return url === trustedHost || url === origin;
}
export function bridge(nonce: string) {
  const seen = new Set<number>();
  return (url: string, raw: string) => {
    if (!trustedPage(url) || raw.length > 512 || seen.size >= 100) return null;
    try {
      const m = JSON.parse(raw);
      if (
        m.nonce !== nonce ||
        m.method !== 'demo.status' ||
        !Number.isSafeInteger(m.id) ||
        m.id < 1 ||
        seen.has(m.id) ||
        Object.keys(m).length !== 3
      )
        return null;
      seen.add(m.id);
      return { id: m.id, network: 'sandbox', feeCents: fee };
    } catch {
      return null;
    }
  };
}

export type Message = { id: number; body: string; sent: boolean };
export function merge(rows: Message[], incoming: Message) {
  const found = rows.findIndex((row) => row.id === incoming.id);
  if (found < 0) {
    if (rows.length < 200) return [incoming, ...rows];
    const evict = rows.map((item) => item.sent).lastIndexOf(true);
    if (evict < 0) return rows;
    return [incoming, ...rows.slice(0, evict), ...rows.slice(evict + 1)];
  }
  if (rows[found].sent || !incoming.sent) return rows;
  const next = rows.slice();
  next[found] = incoming;
  return next;
}

export class Diagnostics {
  events: { phase: Phase; ms: number }[] = [];
  errors = 0;
  record(phase: Phase, elapsed: number) {
    if (phase === 'unknown' || phase === 'blocked' || phase === 'invalid')
      this.errors++;
    this.events = [
      { phase, ms: Math.max(0, Math.round(elapsed)) },
      ...this.events.slice(0, 29),
    ];
  }
}

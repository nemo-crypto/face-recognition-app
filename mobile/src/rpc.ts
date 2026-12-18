export const rpc = 'https://ethereum-rpc.publicnode.com';
export function eth(hex: string) {
  if (!/^0x(?:0|[1-9a-fA-F][0-9a-fA-F]{0,63})$/.test(hex)) throw Error();
  const raw = BigInt(hex).toString().padStart(19, '0');
  const fraction = raw.slice(-18).replace(/0+$/, '');
  return raw.slice(0, -18) + (fraction ? '.' + fraction : '');
}
export async function balance(address: string, signal: AbortSignal) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw Error();
  async function call(id: number, method: string, params: string[]) {
    const res = await fetch(rpc, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ id, method, params, jsonrpc: '2.0' }),
    });
    if (!res.ok) throw Error();
    const reply = await res.json();
    if (
      reply.jsonrpc !== '2.0' ||
      reply.id !== id ||
      reply.error ||
      typeof reply.result !== 'string'
    )
      throw Error();
    return reply.result as string;
  }
  if ((await call(1, 'eth_chainId', [])) !== '0x1') throw Error();
  return eth(await call(2, 'eth_getBalance', [address, 'latest']));
}

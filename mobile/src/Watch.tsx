import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, AppState } from 'react-native';
import { s, Box, Action } from './ui';
import { balance, rpc } from './rpc';

export function Watch() {
  const [address, edit] = useState('');
  const [note, status] = useState('');
  const pending = useRef<AbortController | null>(null);
  const [busy, set] = useState(false);
  function reset(value: string) {
    pending.current?.abort();
    pending.current = null;
    edit(value);
    status('');
    set(false);
  }
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') reset('');
    });
    return () => {
      sub.remove();
      pending.current?.abort();
      pending.current = null;
    };
  }, []);
  async function query() {
    if (pending.current) return;
    const c = new AbortController();
    pending.current = c;
    set(true);
    status('');
    const timer = setTimeout(() => c.abort(), 10000);
    try {
      const amount = await balance(address, c.signal);
      if (pending.current === c) status(amount + ' ETH');
    } catch {
      if (pending.current === c) status('查询失败，请核对网络后重试');
    } finally {
      clearTimeout(timer);
      if (pending.current === c) {
        pending.current = null;
        set(false);
      }
    }
  }
  return (
    <Box>
      <Text style={s.title}>观察钱包 · Ethereum 主网</Text>
      <Text style={s.body}>
        仅查询 ETH 余额。授权后公开地址会发送至 {rpc}
        ，不会绑定签名账户。请勿输入私钥或助记词。
      </Text>
      <TextInput
        style={s.input}
        value={address}
        onChangeText={reset}
        accessibilityLabel="公开地址"
        placeholder="0x 开头的 42 位地址"
        placeholderTextColor="#9cafc2"
        autoCorrect={false}
        autoCapitalize="none"
      />
      <Action
        text={busy ? '查询中…' : '授权单次查询'}
        on={query}
        disabled={busy || !/^0x[0-9a-fA-F]{40}$/.test(address)}
      />
      {!!note && (
        <Text selectable style={s.accent}>
          {note}
        </Text>
      )}
    </Box>
  );
}

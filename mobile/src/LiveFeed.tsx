import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Action, s } from './ui';
import type { StudioAPI } from './studio';
type Msg = { id: string; text: string };
export function LiveFeed({ api, active }: { api: StudioAPI; active: boolean }) {
  const [online, status] = useState(false);
  const [draft, edit] = useState('');
  const [rows, set] = useState<Msg[]>([]);
  const [pending, hold] = useState<Msg | null>(null);
  const [busy, working] = useState(false);
  const lock = useRef(false),
    generation = useRef(0);
  useEffect(() => {
    if (!active) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const version = generation.current;
      try {
        const data = await api.request<Msg[]>(
          'room',
          'GET',
          undefined,
          ctrl.signal,
        );
        if (!ctrl.signal.aborted && generation.current === version) {
          set(data.slice().reverse());
          status(true);
          hold((old) =>
            old && data.some((m) => m.id === old.id && m.text === old.text)
              ? null
              : old,
          );
        }
      } catch {
        if (!ctrl.signal.aborted) status(false);
      }
      if (!ctrl.signal.aborted) timer = setTimeout(poll, 2500);
    }
    void poll();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [active, api]);
  async function send() {
    if (lock.current || (!pending && !draft.trim())) return;
    lock.current = true;
    working(true);
    const m = pending ?? { id: randomUUID(), text: draft.trim() };
    edit('');
    hold(m);
    try {
      await api.request('room', 'POST', m);
      generation.current++;
      status(true);
      hold(null);
      set((old) => [m, ...old.filter((row) => row.id !== m.id)].slice(0, 100));
    } catch {
      status(false);
    } finally {
      lock.current = false;
      working(false);
    }
  }
  return (
    <View style={[s.stack, { flex: 1, paddingBottom: 0 }]}>
      <Text style={s.title}>共享讨论区 · {online ? '已连接' : '等待同步'}</Text>
      <Text style={s.body}>
        服务端最近 100 条，所有联调成员可见。请勿发送敏感信息。
      </Text>
      {pending ? (
        <Text style={s.accent}>
          {busy ? '发送中' : '结果待确认'} · {pending.text}
        </Text>
      ) : (
        <TextInput
          style={s.input}
          value={draft}
          accessibilityLabel="共享消息"
          maxLength={180}
          onChangeText={edit}
        />
      )}
      <Action
        active
        text={pending ? '按原编号重试' : '发送到讨论区'}
        on={send}
        disabled={busy || (!draft.trim() && !pending)}
      />
      <FlatList
        data={rows}
        keyExtractor={(m) => m.id}
        initialNumToRender={6}
        windowSize={5}
        renderItem={({ item }) => (
          <View style={[s.card, { marginBottom: 10 }]}>
            <Text style={s.body}>{item.text}</Text>
          </View>
        )}
      />
    </View>
  );
}

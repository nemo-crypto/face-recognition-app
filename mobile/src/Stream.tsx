import React, { memo, useEffect, useRef, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import { merge, type Message } from './core';
import { Action, s } from './ui';

const Item = memo(
  ({ row, retry }: { row: Message; retry: (m: Message) => void }) => (
    <View style={[s.card, { marginBottom: 10 }]}>
      <Text style={s.accent}>
        #{row.id} · {row.sent ? '已送达' : '离线待发送'}
      </Text>
      <Text style={s.title}>{row.body}</Text>
      {!row.sent && <Action text="按原编号重试" on={() => retry(row)} />}
    </View>
  ),
);
const key = (m: Message) => String(m.id);
export function Stream({ saving }: { saving: boolean }) {
  const [rows, set] = useState<Message[]>(() =>
    Array.from({ length: 100 }, (_, i) => ({
      id: 100 - i,
      sent: true,
      body: ['ETH · 测试网周报', '移动端性能讨论', '语音房预约提醒'][i % 3],
    })),
  );
  const [offline, toggle] = useState(false);
  const [body, edit] = useState('');
  const full = rows.length === 200 && rows.every((r) => !r.sent);
  const next = useRef(101);
  const online = useRef(true);
  const retry = React.useCallback((row: Message) => {
    if (online.current) set((list) => merge(list, { ...row, sent: true }));
  }, []);
  const render = React.useCallback(
    ({ item }: { item: Message }) => <Item row={item} retry={retry} />,
    [retry],
  );
  useEffect(() => {
    online.current = !offline;
  }, [offline]);
  return (
    <View style={[s.stack, { flex: 1, paddingBottom: 0 }]}>
      <View style={s.row}>
        <Action
          text={offline ? '恢复网络' : '模拟断网'}
          on={() => toggle(!offline)}
        />
        <Text style={s.body}>
          {rows.length} / 200 · {saving ? '节能' : '常规'}窗口
        </Text>
      </View>
      <View style={s.row}>
        <TextInput
          accessibilityLabel="消息"
          placeholder="输入演示消息"
          placeholderTextColor="#9aaabc"
          style={[s.input, { flex: 1 }]}
          maxLength={180}
          value={body}
          onChangeText={edit}
        />
        <Action
          text="发送"
          active
          disabled={full || !body.trim()}
          on={() => {
            const m = { id: next.current++, sent: !offline, body: body.trim() };
            set((list) => merge(list, m));
            edit('');
          }}
        />
      </View>
      {full && <Text style={s.accent}>离线队列已满，请恢复网络并重试。</Text>}
      <FlatList
        data={rows}
        keyExtractor={key}
        renderItem={render}
        initialNumToRender={7}
        maxToRenderPerBatch={6}
        windowSize={saving ? 3 : 7}
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

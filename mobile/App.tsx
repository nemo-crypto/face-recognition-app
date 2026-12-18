import React, { useEffect, useReducer, useState } from 'react';
import {
  AppState,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { requireOptionalNativeModule } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Face } from './src/Face';
import { StudioAPI, empty } from './src/studio';
import { LiveFeed } from './src/LiveFeed';
import { s } from './src/ui';
import { getRandomBytesAsync } from 'expo-crypto';
import { prove } from './src/proof';
import { Wallet, Diagnostics, fee } from './src/core';
import { Recovery } from './src/Recovery';
import { Transfer } from './src/Transfer';
import { Room } from './src/Room';
import { Stream } from './src/Stream';
import { Browser } from './src/Browser';

const power = requireOptionalNativeModule<{ isLowPower(): boolean | null }>(
  'DevicePower',
);
const key = 'studio.demo.pending.v1';
const vault = {
  read: () => SecureStore.getItemAsync(key),
  write: (data: string) =>
    SecureStore.setItemAsync(key, data, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    }),
  clear: () => SecureStore.deleteItemAsync(key),
};
const tabs = ['身份', '钱包', '消息', '语音', '网页', '诊断'];
export default function App() {
  const [wallet] = useState(
    () =>
      new Wallet(
        vault,
        () => new Promise<void>((r) => setTimeout(r, 1300)),
        async (ticket, changed) =>
          prove(ticket, fee, await getRandomBytesAsync(32), changed),
      ),
  );
  const [failures, report] = useReducer((n) => n + 1, 0);
  const [tab, show] = useState(-1);
  const [catalog, change] = useState(empty);
  const [api, connect] = useState<StudioAPI | null>(null);
  const [mode, setMode] = useState('离线演示');
  const [active, focus] = useState(true);
  const [saving, setPower] = useState(() => power?.isLowPower());
  const [seen, visit] = useState(false);
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [metrics] = useState(() => new Diagnostics());
  function update(op: () => unknown) {
    const start = performance.now();
    const task = op();
    refresh();
    void Promise.resolve(task).then(() => {
      metrics.record(wallet.phase, performance.now() - start);
      refresh();
    });
  }
  useEffect(() => {
    update(() => wallet.restore());
    const sub = AppState.addEventListener('change', (v) => {
      focus(v === 'active');
      if (v === 'active') setPower(power?.isLowPower());
      if (v === 'background') {
        wallet.reset();
        refresh();
      }
    });
    return () => sub.remove();
  }, [wallet]);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.page}>
        <StatusBar style="light" />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={{
              paddingHorizontal: 19,
              paddingTop: 10,
              paddingBottom: 6,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={s.title}>Face Studio</Text>
            <Text style={s.accent}>
              {mode} · {saving == null ? '基础' : saving ? '节能' : '标准'}
            </Text>
          </View>
          {tab === -1 && (
            <Recovery onFailure={report}>
              <Face
                catalog={catalog}
                change={change}
                api={api}
                connect={connect}
                mode={mode}
                setMode={setMode}
              />
            </Recovery>
          )}
          {tab === 0 && (
            <Recovery onFailure={report}>
              <Transfer wallet={wallet} update={update} />
            </Recovery>
          )}
          {seen && (
            <View style={{ flex: 1, display: tab === 1 ? 'flex' : 'none' }}>
              <Recovery onFailure={report}>
                {api ? (
                  <LiveFeed api={api} active={active && tab === 1} />
                ) : (
                  <Stream saving={!!saving} />
                )}
              </Recovery>
            </View>
          )}
          {tab === 2 && (
            <Recovery onFailure={report}>
              <Room />
            </Recovery>
          )}
          {tab === 3 && (
            <Recovery onFailure={report}>
              <Browser />
            </Recovery>
          )}
          {tab === 4 && (
            <ScrollView contentContainerStyle={s.stack}>
              <Text style={s.accent}>页面渲染异常 {failures}</Text>
              <Text style={s.hero}>异常状态采样 {metrics.errors}</Text>
              <Text style={s.body}>
                最近 30 次本地钱包操作 ·
                包含模拟等待时间。仅保留阶段和耗时，退出进程清空。
              </Text>
              {metrics.events.map((e, i) => (
                <View key={i} style={s.row}>
                  <Text style={s.accent}>{e.phase}</Text>
                  <Text style={s.body}>{e.ms} ms</Text>
                </View>
              ))}
            </ScrollView>
          )}
        </KeyboardAvoidingView>
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: '#152337',
            paddingVertical: 6,
          }}
        >
          {tabs.map((title, i) => (
            <Pressable
              key={title}
              accessibilityRole="button"
              accessibilityState={{ selected: i === tab + 1 }}
              onPress={() => {
                show(i - 1);
                if (i === 2) visit(true);
              }}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 51,
                gap: 5,
              }}
            >
              <View
                style={{
                  height: 3,
                  width: 20,
                  borderRadius: 4,
                  backgroundColor: i === tab + 1 ? '#78E8CE' : 'transparent',
                }}
              />
              <Text style={i === tab + 1 ? s.accent : s.body}>{title}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

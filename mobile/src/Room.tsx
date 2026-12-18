import React, { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, Text, View } from 'react-native';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { Action, Box, s } from './ui';
import { MicCheck } from './MicCheck';
export function Room() {
  const [state, set] = useState<
    'out' | 'listen' | 'request' | 'denied' | 'muted' | 'open' | 'retry'
  >('out');
  const [foreground, visible] = useState(AppState.currentState === 'active');
  const [speaker, tick] = useState(0);
  useEffect(() => {
    if (!foreground || state === 'out' || state === 'retry') return;
    const h = setInterval(() => tick((n) => (n + 1) % 3), 1900);
    return () => clearInterval(h);
  }, [state, foreground]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (v) => {
      visible(v === 'active');
      if (v === 'background') set((prev) => (prev === 'open' ? 'muted' : prev));
    });
    return () => {
      sub.remove();
    };
  }, []);
  return (
    <ScrollView contentContainerStyle={s.stack}>
      <Box>
        <Text style={s.accent}>ROOM 03 / 交互原型</Text>
        <Text style={s.hero}>移动开发圆桌</Text>
        <Text style={s.body}>
          成员与发言为模拟状态。仅手动自检会录音，不传输音频。
        </Text>
        {state === 'out' ? (
          <Action active text="以听众身份加入" on={() => set('listen')} />
        ) : state === 'retry' ? (
          <Action active text="重连并保持静音" on={() => set('listen')} />
        ) : (
          <>
            <View style={s.row}>
              {['Mia', 'Kai', 'Lin'].map((n, i) => (
                <Text key={n} style={speaker === i ? s.accent : s.body}>
                  {speaker === i ? '● ' : ''}
                  {n}
                </Text>
              ))}
            </View>
            {state === 'open' && <MicCheck />}
            {state === 'denied' && (
              <Action
                text="权限未开启 · 前往设置"
                on={() =>
                  void Linking.openSettings().catch(() => set('denied'))
                }
              />
            )}
            <Action
              active
              disabled={state === 'request'}
              text={
                state === 'open'
                  ? '结束自检模式'
                  : state === 'request'
                    ? '等待系统授权'
                    : '授权麦克风自检'
              }
              on={async () => {
                if (state === 'open') {
                  set('muted');
                  return;
                }
                set('request');
                try {
                  const r = await requestRecordingPermissionsAsync();
                  set((prev) =>
                    prev !== 'request'
                      ? prev
                      : !r.granted
                        ? 'denied'
                        : AppState.currentState === 'active'
                          ? 'open'
                          : 'muted',
                  );
                } catch {
                  set((prev) => (prev === 'request' ? 'denied' : prev));
                }
              }}
            />
            <Action text="模拟断线" on={() => set('retry')} />
          </>
        )}
        {state !== 'out' && <Action text="离开房间" on={() => set('out')} />}
      </Box>
    </ScrollView>
  );
}

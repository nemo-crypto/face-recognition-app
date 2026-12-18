import React, { useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import {
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { Action, s } from './ui';

export function MicCheck() {
  const recorder = useAudioRecorder({
    ...RecordingPresets.LOW_QUALITY,
    isMeteringEnabled: true,
  });
  const snapshot = useAudioRecorderState(recorder, 150);
  const [note, show] = useState('');
  const [busy, set] = useState(false);
  const running = useRef(false);
  const active = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const uri = useRef('');
  async function finish() {
    if (!running.current) return;
    running.current = false;
    clearTimeout(timer.current);
    let result = '自检结束';
    try {
      await recorder.stop();
    } catch {
      /* A native duration limit may already have stopped it. */
    }
    try {
      const path = uri.current || recorder.uri;
      if (path && path.startsWith(Paths.cache.uri.replace(/\/$/, '') + '/')) {
        const file = new File(path);
        if (file.exists) file.delete();
      } else result = '请检查应用录音缓存';
    } catch {
      result = '录音缓存清理失败';
    }
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    if (active.current) {
      set(false);
      show(result);
    }
  }
  useEffect(() => {
    active.current = true;
    const sub = AppState.addEventListener('change', (v) => {
      if (v !== 'active') void finish();
    });
    return () => {
      active.current = false;
      sub.remove();
      void finish();
    };
  }, [recorder]);
  async function test() {
    if (running.current || AppState.currentState !== 'active') return;
    running.current = true;
    uri.current = '';
    set(true);
    show('');
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      if (!running.current || !active.current) return;
      await recorder.prepareToRecordAsync();
      uri.current = recorder.uri ?? '';
      if (!running.current || !active.current) {
        running.current = true;
        await finish();
        return;
      }
      recorder.record({ forDuration: 3 });
      timer.current = setTimeout(() => void finish(), 3000);
    } catch {
      await finish();
      if (active.current) show('设备不可用，请检查麦克风');
    }
  }
  return (
    <>
      <Text style={s.body}>自检将临时录音 3 秒，结束后尝试删除，不上传。</Text>
      <Action
        text={busy ? '正在检测输入…' : '开始 3 秒自检'}
        on={test}
        disabled={busy}
      />
      <View style={{ height: 6, backgroundColor: '#263d51' }}>
        <View
          style={{
            height: 6,
            backgroundColor: '#78e8ce',
            width: `${busy ? Math.max(0, Math.min(100, 100 + (snapshot.metering ?? -100))) : 0}%`,
          }}
        />
      </View>
      {!!note && <Text style={s.accent}>{note}</Text>}
    </>
  );
}

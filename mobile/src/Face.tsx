import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Image,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Action, Box, s } from './ui';
import { capture } from './capture';
import { sample } from './sample';
import {
  decision,
  empty,
  local,
  Problem,
  server,
  StudioAPI,
  validate,
  type Catalog,
  type Result,
} from './studio';

type Screen = '登记' | '核验' | '记录' | '连接';
type Props = {
  catalog: Catalog;
  change: (value: Catalog) => void;
  api: StudioAPI | null;
  connect: (api: StudioAPI | null) => void;
  mode: string;
  setMode: (mode: string) => void;
};
export function Face({ catalog, change, api, connect, mode, setMode }: Props) {
  const [screen, setScreen] = useState<Screen>('登记');
  const [person, select] = useState('');
  const [name, setName] = useState('体验用户');
  const [token, editToken] = useState('');
  const [photo, preview] = useState('');
  const [consent, allow] = useState(false);
  const [note, notice] = useState('');
  const [busy, working] = useState(false);
  const task = useRef<AbortController | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const selected =
    catalog.people.find((p) => p.id === person) ?? catalog.people[0];
  function reset() {
    allow(false);
    preview('');
    notice('');
    editToken('');
  }
  function open(next: Screen) {
    reset();
    setScreen(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        allow(false);
        preview('');
        editToken('');
      }
    });
    return () => {
      sub.remove();
      task.current?.abort();
    };
  }, []);
  async function run(job: (sig: AbortSignal) => Promise<void>) {
    if (task.current) return;
    const ctrl = new AbortController();
    task.current = ctrl;
    working(true);
    notice('');
    try {
      await job(ctrl.signal);
    } catch (e) {
      if (!ctrl.signal.aborted)
        notice(
          e instanceof Problem
            ? e.message
            : '操作未完成，请检查权限、图片尺寸或服务状态',
        );
    } finally {
      task.current = null;
      if (!ctrl.signal.aborted) working(false);
    }
  }
  function choose(camera: boolean) {
    void run(async (signal) => {
      allow(false);
      preview('');
      const result = await capture(camera);
      if (result && !signal.aborted) preview(result);
    });
  }
  function refresh() {
    if (!api) return;
    void run(async (sig) => {
      const data = await api.list(sig);
      if (!sig.aborted) {
        change(data);
        allow(false);
        notice('已刷新');
      }
    });
  }
  function submit() {
    const enroll = screen === '登记';
    const subject = enroll ? name.trim() : (selected?.name ?? '');
    try {
      validate(subject, photo, consent);
    } catch (e) {
      notice((e as Error).message);
      return;
    }
    void run(async (sig) => {
      allow(false);
      let next: Catalog;
      let result: Result | undefined;
      if (api) {
        const response = await api.request<Result>(
          enroll ? 'subjects' : 'verifications',
          'POST',
          {
            ...(enroll ? { name: subject } : { subject_id: selected.id }),
            image: photo,
            consent: true,
          },
          sig,
        );
        if (sig.aborted) return;
        if (enroll) select(response.id);
        else result = response;
        preview('');
        try {
          next = await api.list(sig);
        } catch {
          throw new Problem('已提交，刷新失败。请刷新列表，不要重复提交。');
        }
      } else {
        next = local(
          catalog,
          randomUUID(),
          enroll ? 'enroll' : 'verify',
          enroll ? subject : selected.id,
        );
        if (enroll) select(next.people[0].id);
        else result = next.records[0];
      }
      if (sig.aborted) return;
      change(next);
      open(enroll ? '核验' : '记录');
      notice(enroll ? '登记完成，请重新选图核验' : decision(result!));
    });
  }
  function remove() {
    if (!selected) return;
    Alert.alert('删除人员？', '将一并删除参考照和关联记录，无法撤销。', [
      { text: '取消', style: 'cancel' },
      {
        text: '确认删除',
        style: 'destructive',
        onPress: () =>
          void run(async (sig) => {
            if (api)
              await api.request(
                'subjects/' + encodeURIComponent(selected.id),
                'DELETE',
                undefined,
                sig,
              );
            if (sig.aborted) return;
            change(local(catalog, '', 'remove', selected.id));
            select('');
            open('登记');
            notice('已删除人员与关联记录');
          }),
      },
    ]);
  }
  const records = catalog.records.filter((r) => r.subject_id === selected?.id);
  const [limit, more] = useState(10);
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={s.stack}
    >
      <View style={s.row}>
        {(['登记', '核验', '记录', '连接'] as const).map((k) => (
          <Action
            key={k}
            active={screen === k}
            disabled={busy}
            text={k}
            on={() => open(k)}
          />
        ))}
      </View>
      {!!note && (
        <Text accessibilityLiveRegion="polite" style={s.accent}>
          {note}
        </Text>
      )}
      {screen === '连接' ? (
        <Box>
          <Text style={s.hero}>数据来源</Text>
          <Text style={s.body}>当前模式 · {mode}</Text>
          <Text style={s.body}>
            {server} · 只连接本机 Go
            服务。切换模式会清空当前会话，服务端资料需单独删除。
          </Text>
          {api ? (
            <Action
              text="断开并返回离线"
              disabled={busy}
              on={() => {
                connect(null);
                change(empty());
                setMode('离线演示');
                open('登记');
              }}
            />
          ) : (
            <>
              <TextInput
                value={token}
                onChangeText={editToken}
                style={s.input}
                autoCorrect={false}
                autoCapitalize="none"
                secureTextEntry
                placeholderTextColor="#9cafc2"
                placeholder="访问令牌（按需填写）"
              />
              <Action
                text="连接本机服务"
                active
                disabled={busy}
                on={() =>
                  void run(async (sig) => {
                    const client = new StudioAPI(token.trim());
                    const health = await client.request<{ mode: string }>(
                      'health',
                      'GET',
                      undefined,
                      sig,
                    );
                    if (!['demo', 'remote'].includes(health.mode))
                      throw new Problem('未知服务模式');
                    const data = await client.list(sig);
                    if (sig.aborted) return;
                    setMode(health.mode === 'demo' ? 'Go 演示' : 'Go 外部模型');
                    connect(client);
                    change(data);
                    select('');
                    open('登记');
                    notice('服务已连接');
                  })
                }
              />
            </>
          )}
        </Box>
      ) : (
        <>
          {screen !== '登记' && (
            <Box>
              <Text style={s.title}>选择人员 · {catalog.people.length}</Text>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 8 }}
              >
                {catalog.people.map((p) => (
                  <Action
                    key={p.id}
                    text={p.name}
                    disabled={busy}
                    active={selected?.id === p.id}
                    on={() => {
                      reset();
                      more(10);
                      select(p.id);
                    }}
                  />
                ))}
              </ScrollView>
              {!selected && <Action text="先去登记" on={() => open('登记')} />}
              {api && <Action text="刷新" disabled={busy} on={refresh} />}
            </Box>
          )}
          {screen === '记录' ? (
            <Box>
              <Text style={s.title}>核验记录 · {records.length}</Text>
              {!records.length && <Text style={s.body}>当前没有记录</Text>}
              {records.slice(0, limit).map((r) => (
                <View key={r.id}>
                  <Text style={s.title}>{decision(r)}</Text>
                  <Text style={s.body}>
                    {r.name} · {new Date(r.created_at).toLocaleString()}
                  </Text>
                </View>
              ))}
              {records.length > limit && (
                <Action text="查看更多" on={() => more(limit + 10)} />
              )}
              {selected && (
                <Action text="删除人员及记录" disabled={busy} on={remove} />
              )}
            </Box>
          ) : (
            (screen === '登记' || selected) && (
              <Box>
                <Text style={s.accent}>
                  {mode} / {screen === '登记' ? '参考照片' : '本次核验照片'}
                </Text>
                <View style={{ alignItems: 'center', gap: 9 }}>
                  <View
                    style={{
                      height: 118,
                      width: 118,
                      borderColor: '#78E8CE',
                      borderWidth: 2,
                      borderRadius: 59,
                      overflow: 'hidden',
                    }}
                  >
                    <Image
                      accessibilityLabel={photo ? '预览' : '示例占位'}
                      source={{ uri: photo || sample }}
                      style={{
                        width: 114,
                        height: 114,
                        opacity: photo ? 1 : 0.38,
                      }}
                    />
                  </View>
                  <Text style={s.body}>
                    {photo === sample
                      ? '合成示例图'
                      : photo
                        ? '已选择照片'
                        : '未选择照片'}
                  </Text>
                  <View style={s.row}>
                    <Action
                      text="示例图"
                      disabled={busy}
                      on={() => {
                        reset();
                        preview(sample);
                      }}
                    />
                    <Action
                      text="拍照"
                      disabled={busy}
                      on={() => choose(true)}
                    />
                    <Action
                      text="选图"
                      disabled={busy}
                      on={() => choose(false)}
                    />
                  </View>
                </View>
                {screen === '登记' && (
                  <TextInput
                    accessibilityLabel="人员代号"
                    style={s.input}
                    value={name}
                    editable={!busy}
                    onChangeText={(v) => {
                      setName(v);
                      allow(false);
                    }}
                    maxLength={50}
                  />
                )}
                <Text style={s.body}>
                  {api
                    ? (screen === '登记'
                        ? '将上传并保存参考照。'
                        : '上传本次照片，不保存核验照。') +
                      (mode === 'Go 外部模型'
                        ? '核验时两张照片将交给外部模型。'
                        : '服务仅模拟流程。')
                    : '仅本次会话 · 不保存照片，不识别身份。'}
                </Text>
                <Action
                  text={consent ? '✓ 已确认本次授权' : '确认本次图片授权'}
                  disabled={!photo || busy}
                  active={consent}
                  on={() => allow(!consent)}
                />
                <Action
                  active
                  disabled={!photo || !consent || busy}
                  text={
                    busy
                      ? '处理中…'
                      : screen === '登记'
                        ? '保存登记'
                        : '开始核验'
                  }
                  on={submit}
                />
                {api && (
                  <Action text="刷新人员与记录" on={refresh} disabled={busy} />
                )}
              </Box>
            )
          )}
        </>
      )}
    </ScrollView>
  );
}

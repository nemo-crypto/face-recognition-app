import { Watch } from './Watch';
import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { amount, fee, money, type Scenario, type Wallet } from './core';
import { s, Action, Box } from './ui';

import * as DeviceAuth from 'expo-local-authentication';
async function authenticate() {
  const auth = await DeviceAuth.authenticateAsync({
    promptMessage: '确认此次离线演示签名',
    disableDeviceFallback: true,
    biometricsSecurityLevel: 'strong',
    cancelLabel: '取消',
  });
  return auth.success;
}
const states = {
  boot: '恢复会话中',
  offline: '尚未连接',
  connected: '等待授权',
  authorized: '已授权查看账户',
  review: '核对本次交易',
  signing: '等待离线签名…',
  unknown: '待查单 · 禁止重发',
  settled: '回执已确认',
  rejected: '未授权或设备不可用 · 未扣款',
  invalid: '金额被修改 · 验签未通过',
  blocked: '无法确认本机记录，已暂停交易',
};
const choices = {
  confirmed: '成功',
  rejected: '拒签',
  timeout: '超时',
  tampered: '改动 1 分',
};
export function Transfer({
  wallet: w,
  update,
}: {
  wallet: Wallet;
  update: (op: () => unknown) => void;
}) {
  const [value, set] = useState('25.00');
  const [result, choose] = useState<Scenario>('confirmed');
  const t = w.ticket,
    p = w.phase,
    n = amount(value);
  return (
    <ScrollView
      contentContainerStyle={s.stack}
      keyboardShouldPersistTaps="handled"
    >
      <Box>
        <Text style={s.accent}>SANDBOX / {w.account}</Text>
        <Text accessibilityLiveRegion="polite" style={s.hero}>
          {states[p]}
        </Text>
        <Text style={s.body}>
          演示钱包 · 一次性 Ed25519 签名，不广播。每笔上限
          $100，手续费从总额中扣除。
        </Text>
        {p === 'offline' && (
          <Action
            text="连接演示钱包"
            active
            on={() => update(() => w.connect())}
          />
        )}
        {p === 'connected' && (
          <Action
            text="仅允许查看当前账户"
            active
            on={() => update(() => w.authorize())}
          />
        )}
        {p === 'blocked' && (
          <Action text="重读安全存储" on={() => update(() => w.restore())} />
        )}
      </Box>
      {p === 'authorized' && (
        <Box>
          <Text style={s.title}>发给 Alice · Demo USD</Text>
          <TextInput
            accessibilityLabel="扣款金额"
            keyboardType="decimal-pad"
            value={value}
            onChangeText={set}
            style={s.input}
            maxLength={8}
          />
          <Text style={s.body}>
            {n === null
              ? '金额需大于 0.25，最多两位小数。'
              : `手续费 $0.25    实际到账 $${money(n - fee)}`}
          </Text>
          <Action
            active
            text="核对交易"
            disabled={!n}
            on={() => update(() => w.review(value, randomUUID()))}
          />
        </Box>
      )}
      {t && (
        <Box>
          <Text style={s.accent}>Sandbox / {t.account} → Alice</Text>
          <Text style={s.hero}>${money(t.cents - fee)} USD 到账</Text>
          <Text style={s.body}>扣款 ${money(t.cents)} · 费用 $0.25</Text>
          <Text selectable style={s.body}>
            请求编号 {t.id}
          </Text>
          {p === 'review' && (
            <>
              <Text style={s.title}>模拟结果</Text>
              <View style={s.row}>
                {(Object.keys(choices) as Scenario[]).map((k) => (
                  <Action
                    key={k}
                    active={k === result}
                    text={choices[k]}
                    on={() => choose(k)}
                  />
                ))}
              </View>
              <Action
                active
                text="确认并离线签名"
                on={() => update(() => w.sign(result))}
              />
              <Action
                text="设备认证后签名"
                on={() => update(() => w.sign(result, authenticate))}
              />
              <Text style={s.body}>
                此选项使用设备已录入的生物信息。普通离线签名仅用于演示，不代表身份核验。
              </Text>
            </>
          )}
          {p === 'unknown' && (
            <Action
              active
              text="按原编号模拟查询成功回执"
              on={() => update(() => w.check())}
            />
          )}
        </Box>
      )}
      {!['boot', 'unknown', 'blocked'].includes(p) && (
        <View style={s.row}>
          <Action text="切换账户" on={() => update(() => w.reset(true))} />
          {p !== 'offline' && (
            <Action text="结束会话" on={() => update(() => w.reset())} />
          )}
        </View>
      )}
      {p === 'offline' && <Watch />}
    </ScrollView>
  );
}

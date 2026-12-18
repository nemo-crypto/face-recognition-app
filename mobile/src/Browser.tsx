import React, { useMemo, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import WebView from 'react-native-webview';
import { randomUUID } from 'expo-crypto';
import { bridge, origin, trustedPage } from './core';
import { s, Action } from './ui';

function Page() {
  const ref = useRef<WebView<object>>(null);
  const [status, set] = useState('等待页面请求');
  const { source, receive } = useMemo(() => {
    const nonce = randomUUID();
    const html = `<!doctype html><html lang="zh"><head>
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
 <style>body{background:#152337;color:white;padding:14px;font:17px system-ui}button{color:#081c24;font-weight:600;padding:14px;background:#78e8ce;border:0;border-radius:10px;margin:5px;font-size:16px}</style></head>
 <body><p>本地网页 · 无外部资源</p><button id="read">查询费率</button><button id="deny">请求签名</button><p id="out"></p>
 <script nonce="${nonce}">let id=0;
 const out=document.getElementById('out');
 function send(method){out.textContent='请求 #'+(++id);window.ReactNativeWebView.postMessage(JSON.stringify({id,nonce:'${nonce}',method}))}
 document.getElementById('read').onclick=()=>send('demo.status');
 document.getElementById('deny').onclick=()=>send('sign');
 function reply(e){const m=JSON.parse(e.data);if(m.id===id)out.textContent=m.network+' · '+m.feeCents+' cents'}
 window.addEventListener('message',reply);document.addEventListener('message',reply);
 </script></body></html>`;
    return { receive: bridge(nonce), source: { html, baseUrl: origin } };
  }, []);
  return (
    <>
      <Text accessibilityLiveRegion="polite" style={s.accent}>
        {status}
      </Text>
      <WebView<object>
        ref={ref}
        source={source}
        originWhitelist={['*']}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        domStorageEnabled={false}
        javaScriptCanOpenWindowsAutomatically={false}
        onOpenWindow={() => set('已拒绝新窗口')}
        onShouldStartLoadWithRequest={(r) =>
          trustedPage(r.url) || r.url === 'about:blank'
        }
        onMessage={({ nativeEvent: e }) => {
          const reply = receive(e.url, e.data);
          if (!reply) {
            set('请求被拒绝 · 只开放 demo.status');
            return;
          }
          set('已响应请求 #' + reply.id);
          ref.current?.postMessage(JSON.stringify(reply));
        }}
      />
    </>
  );
}
export function Browser() {
  const [key, reload] = useState(0);
  return (
    <View style={[s.stack, { flex: 1 }]}>
      <Text style={s.title}>WebView · 双向通信</Text>
      <Page key={key} />
      <Action text="重建页面并轮换会话" on={() => reload(key + 1)} />
    </View>
  );
}

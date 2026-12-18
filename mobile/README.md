# Face Studio · React Native 实践指南

Expo 58、React Native 0.88、TypeScript。移动端独立安装，Web 与移动端复用 Go HTTP 协议。默认使用合成头像和内存数据，无需账号或云服务。请勿使用真实身份资料、钱包密钥或生产凭据。

## 运行

在 mobile 目录使用 Node 24 和 npm ci。Android 需要 Android SDK、JDK 和已启动的模拟器，iOS 需要 macOS、Xcode 与 CocoaPods。使用开发构建加载本地 Swift 和 Kotlin 模块。

```sh
npm ci
npm run android
# 或
npm run ios
```

如需两台客户端共享数据，在仓库根目录另开终端运行以下命令。仅在隔离的开发环境测试，默认没有用户级访问控制。

```sh
env -u FACE_PROVIDER_URL -u FACE_API_TOKEN go run ./backend/cmd/server -data "$(mktemp -d)"
# Android 模拟器或 USB 调试设备
adb reverse tcp:8080 tcp:8080
```

iOS 模拟器直接访问宿主机。选择「身份 → 连接 → 连接本机服务」。客户端固定访问 127.0.0.1，iOS 真机不能用这个地址直连 Mac。切换模式清空当前身份列表，断开不会删除服务端数据。连接令牌仅驻留内存。Go 演示会在数据目录保留登记资料，结束后在「记录」删除测试人员。外部模型配置见[后端协议](../docs/architecture.md)，需要独立评估供应商的授权、留存和删除机制。

## 演示脚本

| 场景 | 操作和预期 | 源码 |
|---|---|---|
| 核验 | 示例图 → 确认本次图片授权 → 保存登记。再次选图授权 → 开始核验 → 演示完成。删除人员后关联记录消失。换图或进入后台后重新授权。 | [采集](src/capture.ts) · [身份](src/Face.tsx) |
| 钱包 | 连接演示钱包 → 仅允许查看当前账户 → 核对交易。分别尝试拒绝、改动 1 分、超时。超时后杀进程再打开，按原编号模拟查单，确认禁止重复提交。 | [状态机](src/core.ts) · [签名](src/proof.ts) |
| 设备认证 | 在已录入生物信息的设备点「设备认证后签名」，取消或认证失败应停止该次请求。普通演示签名入口仍可用。 | [交易页](src/Transfer.tsx) |
| 只读链查询 | 使用公开测试地址，确认后向 ethereum-rpc.publicnode.com 发送地址并查询主网余额。核对 chainId 和整数 wei，切后台取消。服务商可见地址与 IP。 | [RPC](src/rpc.ts) |
| 消息与信息流 | 离线模式模拟断网，发送消息，再恢复并按原编号重试。联机模式两台客户端进入消息页，核对共享消息。前台每 2.5 秒轮询，服务仅在最近 100 条内按 ID 去重，重启清空，无私聊隔离。 | [本地](src/Stream.tsx) · [联机](src/LiveFeed.tsx) · [服务](../backend/internal/app/room.go) |
| 语音 | 以听众加入，模拟掉线，重连应静音。可单独授权进行 3 秒本地麦克风电平测试，结束清理临时文件。 | [房间](src/Room.tsx) · [麦克风](src/MicCheck.tsx) |
| WebView | 查询费率应收到 25 cents，签名请求应拒绝。仅加载内置 HTML，CSP 限制脚本，原生侧检查来源、nonce、编号和方法。不要直接替换为外部网页。 | [网页](src/Browser.tsx) |
| 稳定性 | 切换系统低电量设置，重新进入应用查看诊断与列表窗口。检查错误恢复和最近事件中无照片、令牌、签名或消息正文。 | [原生模块](modules/device-power) · [入口](App.tsx) |

离线核验只保存内存中的人员和演示记录，不会推断身份。系统生物认证与人脸业务分离。钱包使用临时 Ed25519 密钥和模拟回执，SecureStore 保存待查标识，无资产广播、托管或 WalletConnect 会话。语音房成员与网络切换为模拟，未接入 WebRTC 媒体服务器。

## 验证与交付

```sh
npm run typecheck
npm test
npm run bundle
npm run test:service  # 仅对上面的临时 Go demo，写入测试消息
python3 tests/android_smoke.py emulator-5554
# 已安装 iOS 开发包，Metro 运行中，Ruby 可加载 xcodeproj
RUN_GO=1 tests/ios/smoke.sh <模拟器UDID>
```

界面测试使用专用模拟器和空会话。省略 RUN_GO 时跳过本机服务用例。[Actions](../.github/workflows/native.yml) 做静态检查、测试、依赖审计和双端导出，手动触发增加双端原生编译。原生目录由 Expo 生成，持久变更写入 app.json、配置插件和 modules。

上架前先移除开发入口与本机明文例外，接入 HTTPS、分用户鉴权、会话过期、服务端交易幂等和真实钱包确认。使用独立签名与内部测试渠道，核对隐私披露、权限拒绝、数据删除、真机相机与后台恢复。用 Instruments 和 Android Studio Profiler 对比列表滚动、图片峰值内存和长时间进退房；上传符号及 source map 至受控崩溃平台前验证脱敏。当前错误边界只覆盖 React 渲染异常，尚无原生崩溃上报、商店发布或真机性能结论。

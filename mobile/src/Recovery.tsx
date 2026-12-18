import React from 'react';
import { Text, View } from 'react-native';
import { Action, s } from './ui';

// Wallet ownership stays above the boundary; retrying a view cannot resend.
export class Recovery extends React.Component<
  React.PropsWithChildren<{ onFailure: () => void }>,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={s.stack}>
        <Text style={s.title} accessibilityRole="alert">
          当前页面暂时不可用
        </Text>
        <Text style={s.body}>已保留会话。重新加载页面不会自动提交交易。</Text>
        <Action
          text="重新加载页面"
          active
          on={() => this.setState({ failed: false })}
        />
      </View>
    );
  }
}

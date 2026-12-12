import React, { Component, ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Title, Hint, C } from '../ui';
export class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View
        style={{
          flex: 1,
          gap: 14,
          padding: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: C.bg,
        }}
      >
        <Title>页面没能打开</Title>
        <Hint>请重试，或重新打开 Body。</Hint>
        <Button label="重试" onPress={() => this.setState({ failed: false })} />
      </View>
    );
  }
}

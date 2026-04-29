/**
 * ErrorBoundary — Custom error boundary for better UX on errors.
 */

import React, { Component, type ReactNode } from 'react';
import { Paper, Stack, Title, Text, Button, Group, ThemeIcon, Code } from '@mantine/core';
import { IconAlertTriangle, IconRefresh, IconHome } from '@tabler/icons-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.hash = '#/dashboard';
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <Stack
          align="center"
          justify="center"
          style={{ minHeight: '100vh', padding: 24, background: 'var(--content-bg)' }}
        >
          <Paper p="xl" radius="lg" withBorder style={{ maxWidth: 500, width: '100%' }}>
            <Stack align="center" gap="lg">
              <ThemeIcon size={64} radius="xl" color="red" variant="light">
                <IconAlertTriangle size={32} stroke={1.5} />
              </ThemeIcon>

              <Stack align="center" gap={4}>
                <Title order={3} ta="center">
                  Something went wrong
                </Title>
                <Text c="dimmed" size="sm" ta="center">
                  An unexpected error occurred. Please try refreshing the page.
                </Text>
              </Stack>

              {this.state.error && (
                <Code
                  block
                  style={{
                    width: '100%',
                    maxHeight: 120,
                    overflow: 'auto',
                    fontSize: 11,
                  }}
                >
                  {this.state.error.message}
                </Code>
              )}

              <Group gap="sm">
                <Button
                  leftSection={<IconRefresh size={16} />}
                  onClick={this.handleReload}
                  variant="filled"
                  color="brand"
                >
                  Refresh Page
                </Button>
                <Button
                  leftSection={<IconHome size={16} />}
                  onClick={this.handleGoHome}
                  variant="light"
                  color="gray"
                >
                  Go to Dashboard
                </Button>
              </Group>
            </Stack>
          </Paper>
        </Stack>
      );
    }

    return this.props.children;
  }
}

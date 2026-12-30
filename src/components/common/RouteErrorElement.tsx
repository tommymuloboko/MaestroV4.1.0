import { uiText, useUiLanguage } from '@/lib/i18n';
/**
 * RouteErrorElement - Error element for React Router.
 * Displays a user-friendly error page when a route fails.
 */

import { useRouteError, isRouteErrorResponse, useNavigate } from 'react-router-dom';
import { Paper, Stack, Title, Text, Button, Group, ThemeIcon, Code } from '@mantine/core';
import { IconAlertTriangle, IconRefresh, IconHome, IconArrowLeft } from '@tabler/icons-react';

export function RouteErrorElement() {
  useUiLanguage();
  const error = useRouteError();
  const navigate = useNavigate();

  let errorMessage = 'An unexpected error occurred.';
  let errorStatus = '';

  if (isRouteErrorResponse(error)) {
    errorStatus = `${error.status}`;
    errorMessage = error.statusText || error.data?.message || errorMessage;
    
    if (error.status === 404) {
      errorMessage = 'The page you are looking for does not exist.';
    }
  } else if (error instanceof Error) {
    errorMessage = error.message;
  }

  const handleReload = () => {
    window.location.reload();
  };

  const handleGoHome = () => {
    navigate('/dashboard', { replace: true });
  };

  const handleGoBack = () => {
    navigate(-1);
  };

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
            {errorStatus && (
              <Text size="xl" fw={700} c="red">
                {errorStatus}
              </Text>
            )}
            <Title order={3} ta="center">
              {errorStatus === '404' ? uiText('ui.Page_Not_Found') : uiText('ui.Something_went_wrong')}
            </Title>
            <Text c="dimmed" size="sm" ta="center">
              {errorMessage}
            </Text>
          </Stack>

          {error instanceof Error && error.stack && (
            <Code
              block
              style={{
                width: '100%',
                maxHeight: 100,
                overflow: 'auto',
                fontSize: 10,
              }}
            >
              {error.stack}
            </Code>
          )}

          <Group gap="sm">
            <Button
              leftSection={<IconArrowLeft size={16} />}
              onClick={handleGoBack}
              variant="light"
              color="gray"
            >{uiText('ui.Go_Back')}</Button>
            <Button
              leftSection={<IconHome size={16} />}
              onClick={handleGoHome}
              variant="filled"
              color="brand"
            >{uiText('nav.dashboard')}</Button>
            <Button
              leftSection={<IconRefresh size={16} />}
              onClick={handleReload}
              variant="subtle"
              color="gray"
            >{uiText('common.refresh')}</Button>
          </Group>
        </Stack>
      </Paper>
    </Stack>
  );
}

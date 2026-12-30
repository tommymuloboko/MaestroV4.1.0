import { uiText, useUiLanguage } from '@/lib/i18n';
import { Center, Text } from '@mantine/core';

export function ExceptionOfflineSalesReport() {
  useUiLanguage();
  return (
    <Center h={300}>
      <Text fw={600} size="lg" c="dimmed" ta="center">{uiText('reports.exceptionOfflineSales.atgNotInstalled')}</Text>
    </Center>
  );
}

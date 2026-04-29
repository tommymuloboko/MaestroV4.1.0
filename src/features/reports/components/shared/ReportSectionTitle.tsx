import { Box, Text } from '@mantine/core';

interface ReportSectionTitleProps {
  children: string;
}

export function ReportSectionTitle({ children }: ReportSectionTitleProps) {
  return (
    <Box
      pl="sm"
      py={5}
      mb={8}
      style={{
        borderLeft: '3px solid var(--mantine-color-green-6)',
        background: 'var(--mantine-color-default)',
      }}
    >
      <Text
        fw={600}
        size="xs"
        tt="uppercase"
        c="dimmed"
        style={{ letterSpacing: '0.6px' }}
      >
        {children}
      </Text>
    </Box>
  );
}

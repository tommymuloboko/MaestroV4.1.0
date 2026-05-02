import { useNavigate } from 'react-router-dom';
import { Screen } from '@/layouts/Screen';
import { SimpleGrid, Paper, Text, ThemeIcon, Stack, UnstyledButton } from '@mantine/core';
import {
  IconDatabase,
  IconUsers,
  IconKey,
  IconBuildingStore,
  IconRefresh,
  IconFileExport,
  IconShield,
} from '@tabler/icons-react';
import { paths } from '@/routes/paths';

const adminActions = [
  { label: 'User Management', description: 'Manage system users and roles', icon: IconUsers, color: 'blue', to: null },
  { label: 'Station Configuration', description: 'Configure station settings and parameters', icon: IconBuildingStore, color: 'teal', to: null },
  { label: 'Access Control', description: 'Manage permissions and access levels', icon: IconKey, color: 'violet', to: null },
  { label: 'Data Management', description: 'Backup, restore and manage system data', icon: IconDatabase, color: 'orange', to: null },
  { label: 'System Reset', description: 'Reset modules and clear cache', icon: IconRefresh, color: 'red', to: null },
  { label: 'Data Export', description: 'Export system data and reports', icon: IconFileExport, color: 'green', to: null },
  { label: 'Fueling Rules', description: 'Configure Fuel POS fueling rules for accounts', icon: IconShield, color: 'grape', to: paths.fuelPosRules },
];

export function AdminFunctionsScreen() {
  const navigate = useNavigate();

  return (
    <Screen title="Admin Functions">
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {adminActions.map((action) => (
          <UnstyledButton key={action.label} style={{ display: 'block' }} onClick={() => action.to && navigate(action.to)}>
            <Paper withBorder p="lg" radius="md" style={{ cursor: action.to ? 'pointer' : 'default', transition: 'box-shadow 150ms ease' }}
              onMouseEnter={e => (e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.12)')}
              onMouseLeave={e => (e.currentTarget.style.boxShadow = 'none')}
            >
              <Stack gap="sm">
                <ThemeIcon size={48} radius="md" color={action.color} variant="light">
                  <action.icon size={26} />
                </ThemeIcon>
                <div>
                  <Text fw={600} size="sm">{action.label}</Text>
                  <Text size="xs" c="dimmed" mt={2}>{action.description}</Text>
                </div>
              </Stack>
            </Paper>
          </UnstyledButton>
        ))}
      </SimpleGrid>
    </Screen>
  );
}

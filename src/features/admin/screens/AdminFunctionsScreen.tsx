import { uiText } from '@/lib/i18n';
import { getStoredTokens } from '@/lib/storage/secureStore';
import { useAuth } from '@/hooks/useAuth';
import { useAccess } from '@/features/access/useAccess';
import { notifications } from '@mantine/notifications';
import { IconLock } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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

export function AdminFunctionsScreen() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const {user}=useAuth();
  const {can,session}=useAccess();
  const demo=getStoredTokens()?.accessToken==='demo';
  const station=user?.stationId;
  const passwordAllowed=!demo && !!session.data?.administrator && can('settings.stations');
  async function openSupport(){
    if(!passwordAllowed)return;
    try{
      const updated=await session.refetch();
      if(updated.isError||!updated.data?.administrator||!updated.data.grants.includes('settings.stations')){
        notifications.show({color:'red',message:uiText('ui.Administrator_access_is_required')});
        return;
      }
      const token=getStoredTokens()?.accessToken;
      if(!token||!station){
        notifications.show({color:'red',message:uiText('ui.Sign_in_to_your_station_again')});
        return;
      }
      const result=await window.electronAPI?.openSupportSetup?.({token,station,legacy:!!updated.data.legacy});
      if(result)return;
    }catch{/* Show the desktop recovery instructions below. */}
    notifications.show({color:'orange',message:uiText('ui.Restart_the_updated_Maestro_desktop_app_to_open_password_setting')});
  }

  const adminActions = [
    { label: 'Server Support Password', description: !passwordAllowed ? 'Administrator access required' : 'Change or recover the Server Settings password on this PC', icon: IconLock, color: 'pink', to: null, open: openSupport },
    { label: t('admin.userManagement'), description: t('admin.userManagementDesc'), icon: IconUsers, color: 'blue', to: '/settings/users' },
    { label: t('admin.stationConfiguration'), description: t('admin.stationConfigurationDesc'), icon: IconBuildingStore, color: 'teal', to: null },
    { label: t('admin.accessControl'), description: t('admin.accessControlDesc'), icon: IconKey, color: 'violet', to: '/settings/roles' },
    { label: t('admin.dataManagement'), description: t('admin.dataManagementDesc'), icon: IconDatabase, color: 'orange', to: null },
    { label: t('admin.systemReset'), description: t('admin.systemResetDesc'), icon: IconRefresh, color: 'red', to: null },
    { label: t('admin.dataExport'), description: t('admin.dataExportDesc'), icon: IconFileExport, color: 'green', to: null },
    { label: t('admin.fuelingRules'), description: t('admin.fuelingRulesDesc'), icon: IconShield, color: 'grape', to: paths.fuelPosRules },
  ];

  return (
    <Screen title={t('admin.title')}>
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {adminActions.map((action) => (
          <UnstyledButton key={action.label} style={{ display: 'block' }} disabled={!!action.open && (!passwordAllowed || session.isFetching)} onClick={() => action.open ? void action.open() : action.to && navigate(action.to)}>
            <Paper withBorder p="lg" radius="md" style={{ cursor: action.to || action.open ? 'pointer' : 'default', transition: 'box-shadow 150ms ease' }}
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

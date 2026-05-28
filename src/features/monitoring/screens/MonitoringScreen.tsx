import { Tabs } from '@mantine/core';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { IconEye, IconGasStation, IconBarrel } from '@tabler/icons-react';
import { Screen } from '@/layouts/Screen';
import { paths } from '@/routes/paths';
import { useTranslation } from 'react-i18next';

const tabs = [
  { value: paths.monitoring, labelKey: 'monitoring.overview', icon: IconEye },
  { value: paths.monitoringPumps, labelKey: 'monitoring.pumps', icon: IconGasStation },
  { value: paths.monitoringTanks, labelKey: 'monitoring.tanks', icon: IconBarrel },
];

export function MonitoringScreen() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Determine active tab from URL
  const activeTab = tabs.find(
    (t) => t.value === pathname || (t.value !== paths.monitoring && pathname.startsWith(t.value))
  )?.value ?? paths.monitoring;

  return (
    <Screen title={t('monitoring.title', 'Monitoring')}>
      <Tabs
        value={activeTab}
        onChange={(value) => {
          if (value) navigate(value);
        }}
      >
        <Tabs.List mb="md">
          {tabs.map((tab) => (
            <Tabs.Tab key={tab.value} value={tab.value} leftSection={<tab.icon size={16} />}>
              {t(tab.labelKey)}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>

      <Outlet />
    </Screen>
  );
}

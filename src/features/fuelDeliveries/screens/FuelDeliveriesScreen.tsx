import { useAccess } from '@/features/access/useAccess';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Menu,
  Modal,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  TextInput,
  ThemeIcon,
  Tooltip,
} from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import {
  IconAlertTriangle,
  IconBuilding,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconCircleCheck,
  IconDots,
  IconEye,
  IconKey,
  IconList,
  IconPackage,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconScale,
  IconTruck,
  IconTruckDelivery,
  IconVolume,
} from '@tabler/icons-react';
import type { TablerIcon } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { paths } from '@/routes/paths';
import { getLocalDayKey } from '@/lib/utils/dayKey';

type DeliveryStatus = 'Awaiting OTP' | 'Ready to offload' | 'Reconciled';
type Delivery = {
  reference: string;
  supplier: string;
  product: string;
  truck: string;
  expectedLitres: number;
  actualLitres?: number;
  status: DeliveryStatus;
  date: string;
};

const DEMO_OTP = '472916';
const today = getLocalDayKey(new Date());
const initialDeliveries: Delivery[] = [
  { reference: 'BY-2048', supplier: 'Zed Petroleum Supplies', product: 'Diesel', truck: 'T-4821', expectedLitres: 18000, status: 'Awaiting OTP', date: today },
  { reference: 'BY-2047', supplier: 'Central Fuel Logistics', product: 'Unleaded', truck: 'T-1736', expectedLitres: 12000, actualLitres: 11940, status: 'Reconciled', date: today },
];

const statusColor: Record<DeliveryStatus, string> = {
  'Awaiting OTP': 'orange',
  'Ready to offload': 'blue',
  Reconciled: 'green',
};

function formatLitres(value: number): string {
  return `${Math.round(value).toLocaleString('en-ZM')} L`;
}

function SummaryCard({ label, value, color, icon: Icon }: {
  label: string;
  value: string;
  color: string;
  icon: TablerIcon;
}) {
  return (
    <Paper p="sm" radius="md" withBorder style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 82, boxShadow: '0 3px 12px rgba(27,39,67,.05)' }}>
      <ThemeIcon size={52} radius="xl" color={color} variant="light"><Icon size={26} /></ThemeIcon>
      <Stack gap={2}>
        <Text size="xs" c="dimmed" fw={600}>{label}</Text>
        <Text size="xl" fw={800} c={color}>{value}</Text>
      </Stack>
    </Paper>
  );
}

export function FuelDeliveriesScreen() {
  const {can}=useAccess();
  const navigate = useNavigate();
  const [deliveries, setDeliveries] = useState(initialDeliveries);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [detailDelivery, setDetailDelivery] = useState<Delivery | null>(null);
  const [newDelivery, setNewDelivery] = useState({ reference: '', supplier: '', product: 'Diesel', truck: '', expectedLitres: 0 });
  const [selectedReference, setSelectedReference] = useState(initialDeliveries[0].reference);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [actualLitres, setActualLitres] = useState<number | string>('');
  const [activeTab, setActiveTab] = useState<string | null>('register');
  const [fromDate, setFromDate] = useState<Date | null>(() => new Date());
  const [toDate, setToDate] = useState<Date | null>(() => new Date());
  const [statusFilter, setStatusFilter] = useState<string | null>('All statuses');
  const [productFilter, setProductFilter] = useState<string | null>('All products');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState('10');
  const [page, setPage] = useState(1);

  const awaitingOtp = deliveries.filter((delivery) => delivery.status === 'Awaiting OTP').length;
  const readyToOffload = deliveries.filter((delivery) => delivery.status === 'Ready to offload').length;
  const reconciled = deliveries.filter((delivery) => delivery.status === 'Reconciled').length;
  const volumeToday = deliveries
    .filter((delivery) => delivery.date === today && delivery.status === 'Reconciled')
    .reduce((total, delivery) => total + (delivery.actualLitres ?? 0), 0);
  const otpDelivery = deliveries.find((delivery) => delivery.reference === selectedReference && delivery.status === 'Awaiting OTP');
  const offloadDelivery = deliveries.find((delivery) => delivery.reference === selectedReference && delivery.status === 'Ready to offload');
  const otpOptions = deliveries.filter((delivery) => delivery.status === 'Awaiting OTP')
    .map((delivery) => ({ value: delivery.reference, label: `${delivery.reference} - ${delivery.supplier}` }));
  const offloadOptions = deliveries.filter((delivery) => delivery.status === 'Ready to offload')
    .map((delivery) => ({ value: delivery.reference, label: `${delivery.reference} - ${delivery.supplier}` }));

  const filteredDeliveries = useMemo(() => {
    const from = fromDate ? getLocalDayKey(fromDate) : '';
    const to = toDate ? getLocalDayKey(toDate) : '9999-12-31';
    const query = search.trim().toLowerCase();
    return deliveries.filter((delivery) =>
      delivery.date >= from
      && delivery.date <= to
      && (statusFilter === 'All statuses' || !statusFilter || delivery.status === statusFilter)
      && (productFilter === 'All products' || !productFilter || delivery.product === productFilter)
      && (!query || `${delivery.reference} ${delivery.supplier} ${delivery.truck}`.toLowerCase().includes(query)),
    );
  }, [deliveries, fromDate, toDate, statusFilter, productFilter, search]);

  const rowsPerPage = Number(pageSize);
  const totalPages = Math.max(1, Math.ceil(filteredDeliveries.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const visibleDeliveries = filteredDeliveries.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const firstRow = filteredDeliveries.length ? (currentPage - 1) * rowsPerPage + 1 : 0;
  const lastRow = Math.min(currentPage * rowsPerPage, filteredDeliveries.length);

  const registerDelivery = () => {
    if (!newDelivery.reference.trim() || !newDelivery.supplier.trim() || !newDelivery.truck.trim() || newDelivery.expectedLitres <= 0) {
      notifications.show({ color: 'orange', title: 'Complete required details', message: 'Reference, supplier, truck and expected litres are required.' });
      return;
    }
    if (deliveries.some((delivery) => delivery.reference.toLowerCase() === newDelivery.reference.trim().toLowerCase())) {
      notifications.show({ color: 'red', title: 'Reference already exists', message: 'Use a unique delivery reference.' });
      return;
    }

    const delivery: Delivery = {
      ...newDelivery,
      reference: newDelivery.reference.trim(),
      supplier: newDelivery.supplier.trim(),
      truck: newDelivery.truck.trim(),
      status: 'Awaiting OTP',
      date: today,
    };
    setDeliveries((current) => [delivery, ...current]);
    setSelectedReference(delivery.reference);
    setActiveTab('register');
    setSearch('');
    setFromDate(new Date());
    setToDate(new Date());
    setEnteredOtp('');
    setNewDelivery({ reference: '', supplier: '', product: 'Diesel', truck: '', expectedLitres: 0 });
    setRegisterOpen(false);
    setPage(1);
  };

  const verifyOtp = () => {
    if (!otpDelivery) {
      notifications.show({ color: 'orange', title: 'No delivery selected', message: 'Select a delivery awaiting verification.' });
      return;
    }
    if (enteredOtp.trim() !== DEMO_OTP) {
      notifications.show({ color: 'red', title: 'OTP not verified', message: 'Check the sample OTP shown for this prototype and try again.' });
      return;
    }
    setDeliveries((current) => current.map((delivery) => delivery.reference === otpDelivery.reference
      ? { ...delivery, status: 'Ready to offload' }
      : delivery));
    setEnteredOtp('');
    setActualLitres('');
    notifications.show({ color: 'green', title: 'OTP verified', message: 'Delivery is cleared for offloading in this prototype.' });
  };

  const reconcileOffload = () => {
    if (!offloadDelivery || actualLitres === '' || Number(actualLitres) < 0) {
      notifications.show({ color: 'orange', title: 'Enter the offloaded volume', message: 'Select a delivery and enter its measured actual litres.' });
      return;
    }
    setDeliveries((current) => current.map((delivery) => delivery.reference === offloadDelivery.reference
      ? { ...delivery, actualLitres: Number(actualLitres), status: 'Reconciled' }
      : delivery));
    setActualLitres('');
    notifications.show({ color: 'green', title: 'Reconciliation complete', message: `${offloadDelivery.reference} was reconciled in this prototype.` });
  };

  const openOtp = (delivery: Delivery) => {
    setSelectedReference(delivery.reference);
    setEnteredOtp('');
    setActiveTab('otp');
  };
  const openOffload = (delivery: Delivery) => {
    setSelectedReference(delivery.reference);
    setActualLitres('');
    setActiveTab('offload');
  };

  return (
    <Screen
      title="Fuel Deliveries - Maestro bySure"
      actions={
        <>
          <Button variant="default" leftSection={<IconCalendar size={16} />} onClick={() => navigate(paths.reportFuelDelivery)}>
            Delivery report
          </Button>
          <Button leftSection={<IconPlus size={16} />} disabled={!can('deliveries.receive')} onClick={() => setRegisterOpen(true)}>
            Register delivery
          </Button>
        </>
      }
    >
      <Stack gap="sm">
        <Alert
          icon={<IconAlertTriangle size={18} />}
          color="yellow"
          title="UI prototype - bySure API integration pending"
          styles={{ root: { borderRadius: 12 }, title: { fontWeight: 800 } }}
        >
          Sample deliveries and OTP only. Actions update temporary page state and are not sent to a server or saved after reload.
        </Alert>

        <SimpleGrid cols={{ base: 1, sm: 2, xl: 4 }} spacing="sm">
          <SummaryCard label="Awaiting OTP" value={String(awaitingOtp)} color="orange" icon={IconTruckDelivery} />
          <SummaryCard label="Ready to Offload" value={String(readyToOffload)} color="blue" icon={IconTruck} />
          <SummaryCard label="Reconciled Deliveries" value={String(reconciled)} color="green" icon={IconCircleCheck} />
          <SummaryCard label="Total Volume (Today)" value={formatLitres(volumeToday)} color="violet" icon={IconVolume} />
        </SimpleGrid>

        <Paper withBorder radius="md" p="sm" style={{ boxShadow: '0 3px 14px rgba(27,39,67,.05)' }}>
          <Tabs value={activeTab} onChange={setActiveTab} keepMounted={false}>
            <Tabs.List mb="sm">
              <Tabs.Tab value="register" leftSection={<IconList size={16} />}>Delivery Register</Tabs.Tab>
              <Tabs.Tab value="otp" leftSection={<IconKey size={16} />}>OTP Verification</Tabs.Tab>
              <Tabs.Tab value="offload" leftSection={<IconScale size={16} />}>Offloading Reconciliation</Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="register">
              <Group gap="xs" align="flex-end" mb="sm" wrap="wrap">
                <DatePickerInput
                  label="From"
                  value={fromDate}
                  onChange={(value) => { setFromDate(value ? new Date(value) : null); setPage(1); }}
                  leftSection={<IconCalendar size={15} />}
                  w={150}
                  size="sm"
                  clearable
                />
                <DatePickerInput
                  label="To"
                  value={toDate}
                  onChange={(value) => { setToDate(value ? new Date(value) : null); setPage(1); }}
                  leftSection={<IconCalendar size={15} />}
                  w={150}
                  size="sm"
                  clearable
                />
                <Select
                  label="Status"
                  value={statusFilter}
                  onChange={(value) => { setStatusFilter(value); setPage(1); }}
                  data={['All statuses', 'Awaiting OTP', 'Ready to offload', 'Reconciled']}
                  w={155}
                  size="sm"
                />
                <Select
                  label="Product"
                  value={productFilter}
                  onChange={(value) => { setProductFilter(value); setPage(1); }}
                  data={['All products', ...new Set(deliveries.map((delivery) => delivery.product))]}
                  w={145}
                  size="sm"
                />
                <TextInput
                  label="Search"
                  placeholder="Reference, supplier or truck..."
                  value={search}
                  onChange={(event) => { setSearch(event.currentTarget.value); setPage(1); }}
                  leftSection={<IconSearch size={16} />}
                  style={{ flex: '1 1 210px' }}
                  size="sm"
                />
                <Tooltip label="Refresh sample delivery data">
                  <ActionIcon
                    variant="light"
                    color="green"
                    size={36}
                    aria-label="Refresh deliveries"
                    onClick={() => notifications.show({ color: 'blue', title: 'Delivery register refreshed', message: 'Showing the current prototype data.' })}
                  >
                    <IconRefresh size={18} />
                  </ActionIcon>
                </Tooltip>
              </Group>

              <Table.ScrollContainer minWidth={1030}>
                <Table verticalSpacing="sm" horizontalSpacing="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Reference</Table.Th>
                      <Table.Th>Supplier</Table.Th>
                      <Table.Th>Product</Table.Th>
                      <Table.Th>Truck / Tanker</Table.Th>
                      <Table.Th ta="right">Expected (L)</Table.Th>
                      <Table.Th ta="right">Received (L)</Table.Th>
                      <Table.Th ta="right">Variance (L)</Table.Th>
                      <Table.Th>Status</Table.Th>
                      <Table.Th ta="center">Actions</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {visibleDeliveries.map((delivery) => {
                      const variance = delivery.actualLitres === undefined ? undefined : delivery.actualLitres - delivery.expectedLitres;
                      return (
                        <Table.Tr key={delivery.reference}>
                          <Table.Td><Text fw={800} c="pink">{delivery.reference}</Text></Table.Td>
                          <Table.Td>
                            <Group gap={6} wrap="nowrap"><IconBuilding size={15} color="#64748b" /><Text size="sm">{delivery.supplier}</Text></Group>
                          </Table.Td>
                          <Table.Td>
                            <Badge color={delivery.product.toLowerCase().includes('diesel') ? 'violet' : 'green'} variant="light" leftSection={<IconPackage size={13} />}>
                              {delivery.product}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Group gap={6} wrap="nowrap"><IconTruck size={15} color="#64748b" /><Text size="sm">{delivery.truck}</Text></Group>
                          </Table.Td>
                          <Table.Td ta="right"><Text size="sm" fw={600}>{formatLitres(delivery.expectedLitres)}</Text></Table.Td>
                          <Table.Td ta="right"><Text size="sm">{delivery.actualLitres === undefined ? '-' : formatLitres(delivery.actualLitres)}</Text></Table.Td>
                          <Table.Td ta="right">
                            {variance === undefined ? '-' : (
                              <Text size="sm" fw={700} c={variance === 0 ? 'green' : 'orange'}>
                                {variance > 0 ? '+' : ''}{Math.round(variance).toLocaleString('en-ZM')} L ({(variance / delivery.expectedLitres * 100).toFixed(2)}%)
                              </Text>
                            )}
                          </Table.Td>
                          <Table.Td><Badge color={statusColor[delivery.status]} variant="light" radius="sm">{delivery.status}</Badge></Table.Td>
                          <Table.Td>
                            <Group justify="center" gap={4} wrap="nowrap">
                              <Tooltip label="View delivery">
                                <ActionIcon variant="default" radius="xl" aria-label={`View ${delivery.reference}`} onClick={() => setDetailDelivery(delivery)}>
                                  <IconEye size={16} />
                                </ActionIcon>
                              </Tooltip>
                              <Menu shadow="md" width={190} position="bottom-end">
                                <Menu.Target>
                                  <ActionIcon variant="default" radius="xl" aria-label={`More actions for ${delivery.reference}`}><IconDots size={17} /></ActionIcon>
                                </Menu.Target>
                                <Menu.Dropdown>
                                  {delivery.status === 'Awaiting OTP' && can('deliveries.approve') && <Menu.Item leftSection={<IconKey size={15} />} onClick={() => openOtp(delivery)}>Verify OTP</Menu.Item>}
                                  {delivery.status === 'Ready to offload' && can('deliveries.reconcile') && <Menu.Item leftSection={<IconScale size={15} />} onClick={() => openOffload(delivery)}>Reconcile offload</Menu.Item>}
                                  <Menu.Item leftSection={<IconEye size={15} />} onClick={() => setDetailDelivery(delivery)}>View details</Menu.Item>
                                </Menu.Dropdown>
                              </Menu>
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                    {visibleDeliveries.length === 0 && (
                      <Table.Tr><Table.Td colSpan={9}><Text c="dimmed" ta="center" py="lg">No deliveries match these filters.</Text></Table.Td></Table.Tr>
                    )}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>

              <Group justify="space-between" mt="sm" pt="sm" style={{ borderTop: '1px solid #edf0f5' }}>
                <Text size="sm" c="dimmed">Showing {firstRow}-{lastRow} of {filteredDeliveries.length} deliveries</Text>
                <Group gap="xs">
                  <Select aria-label="Rows per page" value={pageSize} onChange={(value) => { setPageSize(value ?? '10'); setPage(1); }} data={['10', '25', '50']} w={130} size="sm" />
                  <ActionIcon variant="default" aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><IconChevronLeft size={16} /></ActionIcon>
                  <Badge color="pink" variant="light" size="lg">{currentPage}</Badge>
                  <ActionIcon variant="default" aria-label="Next page" disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}><IconChevronRight size={16} /></ActionIcon>
                </Group>
              </Group>
            </Tabs.Panel>

            <Tabs.Panel value="otp">
              <Paper p="md" radius="md" withBorder maw={680}>
                <Stack>
                  <Text fw={700}>Verify driver authorization before offloading</Text>
                  <Select
                    label="Delivery"
                    placeholder="Select a delivery awaiting OTP"
                    data={otpOptions}
                    value={otpDelivery?.reference ?? null}
                    onChange={(value) => { setSelectedReference(value ?? ''); setEnteredOtp(''); }}
                  />
                  {otpDelivery && (
                    <Alert color="blue" title="Sample OTP for this prototype">
                      {DEMO_OTP} - this test code is shown only because live bySure verification is not connected.
                    </Alert>
                  )}
                  <TextInput label="Driver OTP" inputMode="numeric" maxLength={6} value={enteredOtp} onChange={(event) => setEnteredOtp(event.currentTarget.value)} />
                  <Group justify="flex-end"><Button onClick={verifyOtp} disabled={!otpDelivery||!can('deliveries.approve')}>Verify OTP</Button></Group>
                </Stack>
              </Paper>
            </Tabs.Panel>

            <Tabs.Panel value="offload">
              <Paper p="md" radius="md" withBorder maw={680}>
                <Stack>
                  <Text fw={700}>Record actual offloaded volume and reconcile</Text>
                  <Select
                    label="Delivery"
                    placeholder="Select a verified delivery"
                    data={offloadOptions}
                    value={offloadDelivery?.reference ?? null}
                    onChange={(value) => { setSelectedReference(value ?? ''); setActualLitres(''); }}
                  />
                  {offloadDelivery && (
                    <>
                      <Group justify="space-between"><Text size="sm" c="dimmed">Expected quantity</Text><Text fw={700}>{formatLitres(offloadDelivery.expectedLitres)}</Text></Group>
                      <NumberInput label="Actual offloaded quantity (L)" min={0} value={actualLitres} onChange={setActualLitres} />
                      {actualLitres !== '' && (
                        <Group justify="space-between">
                          <Text size="sm" c="dimmed">Variance</Text>
                          <Text fw={700} c={Number(actualLitres) === offloadDelivery.expectedLitres ? 'green' : 'orange'}>
                            {Number(actualLitres) - offloadDelivery.expectedLitres > 0 ? '+' : ''}
                            {formatLitres(Number(actualLitres) - offloadDelivery.expectedLitres)}
                          </Text>
                        </Group>
                      )}
                    </>
                  )}
                  <Group justify="flex-end"><Button onClick={reconcileOffload} disabled={!offloadDelivery||!can('deliveries.reconcile')}>Complete reconciliation</Button></Group>
                </Stack>
              </Paper>
            </Tabs.Panel>
          </Tabs>
        </Paper>
      </Stack>

      <Modal opened={registerOpen} onClose={() => setRegisterOpen(false)} title="Register fuel delivery" centered>
        <Stack>
          <TextInput label="Delivery reference" required value={newDelivery.reference} onChange={(event) => setNewDelivery((current) => ({ ...current, reference: event.currentTarget.value }))} />
          <TextInput label="Supplier" required value={newDelivery.supplier} onChange={(event) => setNewDelivery((current) => ({ ...current, supplier: event.currentTarget.value }))} />
          <Select label="Product" data={['Diesel', 'Unleaded', 'Premium petrol']} value={newDelivery.product} onChange={(value) => setNewDelivery((current) => ({ ...current, product: value ?? 'Diesel' }))} />
          <TextInput label="Truck / tanker" required value={newDelivery.truck} onChange={(event) => setNewDelivery((current) => ({ ...current, truck: event.currentTarget.value }))} />
          <NumberInput label="Expected quantity (L)" required min={1} value={newDelivery.expectedLitres} onChange={(value) => setNewDelivery((current) => ({ ...current, expectedLitres: typeof value === 'number' ? value : 0 }))} />
          <Button onClick={registerDelivery}>Add to prototype</Button>
        </Stack>
      </Modal>

      <Modal opened={!!detailDelivery} onClose={() => setDetailDelivery(null)} title={`Delivery ${detailDelivery?.reference ?? ''}`} centered>
        {detailDelivery && (
          <Stack gap="sm">
            <Group justify="space-between"><Text c="dimmed">Supplier</Text><Text fw={600}>{detailDelivery.supplier}</Text></Group>
            <Group justify="space-between"><Text c="dimmed">Product</Text><Text fw={600}>{detailDelivery.product}</Text></Group>
            <Group justify="space-between"><Text c="dimmed">Truck / tanker</Text><Text fw={600}>{detailDelivery.truck}</Text></Group>
            <Group justify="space-between"><Text c="dimmed">Expected</Text><Text fw={600}>{formatLitres(detailDelivery.expectedLitres)}</Text></Group>
            <Group justify="space-between"><Text c="dimmed">Received</Text><Text fw={600}>{detailDelivery.actualLitres === undefined ? 'Not recorded' : formatLitres(detailDelivery.actualLitres)}</Text></Group>
            <Group justify="space-between"><Text c="dimmed">Status</Text><Badge color={statusColor[detailDelivery.status]}>{detailDelivery.status}</Badge></Group>
            {detailDelivery.status === 'Awaiting OTP' && can('deliveries.approve') && <Button leftSection={<IconKey size={15} />} onClick={() => { openOtp(detailDelivery); setDetailDelivery(null); }}>Verify OTP</Button>}
            {detailDelivery.status === 'Ready to offload' && can('deliveries.reconcile') && <Button leftSection={<IconScale size={15} />} onClick={() => { openOffload(detailDelivery); setDetailDelivery(null); }}>Reconcile offload</Button>}
          </Stack>
        )}
      </Modal>
    </Screen>
  );
}

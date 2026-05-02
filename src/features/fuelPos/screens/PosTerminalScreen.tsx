// ─── Full Fuel Station POS Cashier Screen ────────────────────────────────────
import { useState, useEffect, useCallback } from 'react';
import {
  Box, Group, Stack, Text, Badge, Button, ActionIcon,
  Paper, ScrollArea, Divider, Modal, TextInput, NumberInput,
  Select, Table, Center, Alert, PinInput, SimpleGrid,
  Tabs,
} from '@mantine/core';
import {
  IconGasStation, IconUser, IconCash, IconCreditCard, IconPhone,
  IconCheck, IconX, IconTrash, IconRefresh,
  IconReceipt, IconPrinter, IconSearch, IconLock, IconLogout,
  IconAlertTriangle, IconClock, IconDroplet,
  IconEngine, IconShoppingCart, IconPackage,
  IconPlus, IconCalculator, IconTag, IconCar,
  IconAlertCircle, IconFlame, IconDeviceMobile,
  IconTool, IconPercentage,
  IconPlayerPause, IconPlayerPlay,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { AccountsStore, fmtZMW, generateId } from '../storage';
import { useAuth } from '@/hooks/useAuth';
import { useStationConfig } from '@/hooks/useStationConfig';

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_PIN = '12345678';
const SHIFT_NUMBER = 'SHF-2026-0142';

const DENOMINATIONS = [
  { label: 'K500', value: 500 },
  { label: 'K200', value: 200 },
  { label: 'K100', value: 100 },
  { label: 'K50',  value: 50  },
  { label: 'K20',  value: 20  },
  { label: 'K10',  value: 10  },
  { label: 'K5',   value: 5   },
  { label: 'K2',   value: 2   },
  { label: 'K1',   value: 1   },
  { label: '50n',  value: 0.5 },
  { label: '10n',  value: 0.1 },
  { label: 'Coins',value: 0.05},
];

const VOID_REASONS = [
  { value: 'wrong_payment',  label: 'Wrong Payment Method'  },
  { value: 'wrong_customer', label: 'Wrong Customer'         },
  { value: 'pump_error',     label: 'Pump Error'             },
  { value: 'duplicate',      label: 'Duplicate Transaction'  },
  { value: 'cancelled',      label: 'Customer Cancelled'     },
];

// ─── Types ────────────────────────────────────────────────────────────────────

type PumpStatus = 'idle' | 'fuelling' | 'completed' | 'error' | 'locked';

interface LivePump {
  id: string;
  label: string;
  product: string;
  status: PumpStatus;
  amount: number;
  litres: number;
  attendant?: string;
}

interface CartLine {
  id: string;
  label: string;
  qty: number;
  unitPrice: number;
  total: number;
  pumpId?: string;
  category: 'fuel' | 'shop';
}

type TenderMethod = 'cash' | 'card' | 'mobile_money' | 'account' | 'split' | 'voucher';

interface HeldSale {
  id: string;
  label: string;
  cart: CartLine[];
  savedAt: string;
}

interface QuickProduct {
  id: string;
  label: string;
  price: number;
  color: string;
  category: 'fuel' | 'shop';
  icon: React.ReactNode;
}

// ─── Pump status helpers ──────────────────────────────────────────────────────

const PUMP_COLOR: Record<PumpStatus, string> = {
  idle:      'green',
  fuelling:  'blue',
  completed: 'orange',
  error:     'red',
  locked:    'gray',
};

const PUMP_STATUS_LABEL: Record<PumpStatus, string> = {
  idle:      'Idle',
  fuelling:  'Fuelling',
  completed: 'Completed',
  error:     'Error',
  locked:    'Locked',
};

// ─── Demo pumps ───────────────────────────────────────────────────────────────

const INITIAL_PUMPS: LivePump[] = [
  { id: 'p1', label: 'Pump 1', product: 'Diesel',    status: 'idle',      amount: 0,   litres: 0    },
  { id: 'p2', label: 'Pump 2', product: 'Petrol 95', status: 'fuelling',  amount: 350, litres: 25.2, attendant: 'Mwila J.' },
  { id: 'p3', label: 'Pump 3', product: 'Diesel',    status: 'completed', amount: 500, litres: 36.1, attendant: 'Banda C.' },
  { id: 'p4', label: 'Pump 4', product: 'Petrol 98', status: 'idle',      amount: 0,   litres: 0    },
  { id: 'p5', label: 'Pump 5', product: 'Diesel',    status: 'error',     amount: 0,   litres: 0    },
  { id: 'p6', label: 'Pump 6', product: 'Kerosene',  status: 'locked',    amount: 0,   litres: 0    },
];

// ─── Quick product catalogue ──────────────────────────────────────────────────

const QUICK_PRODUCTS: QuickProduct[] = [
  { id: 'diesel',     label: 'Diesel',      price: 27.50, color: 'yellow', category: 'fuel',  icon: <IconGasStation size={13} /> },
  { id: 'petrol95',   label: 'Petrol 95',   price: 26.80, color: 'blue',   category: 'fuel',  icon: <IconFlame size={13} /> },
  { id: 'petrol98',   label: 'Petrol 98',   price: 28.10, color: 'red',    category: 'fuel',  icon: <IconFlame size={13} /> },
  { id: 'kerosene',   label: 'Kerosene',    price: 22.00, color: 'grape',  category: 'fuel',  icon: <IconDroplet size={13} /> },
  { id: 'lpg',        label: 'LPG',         price: 18.00, color: 'cyan',   category: 'fuel',  icon: <IconEngine size={13} /> },
  { id: 'water',      label: 'Water 500ml', price: 8.00,  color: 'teal',   category: 'shop',  icon: <IconDroplet size={13} /> },
  { id: 'drinks',     label: 'Drinks',      price: 25.00, color: 'pink',   category: 'shop',  icon: <IconShoppingCart size={13} /> },
  { id: 'snacks',     label: 'Snacks',      price: 15.00, color: 'orange', category: 'shop',  icon: <IconShoppingCart size={13} /> },
  { id: 'airtime',    label: 'Airtime',     price: 10.00, color: 'violet', category: 'shop',  icon: <IconDeviceMobile size={13} /> },
  { id: 'lube',       label: 'Lubricants',  price: 120.0, color: 'lime',   category: 'shop',  icon: <IconEngine size={13} /> },
  { id: 'accessories',label: 'Accessories', price: 50.00, color: 'indigo', category: 'shop',  icon: <IconTag size={13} /> },
  { id: 'carwash',    label: 'Car Wash',    price: 80.00, color: 'green',  category: 'shop',  icon: <IconCar size={13} /> },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function useLiveClock() {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return time;
}

function denomTotal(counts: Record<string, number>): number {
  return DENOMINATIONS.reduce((s, d) => s + (counts[d.label] ?? 0) * d.value, 0);
}

// ─── PumpCard sub-component ───────────────────────────────────────────────────

function PumpCard({ pump, onQuickClear, onAuthorize }: {
  pump: LivePump;
  onQuickClear: (p: LivePump) => void;
  onAuthorize: (p: LivePump) => void;
}) {
  const color = PUMP_COLOR[pump.status];
  return (
    <Paper withBorder p="xs" radius="md" mb={5}
      style={{ borderLeft: `3px solid var(--mantine-color-${color}-5)`, background: pump.status === 'completed' ? '#fff8f0' : undefined }}
    >
      <Stack gap={3}>
        <Group justify="space-between" wrap="nowrap">
          <Text fw={700} size="xs">{pump.label}</Text>
          <Badge color={color} size="xs" variant="filled">{PUMP_STATUS_LABEL[pump.status]}</Badge>
        </Group>
        <Text size="xs" c="dimmed">{pump.product}</Text>
        {(pump.status === 'fuelling' || pump.status === 'completed') && (
          <Group justify="space-between">
            <Text size="xs" fw={600} c="blue">{pump.litres.toFixed(2)} L</Text>
            <Text size="xs" fw={700} c="orange">{fmtZMW(pump.amount)}</Text>
          </Group>
        )}
        {pump.attendant && <Text size="xs" c="dimmed">👷 {pump.attendant}</Text>}
        <Box mt={2}>
          {pump.status === 'idle'      && <Button size="xs" color="green"  variant="light" fullWidth onClick={() => onAuthorize(pump)}>Authorize</Button>}
          {pump.status === 'fuelling'  && <Button size="xs" color="blue"   variant="light" fullWidth>View</Button>}
          {pump.status === 'completed' && <Button size="xs" color="orange" variant="filled" fullWidth onClick={() => onQuickClear(pump)}>Quick Clear ⚡</Button>}
          {pump.status === 'error'     && <Button size="xs" color="red"    variant="light" fullWidth>Reset</Button>}
          {pump.status === 'locked'    && <Button size="xs" color="gray"   variant="light" fullWidth disabled>Locked</Button>}
        </Box>
      </Stack>
    </Paper>
  );
}

// ─── Main POS Screen ──────────────────────────────────────────────────────────

export function PosTerminalScreen() {
  const { user } = useAuth();
  const { config } = useStationConfig();
  const clock = useLiveClock();
  const accounts = AccountsStore.list();

  // Pumps
  const [pumps, setPumps] = useState<LivePump[]>(INITIAL_PUMPS);

  // Cart
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedAccount, setSelectedAccount] = useState('cash');
  const [discountPct, setDiscountPct] = useState(0);

  // Hold / Recall
  const [heldSales, setHeldSales] = useState<HeldSale[]>(() => {
    try { return JSON.parse(localStorage.getItem('pos_held_sales') ?? '[]'); } catch { return []; }
  });
  const [recallOpen, setRecallOpen] = useState(false);

  // Tender
  const [tenderMethod, setTenderMethod] = useState<TenderMethod>('cash');
  const [denomCounts, setDenomCounts] = useState<Record<string, number>>({});

  // Modals
  const [quickClearTarget, setQuickClearTarget] = useState<LivePump | null>(null);
  const [quickClearMethod, setQuickClearMethod] = useState<TenderMethod>('cash');
  const [authorizeTarget, setAuthorizeTarget] = useState<LivePump | null>(null);
  const [authorizeVolume, setAuthorizeVolume] = useState(0);
  const [accountSearchOpen, setAccountSearchOpen] = useState(false);
  const [accountQuery, setAccountQuery] = useState('');
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidReceiptNo, setVoidReceiptNo] = useState('');
  const [voidPinValue, setVoidPinValue] = useState('');
  const [voidPinError, setVoidPinError] = useState(false);
  const [voidStep, setVoidStep] = useState<'form' | 'pin'>('form');
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountInput, setDiscountInput] = useState(0);
  const [signOffOpen, setSignOffOpen] = useState(false);
  const [signOffDenoms, setSignOffDenoms] = useState<Record<string, number>>({});
  const [signOffPin, setSignOffPin] = useState('');
  const [signOffPinError, setSignOffPinError] = useState(false);
  const [signOffStep, setSignOffStep] = useState<'count' | 'pin'>('count');
  const [payPinOpen, setPayPinOpen] = useState(false);
  const [payPinValue, setPayPinValue] = useState('');
  const [payPinError, setPayPinError] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<{ ref: string; lines: CartLine[]; total: number; method: TenderMethod; customer: string } | null>(null);
  const [manualAddOpen, setManualAddOpen] = useState(false);
  const [manualProduct, setManualProduct] = useState<QuickProduct | null>(null);
  const [manualQty, setManualQty] = useState(1);

  // Computed
  const subTotal   = cart.reduce((s, c) => s + c.total, 0);
  const vatAmt     = subTotal * 0.16;
  const discountAmt = subTotal * (discountPct / 100);
  const grandTotal = subTotal + vatAmt - discountAmt;
  const denomCashTotal = denomTotal(denomCounts);
  const changeAmt  = denomCashTotal - grandTotal;

  const filteredAccounts = accounts.filter(a =>
    a.account_name.toLowerCase().includes(accountQuery.toLowerCase()) ||
    a.account_number.toLowerCase().includes(accountQuery.toLowerCase())
  );

  // Cart helpers
  const addToCart = useCallback((product: QuickProduct, qty = 1) => {
    setCart(prev => {
      const idx = prev.findIndex(c => c.id === product.id && !c.pumpId);
      if (idx >= 0) {
        return prev.map((c, i) => i === idx ? { ...c, qty: c.qty + qty, total: (c.qty + qty) * c.unitPrice } : c);
      }
      return [...prev, { id: product.id, label: product.label, qty, unitPrice: product.price, total: qty * product.price, category: product.category }];
    });
  }, []);

  const removeFromCart = (id: string, pumpId?: string) =>
    setCart(prev => prev.filter(c => !(c.id === id && c.pumpId === pumpId)));

  const updateQty = (id: string, delta: number) =>
    setCart(prev => prev.map(c => {
      if (c.id !== id || c.pumpId) return c;
      const nq = Math.max(1, c.qty + delta);
      return { ...c, qty: nq, total: nq * c.unitPrice };
    }));

  const clearCart = () => { setCart([]); setDiscountPct(0); setSelectedAccount('cash'); };

  // Quick Clear
  const handleQuickClear = (pump: LivePump) => { setQuickClearTarget(pump); setQuickClearMethod('cash'); };
  const confirmQuickClear = () => {
    if (!quickClearTarget) return;
    setCart(prev => [...prev, {
      id: generateId('pump'), label: `${quickClearTarget.label} — ${quickClearTarget.product}`,
      qty: quickClearTarget.litres, unitPrice: quickClearTarget.amount / (quickClearTarget.litres || 1),
      total: quickClearTarget.amount, pumpId: quickClearTarget.id, category: 'fuel',
    }]);
    setPumps(prev => prev.map(p => p.id === quickClearTarget.id
      ? { ...p, status: 'idle' as PumpStatus, amount: 0, litres: 0, attendant: undefined } : p));
    setQuickClearTarget(null);
    notifications.show({ color: 'green', title: 'Pump Cleared', message: `${quickClearTarget.label} added to cart.` });
  };

  // Authorize
  const confirmAuthorize = () => {
    if (!authorizeTarget || authorizeVolume <= 0) return;
    setPumps(prev => prev.map(p => p.id === authorizeTarget.id ? { ...p, status: 'fuelling' as PumpStatus, litres: authorizeVolume, amount: 0 } : p));
    setAuthorizeTarget(null); setAuthorizeVolume(0);
    notifications.show({ color: 'blue', title: 'Authorized', message: `${authorizeTarget.label} authorized for ${authorizeVolume}L.` });
  };

  // Void
  const handleVoidPinComplete = (v: string) => {
    const stored = localStorage.getItem('maestro_pos_pin') ?? DEFAULT_PIN;
    if (v === stored) {
      setVoidOpen(false); setVoidPinValue(''); setVoidPinError(false); setVoidStep('form'); setVoidReason(''); setVoidReceiptNo('');
      clearCart();
      notifications.show({ color: 'orange', title: 'Sale Voided', message: 'Transaction voided and recorded.' });
    } else { setVoidPinError(true); setVoidPinValue(''); }
  };

  // Payment PIN
  const handlePayPinComplete = (v: string) => {
    const stored = localStorage.getItem('maestro_pos_pin') ?? DEFAULT_PIN;
    if (v === stored) {
      setPayPinOpen(false); setPayPinValue(''); setPayPinError(false);
      const customer = selectedAccount === 'cash' ? 'Cash Sale' : accounts.find(a => a.id === selectedAccount)?.account_name ?? 'Unknown';
      const ref = `RCP-${Date.now()}`;
      setLastReceipt({ ref, lines: [...cart], total: grandTotal, method: tenderMethod, customer });
      setReceiptOpen(true);
      clearCart(); setDenomCounts({});
      notifications.show({ color: 'green', title: 'Payment Complete', message: `${fmtZMW(grandTotal)} — ${ref}` });
    } else { setPayPinError(true); setPayPinValue(''); }
  };

  // Discount
  const applyDiscount = () => {
    setDiscountPct(discountInput); setDiscountOpen(false);
    notifications.show({ color: 'teal', title: 'Discount Applied', message: `${discountInput}% applied.` });
  };

  // Hold / Recall
  const holdSale = () => {
    if (!cart.length) return;
    const held: HeldSale = { id: generateId('hold'), label: `Hold ${new Date().toLocaleTimeString()}`, cart: [...cart], savedAt: new Date().toISOString() };
    const updated = [...heldSales, held];
    setHeldSales(updated); localStorage.setItem('pos_held_sales', JSON.stringify(updated)); clearCart();
    notifications.show({ color: 'blue', title: 'Sale On Hold', message: 'Use Recall to retrieve.' });
  };
  const recallSale = (held: HeldSale) => {
    setCart(held.cart);
    const updated = heldSales.filter(h => h.id !== held.id);
    setHeldSales(updated); localStorage.setItem('pos_held_sales', JSON.stringify(updated)); setRecallOpen(false);
  };

  // Sign Off PIN
  const handleSignOffPin = (v: string) => {
    const stored = localStorage.getItem('maestro_pos_pin') ?? DEFAULT_PIN;
    if (v === stored) {
      setSignOffOpen(false); setSignOffPin(''); setSignOffPinError(false); setSignOffStep('count');
      notifications.show({ color: 'teal', title: 'Signed Off', message: 'Cashier session ended.' });
    } else { setSignOffPinError(true); setSignOffPin(''); }
  };

  const stationName = config?.stationName ?? 'Maestro Fuel Station';

  // ─── RENDER ───────────────────────────────────────────────────────────────

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 80px)', overflow: 'hidden', background: '#f0f0f0' }}>

      {/* ── TOP BAR ──────────────────────────────────────────────────────── */}
      <Paper withBorder radius={0} px="md" py={5}
        style={{ background: '#1a1a2e', borderBottom: '2px solid #FB7E14', flexShrink: 0 }}
      >
        <Group justify="space-between" wrap="nowrap">
          <Group gap="lg" wrap="nowrap">
            <Stack gap={0}>
              <Text size="sm" fw={800} c="white" style={{ lineHeight: 1.2 }}>{stationName}</Text>
              <Text size="xs" c="gray.4">👤 {user?.name ?? 'Cashier'}</Text>
            </Stack>
            <Divider orientation="vertical" color="gray.7" />
            <Stack gap={0}>
              <Text size="xs" c="gray.5">Shift</Text>
              <Text size="xs" fw={700} c="orange">{SHIFT_NUMBER}</Text>
            </Stack>
            <Divider orientation="vertical" color="gray.7" />
            <Group gap={5}>
              <IconClock size={13} color="#888" />
              <Text size="xs" c="gray.3" style={{ fontFamily: 'monospace' }}>
                {clock.toLocaleDateString()} {clock.toLocaleTimeString()}
              </Text>
            </Group>
          </Group>
          <Group gap="sm" wrap="nowrap">
            <Badge color="green" size="sm" variant="dot">Online</Badge>
            <Badge color="blue" size="sm" variant="dot">Pumps: OK</Badge>
            <Button size="xs" color="red" variant="outline" leftSection={<IconLogout size={12} />}
              onClick={() => setSignOffOpen(true)}>
              Sign Off
            </Button>
          </Group>
        </Group>
      </Paper>

      {/* ── MAIN BODY ────────────────────────────────────────────────────── */}
      <Box style={{ display: 'flex', flex: 1, overflow: 'hidden', gap: 3, padding: 3 }}>

        {/* LEFT: PUMPS */}
        <Box style={{ width: 195, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
          <Paper withBorder p="xs" mb={3} radius="sm" style={{ background: '#1a1a2e', flexShrink: 0 }}>
            <Group gap={5}><IconGasStation size={13} color="#FB7E14" /><Text size="xs" fw={700} c="white" tt="uppercase">Pumps</Text></Group>
          </Paper>
          <ScrollArea style={{ flex: 1 }} offsetScrollbars>
            {pumps.map(p => (
              <PumpCard key={p.id} pump={p} onQuickClear={handleQuickClear}
                onAuthorize={p => { setAuthorizeTarget(p); setAuthorizeVolume(0); }} />
            ))}
          </ScrollArea>
        </Box>

        {/* CENTER: CART */}
        <Box style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Cart header */}
          <Paper withBorder p="xs" mb={3} radius="sm" style={{ background: '#1a1a2e', flexShrink: 0 }}>
            <Group justify="space-between" wrap="nowrap">
              <Group gap={5}>
                <IconShoppingCart size={13} color="#FB7E14" />
                <Text size="xs" fw={700} c="white" tt="uppercase">Cart</Text>
                {cart.length > 0 && <Badge size="xs" color="orange" variant="filled">{cart.length}</Badge>}
              </Group>
              <Select size="xs" placeholder="Cash Sale"
                data={[{ value: 'cash', label: '— Cash Sale —' }, ...accounts.map(a => ({ value: a.id, label: `${a.account_number} – ${a.account_name}` }))]}
                value={selectedAccount} onChange={v => setSelectedAccount(v ?? 'cash')}
                style={{ width: 210 }}
                styles={{ input: { background: '#2a2a3e', color: 'white', border: '1px solid #555', fontSize: 12 } }}
                searchable
              />
            </Group>
          </Paper>

          {/* Cart table */}
          <Paper withBorder radius="sm" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <ScrollArea style={{ flex: 1 }}>
              {cart.length === 0 ? (
                <Center py="xl" style={{ height: 180 }}>
                  <Stack align="center" gap="xs">
                    <IconShoppingCart size={40} stroke={1} color="var(--mantine-color-gray-4)" />
                    <Text c="dimmed" size="sm">Cart is empty</Text>
                    <Text c="dimmed" size="xs">Quick Clear a pump or tap a product →</Text>
                  </Stack>
                </Center>
              ) : (
                <Table withColumnBorders fz="xs" highlightOnHover>
                  <Table.Thead style={{ background: '#f8f9fa' }}>
                    <Table.Tr>
                      <Table.Th>Item</Table.Th>
                      <Table.Th ta="center" w={80}>Qty</Table.Th>
                      <Table.Th ta="right" w={90}>Unit Price</Table.Th>
                      <Table.Th ta="right" w={90}>Total</Table.Th>
                      <Table.Th w={26}></Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {cart.map(line => (
                      <Table.Tr key={`${line.id}-${line.pumpId}`}>
                        <Table.Td>
                          <Group gap={5} wrap="nowrap">
                            <Badge size="xs" color={line.category === 'fuel' ? 'orange' : 'teal'} variant="light">
                              {line.category === 'fuel' ? 'Fuel' : 'Shop'}
                            </Badge>
                            <Text size="xs" lineClamp={1}>{line.label}</Text>
                          </Group>
                        </Table.Td>
                        <Table.Td ta="center">
                          {line.pumpId ? (
                            <Text size="xs">{line.qty.toFixed(2)} L</Text>
                          ) : (
                            <Group gap={2} justify="center" wrap="nowrap">
                              <ActionIcon size="xs" variant="subtle" color="red" onClick={() => updateQty(line.id, -1)}><IconCalculator size={9} /></ActionIcon>
                              <Text size="xs" w={18} ta="center">{line.qty}</Text>
                              <ActionIcon size="xs" variant="subtle" color="green" onClick={() => updateQty(line.id, 1)}><IconPlus size={9} /></ActionIcon>
                            </Group>
                          )}
                        </Table.Td>
                        <Table.Td ta="right"><Text size="xs">{fmtZMW(line.unitPrice)}</Text></Table.Td>
                        <Table.Td ta="right"><Text size="xs" fw={600}>{fmtZMW(line.total)}</Text></Table.Td>
                        <Table.Td>
                          <ActionIcon size="xs" color="red" variant="subtle" onClick={() => removeFromCart(line.id, line.pumpId)}>
                            <IconTrash size={10} />
                          </ActionIcon>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </ScrollArea>

            {/* Cart totals */}
            {cart.length > 0 && (
              <Box p="xs" style={{ borderTop: '1px solid #eee', background: '#fafafa', flexShrink: 0 }}>
                <Group justify="space-between" align="flex-end">
                  <Stack gap={1}>
                    <Text size="xs" c="dimmed">Subtotal: <b>{fmtZMW(subTotal)}</b></Text>
                    <Text size="xs" c="dimmed">VAT 16%: <b>{fmtZMW(vatAmt)}</b></Text>
                    {discountPct > 0 && <Text size="xs" c="teal">Discount ({discountPct}%): <b>-{fmtZMW(discountAmt)}</b></Text>}
                  </Stack>
                  <Stack gap={0} align="flex-end">
                    <Text size="xs" c="dimmed">GRAND TOTAL</Text>
                    <Text fw={800} size="lg" c="orange">{fmtZMW(grandTotal)}</Text>
                  </Stack>
                </Group>
              </Box>
            )}
          </Paper>

          {/* Cart action buttons */}
          <SimpleGrid cols={4} spacing={3} mt={3} style={{ flexShrink: 0 }}>
            <Button size="xs" variant="light" color="red"    leftSection={<IconX size={11} />}           onClick={clearCart}>Cancel Cart</Button>
            <Button size="xs" variant="light" color="orange" leftSection={<IconTrash size={11} />}        onClick={() => { setVoidStep('form'); setVoidOpen(true); }}>Void Sale</Button>
            <Button size="xs" variant="light" color="teal"   leftSection={<IconPercentage size={11} />}      onClick={() => { setDiscountInput(discountPct); setDiscountOpen(true); }}>Discount</Button>
            <Button size="xs" variant="light" color="grape"  leftSection={<IconPrinter size={11} />}      onClick={() => lastReceipt && setReceiptOpen(true)}>Reprint</Button>
            <Button size="xs" variant="light" color="blue"   leftSection={<IconPlayerPause size={11} />}  onClick={holdSale}>Hold Sale</Button>
            <Button size="xs" variant="light" color="indigo" leftSection={<IconPlayerPlay size={11} />}   onClick={() => setRecallOpen(true)}>
              Recall{heldSales.length > 0 ? ` (${heldSales.length})` : ''}
            </Button>
            <Button size="xs" variant="light" color="violet" leftSection={<IconUser size={11} />}         onClick={() => setAccountSearchOpen(true)}>Account</Button>
            <Button size="xs" variant="light" color="cyan"   leftSection={<IconSearch size={11} />}       onClick={() => setManualAddOpen(true)}>Add Item</Button>
          </SimpleGrid>
        </Box>

        {/* RIGHT: QUICK BUTTONS */}
        <Box style={{ width: 184, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
          <Paper withBorder p="xs" mb={3} radius="sm" style={{ background: '#1a1a2e', flexShrink: 0 }}>
            <Group gap={5}><IconTag size={13} color="#FB7E14" /><Text size="xs" fw={700} c="white" tt="uppercase">Quick Add</Text></Group>
          </Paper>
          <Paper withBorder radius="sm" style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <Tabs defaultValue="fuel" style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <Tabs.List grow style={{ flexShrink: 0 }}>
                <Tabs.Tab value="fuel" fz={11} py={6}><IconGasStation size={11} /> Fuel</Tabs.Tab>
                <Tabs.Tab value="shop" fz={11} py={6}><IconShoppingCart size={11} /> Shop</Tabs.Tab>
                <Tabs.Tab value="stock" fz={11} py={6}><IconPackage size={11} /> Stock</Tabs.Tab>
              </Tabs.List>

              <Tabs.Panel value="fuel" style={{ flex: 1, overflow: 'auto' }}>
                <Stack gap={3} p="xs">
                  {QUICK_PRODUCTS.filter(p => p.category === 'fuel').map(p => (
                    <Button key={p.id} size="xs" variant="light" color={p.color} leftSection={p.icon} fullWidth
                      styles={{ label: { justifyContent: 'space-between', width: '100%' } }}
                      onClick={() => addToCart(p)}
                    >
                      <Group justify="space-between" w="100%">
                        <Text size="xs" fw={600}>{p.label}</Text>
                        <Text size="xs" c="dimmed">{fmtZMW(p.price)}/L</Text>
                      </Group>
                    </Button>
                  ))}
                  <Divider my={2} />
                  <Button size="xs" variant="filled" color="orange" leftSection={<IconGasStation size={11} />} fullWidth
                    onClick={() => notifications.show({ color: 'orange', title: 'Manual Fuel Sale', message: 'Use Add Item for manual entry.' })}>
                    Manual Fuel Sale
                  </Button>
                </Stack>
              </Tabs.Panel>

              <Tabs.Panel value="shop" style={{ flex: 1, overflow: 'auto' }}>
                <Stack gap={3} p="xs">
                  {QUICK_PRODUCTS.filter(p => p.category === 'shop').map(p => (
                    <Button key={p.id} size="xs" variant="light" color={p.color} leftSection={p.icon} fullWidth onClick={() => addToCart(p)}>
                      <Group justify="space-between" w="100%">
                        <Text size="xs" fw={600}>{p.label}</Text>
                        <Text size="xs" c="dimmed">{fmtZMW(p.price)}</Text>
                      </Group>
                    </Button>
                  ))}
                </Stack>
              </Tabs.Panel>

              <Tabs.Panel value="stock" style={{ flex: 1, overflow: 'auto' }}>
                <Stack gap={3} p="xs">
                  {[
                    { label: 'Add Item',          color: 'green',  icon: <IconPlus size={11} />        },
                    { label: 'Receive Stock',      color: 'blue',   icon: <IconPackage size={11} />     },
                    { label: 'Stock Count',        color: 'orange', icon: <IconCalculator size={11} />  },
                    { label: 'Adjust Stock',       color: 'grape',  icon: <IconTool size={11} />        },
                    { label: 'Low Stock Alerts',   color: 'red',    icon: <IconAlertTriangle size={11} />},
                    { label: 'Stock Movement',     color: 'teal',   icon: <IconPackage size={11} />     },
                  ].map(b => (
                    <Button key={b.label} size="xs" variant="light" color={b.color} leftSection={b.icon} fullWidth
                      onClick={() => notifications.show({ color: b.color, title: b.label, message: 'Coming soon.' })}>
                      {b.label}
                    </Button>
                  ))}
                </Stack>
              </Tabs.Panel>
            </Tabs>
          </Paper>
        </Box>
      </Box>

      {/* ── BOTTOM: TENDER PANEL ─────────────────────────────────────────── */}
      <Paper withBorder radius={0} style={{ flexShrink: 0, borderTop: '2px solid #FB7E14', background: '#1a1a2e' }}>
        <Box style={{ display: 'flex', gap: 4, padding: '6px 8px' }}>

          {/* Payment method buttons */}
          <Box style={{ width: 270, flexShrink: 0 }}>
            <Text size="xs" fw={700} c="gray.5" tt="uppercase" mb={4}>Payment Method</Text>
            <SimpleGrid cols={3} spacing={3}>
              {([
                { method: 'cash'         as TenderMethod, label: 'Cash',    icon: <IconCash size={13} />,         color: 'green'  },
                { method: 'card'         as TenderMethod, label: 'Card',    icon: <IconCreditCard size={13} />,   color: 'blue'   },
                { method: 'mobile_money' as TenderMethod, label: 'Mobile',  icon: <IconPhone size={13} />,        color: 'violet' },
                { method: 'account'      as TenderMethod, label: 'Account', icon: <IconUser size={13} />,         color: 'orange' },
                { method: 'split'        as TenderMethod, label: 'Split',   icon: <IconCalculator size={13} />,   color: 'grape'  },
                { method: 'voucher'      as TenderMethod, label: 'Voucher', icon: <IconTag size={13} />,          color: 'teal'   },
              ]).map(({ method, label, icon, color }) => (
                <Button key={method} size="xs" variant={tenderMethod === method ? 'filled' : 'outline'} color={color}
                  leftSection={icon} onClick={() => setTenderMethod(method)} styles={{ root: { padding: '4px 6px', fontSize: 11 } }}>
                  {label}
                </Button>
              ))}
            </SimpleGrid>
            <Divider my={5} color="gray.7" />
            <Stack gap={4}>
              <Group justify="space-between">
                <Text size="xs" c="gray.5">Cart Total</Text>
                <Text size="sm" fw={800} c="orange">{fmtZMW(grandTotal)}</Text>
              </Group>
              {tenderMethod === 'cash' && (
                <>
                  <Group justify="space-between">
                    <Text size="xs" c="gray.5">Cash Counted</Text>
                    <Text size="sm" fw={600} c="green">{fmtZMW(denomCashTotal)}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="xs" c="gray.5">Change</Text>
                    <Text size="sm" fw={700} c={changeAmt >= 0 ? 'teal' : 'red'}>{fmtZMW(Math.max(0, changeAmt))}</Text>
                  </Group>
                </>
              )}
            </Stack>
          </Box>

          <Divider orientation="vertical" color="gray.7" mx={3} />

          {/* Denomination calculator */}
          <Box style={{ flex: 1 }}>
            <Text size="xs" fw={700} c="gray.5" tt="uppercase" mb={4}>Denomination Calculator</Text>
            <Table fz="xs" style={{ tableLayout: 'fixed' }}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ color: '#999', width: '22%' }}>Note</Table.Th>
                  <Table.Th style={{ color: '#999', width: '38%' }}>Count</Table.Th>
                  <Table.Th style={{ color: '#999', width: '40%' }}>Total</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {DENOMINATIONS.map(d => {
                  const count = denomCounts[d.label] ?? 0;
                  return (
                    <Table.Tr key={d.label}>
                      <Table.Td><Text size="xs" c="gray.2" fw={600}>{d.label}</Text></Table.Td>
                      <Table.Td>
                        <NumberInput size="xs" value={count}
                          onChange={v => setDenomCounts(prev => ({ ...prev, [d.label]: Number(v) || 0 }))}
                          min={0} styles={{ input: { background: '#2a2a3e', color: 'white', border: '1px solid #444', padding: '2px 6px', height: 22, fontSize: 11 } }} />
                      </Table.Td>
                      <Table.Td><Text size="xs" c={count > 0 ? 'teal' : 'gray.7'}>{count > 0 ? fmtZMW(count * d.value) : '—'}</Text></Table.Td>
                    </Table.Tr>
                  );
                })}
                <Table.Tr style={{ borderTop: '2px solid #FB7E14' }}>
                  <Table.Td colSpan={2}><Text size="xs" fw={800} c="orange">CASH TOTAL</Text></Table.Td>
                  <Table.Td><Text size="xs" fw={800} c="orange">{fmtZMW(denomCashTotal)}</Text></Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          </Box>

          <Divider orientation="vertical" color="gray.7" mx={3} />

          {/* Confirm payment */}
          <Box style={{ width: 150, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <Button size="md" fullWidth leftSection={<IconLock size={15} />}
              onClick={() => {
                if (!cart.length) { notifications.show({ color: 'orange', title: 'Empty Cart', message: 'Add items first.' }); return; }
                setPayPinValue(''); setPayPinError(false); setPayPinOpen(true);
              }}
              style={{ backgroundColor: '#FB7E14', border: 'none', flex: 1 }}
            >
              Confirm & Pay
            </Button>
            <Button size="xs" variant="outline" color="gray" fullWidth leftSection={<IconPrinter size={12} />}
              onClick={() => lastReceipt && setReceiptOpen(true)}>
              Reprint Receipt
            </Button>
            <Button size="xs" variant="outline" color="teal" fullWidth leftSection={<IconRefresh size={12} />} onClick={clearCart}>
              New Transaction
            </Button>
          </Box>
        </Box>
      </Paper>

      {/* ════════════════ MODALS ════════════════════════════════════════════ */}

      {/* Quick Clear */}
      <Modal opened={!!quickClearTarget} onClose={() => setQuickClearTarget(null)}
        title={<Text fw={700}>Quick Clear — {quickClearTarget?.label}</Text>} size="sm" centered>
        {quickClearTarget && (
          <Stack gap="sm">
            <Paper withBorder p="sm" radius="md" style={{ background: '#fff8f0' }}>
              <Group justify="space-between">
                <Stack gap={2}>
                  <Text size="sm" fw={700}>{quickClearTarget.product}</Text>
                  <Text size="xs" c="dimmed">Attendant: {quickClearTarget.attendant ?? 'N/A'}</Text>
                </Stack>
                <Stack gap={0} align="flex-end">
                  <Text size="sm" fw={600} c="blue">{quickClearTarget.litres.toFixed(2)} L</Text>
                  <Text size="lg" fw={800} c="orange">{fmtZMW(quickClearTarget.amount)}</Text>
                </Stack>
              </Group>
            </Paper>
            <Select label="Payment Method"
              data={[{ value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }, { value: 'mobile_money', label: 'Mobile Money' }, { value: 'account', label: 'Account Customer' }]}
              value={quickClearMethod} onChange={v => setQuickClearMethod((v ?? 'cash') as TenderMethod)} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setQuickClearTarget(null)}>Cancel</Button>
              <Button leftSection={<IconCheck size={13} />} onClick={confirmQuickClear} style={{ backgroundColor: '#FB7E14', border: 'none' }}>
                Clear & Add to Cart
              </Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* Authorize Pump */}
      <Modal opened={!!authorizeTarget} onClose={() => setAuthorizeTarget(null)}
        title={<Text fw={700}>Authorize — {authorizeTarget?.label}</Text>} size="sm" centered>
        {authorizeTarget && (
          <Stack gap="sm">
            <Text size="sm">Product: <b>{authorizeTarget.product}</b></Text>
            <NumberInput label="Volume to Authorize (Litres)" value={authorizeVolume}
              onChange={v => setAuthorizeVolume(Number(v))} min={0} decimalScale={2} autoFocus />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setAuthorizeTarget(null)}>Cancel</Button>
              <Button color="green" leftSection={<IconCheck size={13} />} onClick={confirmAuthorize}>Authorize Pump</Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* Account Search */}
      <Modal opened={accountSearchOpen} onClose={() => setAccountSearchOpen(false)}
        title={<Text fw={700}>Search Account Holder</Text>} size="lg" centered>
        <Stack gap="sm">
          <TextInput leftSection={<IconSearch size={14} />} placeholder="Account name, number, plate or driver..."
            value={accountQuery} onChange={e => setAccountQuery(e.target.value)} autoFocus />
          <ScrollArea h={300}>
            <Stack gap={4}>
              {filteredAccounts.map(a => (
                <Paper key={a.id} withBorder p="sm" radius="md" style={{ cursor: 'pointer' }}
                  onClick={() => { setSelectedAccount(a.id); setAccountSearchOpen(false); setAccountQuery(''); }}>
                  <Group justify="space-between">
                    <Stack gap={2}>
                      <Text size="sm" fw={700}>{a.account_name}</Text>
                      <Group gap="xs">
                        <Badge size="xs" color={a.account_type === 'postpaid' ? 'orange' : 'green'}>{a.account_type}</Badge>
                        <Text size="xs" c="dimmed">{a.account_number}</Text>
                      </Group>
                    </Stack>
                    <Stack gap={0} align="flex-end">
                      <Text size="xs" c="dimmed">Available</Text>
                      <Text size="sm" fw={700} c="teal">
                        {fmtZMW(a.account_type === 'prepaid' ? a.current_balance : a.credit_limit - a.current_balance)}
                      </Text>
                    </Stack>
                  </Group>
                </Paper>
              ))}
              {filteredAccounts.length === 0 && <Center py="xl"><Text c="dimmed" size="sm">No accounts found.</Text></Center>}
            </Stack>
          </ScrollArea>
        </Stack>
      </Modal>

      {/* Void Sale */}
      <Modal opened={voidOpen}
        onClose={() => { setVoidOpen(false); setVoidStep('form'); setVoidPinValue(''); setVoidPinError(false); }}
        title={<Group gap={8}><IconAlertTriangle size={17} color="orange" /><Text fw={700}>Void Sale</Text></Group>}
        size="sm" centered>
        {voidStep === 'form' ? (
          <Stack gap="sm">
            <Alert color="orange" icon={<IconAlertCircle size={13} />} title="Supervisor Approval Required">
              A supervisor PIN is required to void a sale.
            </Alert>
            <TextInput label="Original Receipt No." value={voidReceiptNo} onChange={e => setVoidReceiptNo(e.target.value)} placeholder="e.g. RCP-1234567890" />
            <Select label="Reason for Void" data={VOID_REASONS} value={voidReason} onChange={v => setVoidReason(v ?? '')} />
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setVoidOpen(false)}>Cancel</Button>
              <Button color="orange" onClick={() => { if (!voidReason) { notifications.show({ color: 'orange', title: 'Required', message: 'Select a reason.' }); return; } setVoidStep('pin'); }}>
                Proceed
              </Button>
            </Group>
          </Stack>
        ) : (
          <Stack gap="md" py="xs">
            <Text size="sm" ta="center" c="dimmed">Enter Supervisor 8-digit PIN</Text>
            <Center>
              <PinInput length={8} type="number" mask size="md" value={voidPinValue}
                onChange={v => { setVoidPinValue(v); setVoidPinError(false); }}
                onComplete={handleVoidPinComplete} error={voidPinError} autoFocus />
            </Center>
            {voidPinError && <Text size="xs" c="red" ta="center" fw={500}>Incorrect PIN.</Text>}
          </Stack>
        )}
      </Modal>

      {/* Discount */}
      <Modal opened={discountOpen} onClose={() => setDiscountOpen(false)} title={<Text fw={700}>Apply Discount</Text>} size="xs" centered>
        <Stack gap="sm">
          <NumberInput label="Discount %" value={discountInput} onChange={v => setDiscountInput(Number(v))} min={0} max={100} suffix="%" autoFocus />
          {discountInput > 0 && <Text size="xs" c="dimmed">Discount: {fmtZMW(subTotal * (discountInput / 100))}</Text>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setDiscountOpen(false)}>Cancel</Button>
            <Button color="teal" leftSection={<IconCheck size={13} />} onClick={applyDiscount}>Apply</Button>
          </Group>
        </Stack>
      </Modal>

      {/* Recall Sale */}
      <Modal opened={recallOpen} onClose={() => setRecallOpen(false)} title={<Text fw={700}>Recall Held Sale</Text>} size="md" centered>
        {heldSales.length === 0 ? (
          <Center py="xl"><Text c="dimmed">No held sales.</Text></Center>
        ) : (
          <Stack gap="sm">
            {heldSales.map(h => (
              <Paper key={h.id} withBorder p="sm" radius="md">
                <Group justify="space-between">
                  <Stack gap={2}>
                    <Text size="sm" fw={700}>{h.label}</Text>
                    <Text size="xs" c="dimmed">{h.cart.length} items — {fmtZMW(h.cart.reduce((s, c) => s + c.total, 0))}</Text>
                  </Stack>
                  <Button size="xs" color="orange" onClick={() => recallSale(h)}>Recall</Button>
                </Group>
              </Paper>
            ))}
          </Stack>
        )}
      </Modal>

      {/* Manual Add Item */}
      <Modal opened={manualAddOpen} onClose={() => setManualAddOpen(false)} title={<Text fw={700}>Add Item to Cart</Text>} size="sm" centered>
        <Stack gap="sm">
          <Select label="Product" searchable
            data={QUICK_PRODUCTS.map(p => ({ value: p.id, label: `${p.label} — ${fmtZMW(p.price)}` }))}
            value={manualProduct?.id ?? ''} onChange={v => setManualProduct(QUICK_PRODUCTS.find(p => p.id === v) ?? null)} />
          <NumberInput label="Quantity" value={manualQty} onChange={v => setManualQty(Number(v))} min={1} />
          {manualProduct && <Text size="xs" c="dimmed">Total: {fmtZMW(manualProduct.price * manualQty)}</Text>}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setManualAddOpen(false)}>Cancel</Button>
            <Button leftSection={<IconPlus size={13} />} onClick={() => { if (manualProduct) { addToCart(manualProduct, manualQty); setManualAddOpen(false); setManualProduct(null); setManualQty(1); } }} style={{ backgroundColor: '#FB7E14', border: 'none' }}>
              Add to Cart
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Payment PIN */}
      <Modal opened={payPinOpen} onClose={() => { setPayPinOpen(false); setPayPinValue(''); setPayPinError(false); }}
        title={<Group gap={8}><IconLock size={17} /><Text fw={700}>Enter PIN to Process Payment</Text></Group>}
        size="xs" centered withCloseButton>
        <Stack gap="md" py="xs">
          <Paper withBorder p="xs" radius="md" style={{ background: '#fff8f0' }}>
            <Group justify="space-between">
              <Text size="sm" c="dimmed">Total to Charge</Text>
              <Text fw={800} size="md" c="orange">{fmtZMW(grandTotal)}</Text>
            </Group>
          </Paper>
          <Text size="sm" ta="center" c="dimmed">Enter your 8-digit cashier PIN</Text>
          <Center>
            <PinInput length={8} type="number" mask size="md" value={payPinValue}
              onChange={v => { setPayPinValue(v); setPayPinError(false); }}
              onComplete={handlePayPinComplete} error={payPinError} autoFocus />
          </Center>
          {payPinError && <Text size="xs" c="red" ta="center" fw={500}>Incorrect PIN. Please try again.</Text>}
          <Text size="xs" c="dimmed" ta="center">Default PIN: 12345678</Text>
        </Stack>
      </Modal>

      {/* Receipt */}
      <Modal opened={receiptOpen && !!lastReceipt} onClose={() => setReceiptOpen(false)}
        title={<Group gap={8}><IconReceipt size={17} /><Text fw={700}>Receipt — {lastReceipt?.ref}</Text></Group>}
        size="sm" centered>
        {lastReceipt && (
          <Stack gap="sm">
            <Group justify="space-between">
              <Text size="xs" c="dimmed">Customer</Text><Text size="sm" fw={600}>{lastReceipt.customer}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="xs" c="dimmed">Method</Text>
              <Badge size="sm" color="blue">{lastReceipt.method.replace('_', ' ')}</Badge>
            </Group>
            <Divider />
            <Table fz="xs" withColumnBorders>
              <Table.Thead><Table.Tr><Table.Th>Item</Table.Th><Table.Th ta="right">Qty</Table.Th><Table.Th ta="right">Total</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {lastReceipt.lines.map((l, i) => (
                  <Table.Tr key={i}><Table.Td>{l.label}</Table.Td><Table.Td ta="right">{l.qty.toFixed(2)}</Table.Td><Table.Td ta="right" fw={600}>{fmtZMW(l.total)}</Table.Td></Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Divider />
            <Group justify="space-between"><Text fw={800}>TOTAL CHARGED</Text><Text fw={800} c="green">{fmtZMW(lastReceipt.total)}</Text></Group>
            <Group>
              <Button variant="default" leftSection={<IconPrinter size={13} />} flex={1}>Print</Button>
              <Button leftSection={<IconCheck size={13} />} onClick={() => setReceiptOpen(false)} style={{ backgroundColor: '#FB7E14', border: 'none' }} flex={1}>Done</Button>
            </Group>
          </Stack>
        )}
      </Modal>

      {/* Sign Off */}
      <Modal opened={signOffOpen}
        onClose={() => { setSignOffOpen(false); setSignOffStep('count'); setSignOffPin(''); setSignOffPinError(false); }}
        title={<Group gap={8}><IconLogout size={17} color="red" /><Text fw={700}>Sign Off — End Shift</Text></Group>}
        size="md" centered>
        {signOffStep === 'count' ? (
          <Stack gap="sm">
            <Alert color="blue" icon={<IconCalculator size={13} />} title="Cash Count Required">
              Count your cash drawer before signing off. Shortage or excess will be flagged.
            </Alert>
            <Table fz="xs" withColumnBorders>
              <Table.Thead><Table.Tr><Table.Th>Denom</Table.Th><Table.Th>Count</Table.Th><Table.Th>Total</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {DENOMINATIONS.map(d => {
                  const count = signOffDenoms[d.label] ?? 0;
                  return (
                    <Table.Tr key={d.label}>
                      <Table.Td><Text size="xs" fw={600}>{d.label}</Text></Table.Td>
                      <Table.Td>
                        <NumberInput size="xs" value={count}
                          onChange={v => setSignOffDenoms(prev => ({ ...prev, [d.label]: Number(v) || 0 }))}
                          min={0} styles={{ input: { height: 22 } }} />
                      </Table.Td>
                      <Table.Td><Text size="xs" c="teal">{count > 0 ? fmtZMW(count * d.value) : '—'}</Text></Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
            <Paper withBorder p="xs" radius="md" style={{ background: '#fff8f0' }}>
              <Group justify="space-between">
                <Text fw={700}>Total Counted</Text>
                <Text fw={800} c="orange" size="md">{fmtZMW(denomTotal(signOffDenoms))}</Text>
              </Group>
            </Paper>
            <Group justify="flex-end">
              <Button variant="default" onClick={() => setSignOffOpen(false)}>Cancel</Button>
              <Button color="red" leftSection={<IconLock size={13} />} onClick={() => setSignOffStep('pin')}>Proceed to PIN</Button>
            </Group>
          </Stack>
        ) : (
          <Stack gap="md" py="xs">
            <Text size="sm" ta="center" c="dimmed">Enter your 8-digit PIN to confirm sign off</Text>
            <Center>
              <PinInput length={8} type="number" mask size="md" value={signOffPin}
                onChange={v => { setSignOffPin(v); setSignOffPinError(false); }}
                onComplete={handleSignOffPin} error={signOffPinError} autoFocus />
            </Center>
            {signOffPinError && <Text size="xs" c="red" ta="center" fw={500}>Incorrect PIN.</Text>}
          </Stack>
        )}
      </Modal>

    </Box>
  );
}


import { useState } from 'react';
import {
  Stack, Group, Button, Text, Modal, Select, NumberInput,
  Grid, Divider, Paper, Badge, ActionIcon, Center,
  PinInput, Table, ScrollArea, Tabs, Alert, TextInput, Kbd,
} from '@mantine/core';
import {
  IconPlus, IconMinus, IconTrash, IconCheck, IconReceipt,
  IconCash, IconBuildingBank, IconPhone, IconCreditCard,
  IconLock, IconRefresh, IconGasStation, IconUser,
} from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { Screen } from '@/layouts/Screen';
import { AccountsStore, fmtZMW, generateId } from '../storage';

const DEFAULT_PIN = '12345678';

type FuelProduct = { id: string; name: string; price: number; color: string };
type CartItem = { product: FuelProduct; litres: number; amount: number };
type PaymentMethod = 'cash' | 'bank_transfer' | 'mobile_money' | 'card' | 'account';

const PRODUCTS: FuelProduct[] = [
  { id: 'diesel', name: 'Diesel', price: 27.5, color: 'yellow' },
  { id: 'petrol95', name: 'Petrol 95', price: 26.8, color: 'blue' },
  { id: 'petrol98', name: 'Petrol 98', price: 28.1, color: 'red' },
  { id: 'kerosene', name: 'Kerosene', price: 22.0, color: 'grape' },
];

const METHOD_ICONS: Record<PaymentMethod, React.ReactNode> = {
  cash: <IconCash size={14} />,
  bank_transfer: <IconBuildingBank size={14} />,
  mobile_money: <IconPhone size={14} />,
  card: <IconCreditCard size={14} />,
  account: <IconUser size={14} />,
};

function ProductButton({ product, onAdd }: { product: FuelProduct; onAdd: (p: FuelProduct) => void }) {
  return (
    <Paper
      withBorder
      p="md"
      radius="md"
      style={{ cursor: 'pointer', transition: 'all 150ms' }}
      onClick={() => onAdd(product)}
    >
      <Stack gap={4} align="center">
        <Badge color={product.color} size="lg" variant="filled" style={{ width: '100%', textAlign: 'center' }}>
          {product.name}
        </Badge>
        <Text size="xs" c="dimmed" fw={600}>ZMW {product.price.toFixed(2)} / L</Text>
        <Button size="xs" variant="light" color={product.color} leftSection={<IconPlus size={12} />} fullWidth>
          Add
        </Button>
      </Stack>
    </Paper>
  );
}

export function PosTerminalScreen() {
  const accounts = AccountsStore.list();
  const accountOptions = [
    { value: 'cash', label: '— Cash Sale —' },
    ...accounts.map(a => ({ value: a.id, label: `${a.account_number} – ${a.account_name}` })),
  ];

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<FuelProduct | null>(null);
  const [litresInput, setLitresInput] = useState<number>(0);
  const [amountInput, setAmountInput] = useState<number>(0);
  const [inputMode, setInputMode] = useState<'litres' | 'amount'>('litres');

  // Payment state
  const [customerId, setCustomerId] = useState<string>('cash');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [pump, setPump] = useState('');

  // PIN modal
  const [pinOpen, setPinOpen] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState(false);

  // Receipt modal
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [lastTxn, setLastTxn] = useState<{ ref: string; total: number; customer: string; items: CartItem[]; method: PaymentMethod; pump: string } | null>(null);

  const cartTotal = cart.reduce((s, c) => s + c.amount, 0);
  const vatAmount = cartTotal * 0.16;
  const grandTotal = cartTotal + vatAmount;

  const handleAddProduct = (product: FuelProduct) => {
    setSelectedProduct(product);
    setLitresInput(0);
    setAmountInput(0);
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;
    const litres = inputMode === 'litres'
      ? litresInput
      : amountInput / selectedProduct.price;
    const amount = inputMode === 'amount'
      ? amountInput
      : litresInput * selectedProduct.price;
    if (litres <= 0) {
      notifications.show({ color: 'orange', title: 'Enter quantity', message: 'Please enter litres or amount.' });
      return;
    }
    setCart(prev => {
      const existing = prev.findIndex(c => c.product.id === selectedProduct.id);
      if (existing >= 0) {
        return prev.map((c, i) => i === existing
          ? { ...c, litres: c.litres + litres, amount: c.amount + amount }
          : c
        );
      }
      return [...prev, { product: selectedProduct, litres, amount }];
    });
    setSelectedProduct(null);
    setLitresInput(0);
    setAmountInput(0);
  };

  const handleRemove = (idx: number) => setCart(prev => prev.filter((_, i) => i !== idx));
  const handleClear = () => { setCart([]); setSelectedProduct(null); };

  const handleCharge = () => {
    if (cart.length === 0) {
      notifications.show({ color: 'orange', title: 'Empty cart', message: 'Add at least one product.' });
      return;
    }
    setPinValue(''); setPinError(false); setPinOpen(true);
  };

  const handlePinComplete = (value: string) => {
    const stored = localStorage.getItem('maestro_pos_pin') ?? DEFAULT_PIN;
    if (value === stored) {
      setPinOpen(false); setPinValue(''); setPinError(false);
      processTransaction();
    } else {
      setPinError(true); setPinValue('');
    }
  };

  const processTransaction = () => {
    const customer = customerId === 'cash'
      ? 'Cash Sale'
      : accounts.find(a => a.id === customerId)?.account_name ?? 'Unknown';
    const txnRef = reference || `TXN-${Date.now()}`;
    setLastTxn({ ref: txnRef, total: grandTotal, customer, items: [...cart], method, pump });
    setCart([]);
    setSelectedProduct(null);
    setLitresInput(0);
    setAmountInput(0);
    setReference('');
    setPump('');
    setReceiptOpen(true);
    notifications.show({ color: 'green', title: 'Transaction Complete', message: `${fmtZMW(grandTotal)} charged to ${customer}.` });
  };

  return (
    <Screen title="POS Terminal">
      <Grid gutter="md" style={{ height: '100%' }}>
        {/* LEFT — Products */}
        <Grid.Col span={3}>
          <Stack gap="sm">
            <Text size="sm" fw={700} c="dimmed" tt="uppercase">Products</Text>
            {PRODUCTS.map(p => (
              <ProductButton key={p.id} product={p} onAdd={handleAddProduct} />
            ))}
          </Stack>
        </Grid.Col>

        {/* CENTRE — Cart */}
        <Grid.Col span={5}>
          <Stack gap="sm" style={{ height: '100%' }}>
            <Group justify="space-between">
              <Text size="sm" fw={700} c="dimmed" tt="uppercase">Current Transaction</Text>
              <Button size="xs" variant="subtle" color="red" leftSection={<IconTrash size={12} />} onClick={handleClear} disabled={cart.length === 0}>
                Clear
              </Button>
            </Group>

            {/* Selected product input */}
            {selectedProduct && (
              <Paper withBorder p="sm" radius="md" style={{ borderColor: 'var(--mantine-color-blue-4)' }}>
                <Stack gap="xs">
                  <Group justify="space-between">
                    <Badge color={selectedProduct.color}>{selectedProduct.name}</Badge>
                    <Text size="xs" c="dimmed">ZMW {selectedProduct.price.toFixed(2)}/L</Text>
                  </Group>
                  <Group gap="xs">
                    <Button size="xs" variant={inputMode === 'litres' ? 'filled' : 'outline'} onClick={() => setInputMode('litres')}>By Litres</Button>
                    <Button size="xs" variant={inputMode === 'amount' ? 'filled' : 'outline'} onClick={() => setInputMode('amount')}>By Amount</Button>
                  </Group>
                  {inputMode === 'litres' ? (
                    <NumberInput
                      label="Litres"
                      value={litresInput}
                      onChange={v => setLitresInput(Number(v))}
                      min={0}
                      decimalScale={2}
                      rightSection={<Text size="xs" c="dimmed">L</Text>}
                      autoFocus
                    />
                  ) : (
                    <NumberInput
                      label="Amount (ZMW)"
                      value={amountInput}
                      onChange={v => setAmountInput(Number(v))}
                      min={0}
                      thousandSeparator=","
                      autoFocus
                    />
                  )}
                  {inputMode === 'litres' && litresInput > 0 && (
                    <Text size="xs" c="dimmed">= {fmtZMW(litresInput * selectedProduct.price)}</Text>
                  )}
                  {inputMode === 'amount' && amountInput > 0 && (
                    <Text size="xs" c="dimmed">= {(amountInput / selectedProduct.price).toFixed(2)} L</Text>
                  )}
                  <Group gap="xs">
                    <Button size="xs" onClick={handleAddToCart} leftSection={<IconPlus size={12} />} style={{ backgroundColor: '#FB7E14', border: 'none' }}>Add to Cart</Button>
                    <Button size="xs" variant="default" onClick={() => setSelectedProduct(null)}>Cancel</Button>
                  </Group>
                </Stack>
              </Paper>
            )}

            {/* Cart items */}
            <ScrollArea style={{ flex: 1 }}>
              {cart.length === 0 ? (
                <Center py="xl">
                  <Stack align="center" gap="xs">
                    <IconGasStation size={40} stroke={1} color="var(--mantine-color-gray-4)" />
                    <Text c="dimmed" size="sm">No items — select a product</Text>
                  </Stack>
                </Center>
              ) : (
                <Table withColumnBorders fz="sm">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Product</Table.Th>
                      <Table.Th ta="right">Litres</Table.Th>
                      <Table.Th ta="right">Amount</Table.Th>
                      <Table.Th></Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {cart.map((item, i) => (
                      <Table.Tr key={i}>
                        <Table.Td><Badge color={item.product.color} variant="light">{item.product.name}</Badge></Table.Td>
                        <Table.Td ta="right">{item.litres.toFixed(2)}</Table.Td>
                        <Table.Td ta="right" fw={600}>{fmtZMW(item.amount)}</Table.Td>
                        <Table.Td>
                          <ActionIcon size="xs" color="red" variant="subtle" onClick={() => handleRemove(i)}>
                            <IconTrash size={12} />
                          </ActionIcon>
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              )}
            </ScrollArea>

            {/* Totals */}
            {cart.length > 0 && (
              <Paper withBorder p="sm" radius="md" style={{ background: '#fff8f0' }}>
                <Stack gap={4}>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">Subtotal</Text>
                    <Text size="sm">{fmtZMW(cartTotal)}</Text>
                  </Group>
                  <Group justify="space-between">
                    <Text size="sm" c="dimmed">VAT (16%)</Text>
                    <Text size="sm">{fmtZMW(vatAmount)}</Text>
                  </Group>
                  <Divider />
                  <Group justify="space-between">
                    <Text fw={800} size="md">TOTAL</Text>
                    <Text fw={800} size="md" c="orange">{fmtZMW(grandTotal)}</Text>
                  </Group>
                </Stack>
              </Paper>
            )}
          </Stack>
        </Grid.Col>

        {/* RIGHT — Payment */}
        <Grid.Col span={4}>
          <Stack gap="sm">
            <Text size="sm" fw={700} c="dimmed" tt="uppercase">Payment</Text>

            <Select
              label="Customer"
              data={accountOptions}
              value={customerId}
              onChange={v => setCustomerId(v ?? 'cash')}
              searchable
              leftSection={<IconUser size={14} />}
            />

            <TextInput
              label="Pump #"
              placeholder="e.g. Pump 3"
              value={pump}
              onChange={e => setPump(e.target.value)}
            />

            <Select
              label="Payment Method"
              data={[
                { value: 'cash', label: 'Cash' },
                { value: 'bank_transfer', label: 'Bank Transfer' },
                { value: 'mobile_money', label: 'Mobile Money' },
                { value: 'card', label: 'Card' },
                { value: 'account', label: 'Account Credit' },
              ]}
              value={method}
              onChange={v => setMethod((v ?? 'cash') as PaymentMethod)}
            />

            <TextInput
              label="Reference / Receipt No."
              placeholder="Auto-generated if blank"
              value={reference}
              onChange={e => setReference(e.target.value)}
            />

            <Divider />

            <Paper withBorder p="sm" radius="md" style={{ background: '#f0fff4' }}>
              <Group justify="space-between">
                <Text fw={700}>Grand Total</Text>
                <Text fw={800} size="lg" c="green">{fmtZMW(grandTotal)}</Text>
              </Group>
            </Paper>

            <Button
              size="lg"
              fullWidth
              leftSection={<IconLock size={18} />}
              onClick={handleCharge}
              disabled={cart.length === 0}
              style={{ backgroundColor: '#FB7E14', border: 'none' }}
            >
              Charge — Enter PIN
            </Button>

            <Button
              size="sm"
              variant="default"
              fullWidth
              leftSection={<IconRefresh size={14} />}
              onClick={handleClear}
            >
              New Transaction
            </Button>
          </Stack>
        </Grid.Col>
      </Grid>

      {/* PIN Gate Modal */}
      <Modal
        opened={pinOpen}
        onClose={() => { setPinOpen(false); setPinValue(''); setPinError(false); }}
        title={<Group gap={8}><IconLock size={18} /><Text fw={700}>Enter PIN to Process Payment</Text></Group>}
        size="xs"
        centered
        withCloseButton
      >
        <Stack gap="md" py="xs">
          <Text size="sm" ta="center" c="dimmed">
            Enter your 8-digit PIN to complete the transaction
          </Text>
          <Center>
            <PinInput
              length={8}
              type="number"
              mask
              size="md"
              value={pinValue}
              onChange={v => { setPinValue(v); setPinError(false); }}
              onComplete={handlePinComplete}
              error={pinError}
              autoFocus
            />
          </Center>
          {pinError && <Text size="xs" c="red" ta="center" fw={500}>Incorrect PIN. Please try again.</Text>}
          <Text size="xs" c="dimmed" ta="center">Default PIN: 12345678</Text>
        </Stack>
      </Modal>

      {/* Receipt Modal */}
      <Modal
        opened={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title={<Group gap={8}><IconReceipt size={18} /><Text fw={700}>Transaction Receipt</Text></Group>}
        size="sm"
        centered
      >
        {lastTxn && (
          <Stack gap="sm">
            <Group justify="space-between">
              <Text size="xs" c="dimmed">Reference</Text>
              <Text size="sm" fw={700} c="blue">{lastTxn.ref}</Text>
            </Group>
            <Group justify="space-between">
              <Text size="xs" c="dimmed">Customer</Text>
              <Text size="sm">{lastTxn.customer}</Text>
            </Group>
            {lastTxn.pump && (
              <Group justify="space-between">
                <Text size="xs" c="dimmed">Pump</Text>
                <Text size="sm">{lastTxn.pump}</Text>
              </Group>
            )}
            <Group justify="space-between">
              <Text size="xs" c="dimmed">Method</Text>
              <Group gap={4}>{METHOD_ICONS[lastTxn.method]}<Text size="sm">{lastTxn.method.replace('_', ' ')}</Text></Group>
            </Group>
            <Divider />
            <Table fz="xs" withColumnBorders>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Product</Table.Th>
                  <Table.Th ta="right">Litres</Table.Th>
                  <Table.Th ta="right">Amount</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {lastTxn.items.map((item, i) => (
                  <Table.Tr key={i}>
                    <Table.Td><Badge color={item.product.color} variant="light" size="sm">{item.product.name}</Badge></Table.Td>
                    <Table.Td ta="right">{item.litres.toFixed(2)}</Table.Td>
                    <Table.Td ta="right" fw={600}>{fmtZMW(item.amount)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Divider />
            <Group justify="space-between">
              <Text fw={800} size="md">TOTAL CHARGED</Text>
              <Text fw={800} size="md" c="green">{fmtZMW(lastTxn.total)}</Text>
            </Group>
            <Button
              fullWidth
              leftSection={<IconCheck size={14} />}
              onClick={() => setReceiptOpen(false)}
              style={{ backgroundColor: '#FB7E14', border: 'none' }}
            >
              Done
            </Button>
          </Stack>
        )}
      </Modal>
    </Screen>
  );
}

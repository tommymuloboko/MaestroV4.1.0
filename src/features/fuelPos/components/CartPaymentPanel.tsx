import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * Cart Payment Panel
 * Displays cart items and payment processing UI
 */

import { useState } from 'react';
import { Group, Button, Tabs, Stack, Text, TextInput, Select, Badge, NumberInput, Loader, Center } from '@mantine/core';
import {
  IconCreditCard, IconCash, IconDeviceMobile, IconArrowsSplit,
  IconX, IconCheck, IconTrash, IconUser,
} from '@tabler/icons-react';
import type { CartTransaction, PaymentMethod } from '../types/pumpsales';

interface CartPaymentPanelProps {
  /** Cart items to display */
  items: CartTransaction[];
  /** Subtotal (before VAT) */
  subtotal: number;
  /** VAT amount */
  vat: number;
  /** Total to pay */
  total: number;
  /** Callback when payment is completed successfully */
  onPaymentComplete?: (method: PaymentMethod, reference?: string, parts?: {method:PaymentMethod;amount:number}[], provider?:string) => void;
  /** Callback when cart is cancelled */
  onCancelCart?: () => void;
  /** Callback to remove item from cart */
  onRemoveItem?: (itemId: string) => void;
  /** Is processing payment */
  isProcessing?: boolean;
}

const PAYMENT_METHODS = [
  { value: 'cash' as const, label: 'Cash', icon: IconCash, color: 'green' },
  { value: 'card' as const, label: 'Card', icon: IconCreditCard, color: 'blue' },
  { value: 'mobile_money' as const, label: 'Mobile Money', icon: IconDeviceMobile, color: 'violet' },
  { value: 'split_payment' as const, label: 'Split Payment', icon: IconArrowsSplit, color: 'orange' },
  { value: 'account_customer' as const, label: 'Account Customer', icon: IconUser, color: 'cyan' },
];

export function CartPaymentPanel({
  items,
  subtotal,
  vat,
  total,
  onPaymentComplete,
  onCancelCart,
  onRemoveItem,
  isProcessing = false,
}: CartPaymentPanelProps) {
  useUiLanguage();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [provider,setProvider]=useState('');
  const [reference, setReference] = useState('');
  const [splitPayments, setSplitPayments] = useState<Array<{ method: PaymentMethod; amount: number }>>([]);
  const [accountCustomerId, setAccountCustomerId] = useState('');
  const [tempSplitAmount, setTempSplitAmount] = useState<number>(total);
  const [tempSplitMethod, setTempSplitMethod] = useState<PaymentMethod>('cash');

  const handlePaymentComplete = () => {
    if (paymentMethod === 'split_payment' && splitPayments.length > 0) {
      // Verify split payments add up to total
      const splitTotal = splitPayments.reduce((sum, p) => sum + p.amount, 0);
      if (Math.abs(splitTotal - total) > 0.01) {
        alert(`Split payments total (${stationCurrency.symbol} ${splitTotal.toFixed(2)}) does not match cart total (${stationCurrency.symbol} ${total.toFixed(2)})`);
        return;
      }
    }

    const ref = paymentMethod === 'account_customer' ? accountCustomerId : reference;
    onPaymentComplete?.(paymentMethod, ref, splitPayments,provider);
  };

  const addSplitPayment = () => {
    if (!tempSplitAmount || tempSplitAmount <= 0) {
      alert('Invalid amount');
      return;
    }

    const currentSplitTotal = splitPayments.reduce((sum, p) => sum + p.amount, 0);
    const remaining = total - currentSplitTotal;

    if (tempSplitAmount > remaining + 0.01) {
      alert(`Amount exceeds remaining balance (${stationCurrency.symbol} ${remaining.toFixed(2)})`);
      return;
    }

    setSplitPayments([...splitPayments, { method: tempSplitMethod, amount: tempSplitAmount }]);
    setTempSplitAmount(0);
  };

  const removeSplitPayment = (index: number) => {
    setSplitPayments(splitPayments.filter((_, i) => i !== index));
  };

  const splitTotal = splitPayments.reduce((sum, p) => sum + p.amount, 0);
  const splitRemaining = total - splitTotal;

  return (
    <Stack gap="md" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Cart Items */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <Text fw={700} size="sm" mb={10}>{uiText('ui.Cart_Items')}{items.length})
        </Text>

        {items.length === 0 ? (
          <Center py="xl" style={{ color: '#8993a4' }}>
            <Text size="sm">{uiText('pos.cart.empty')}</Text>
          </Center>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
            {items.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: 10,
                  background: '#f4f5f7',
                  border: '1px solid #dfe1e6',
                  borderRadius: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div style={{ flex: 1 }}>
                  <Text fw={600} size="sm">
                    {item.description}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {item.quantity}{' ' + uiText('ui.transaction_s')}</Text>
                </div>
                <div style={{ textAlign: 'right', marginRight: 12 }}>
                  <Text fw={700} size="sm">
                    {stationCurrency.symbol} {item.amount.toFixed(2)}
                  </Text>
                  <Badge size="xs" color="blue">
                    {item.status}
                  </Badge>
                </div>
                <Button
                  variant="subtle"
                  color="red"
                  size="xs"
                  onClick={() => onRemoveItem?.(item.id)}
                  disabled={isProcessing}
                >
                  <IconTrash size={14} />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Totals */}
      <div style={{ borderTop: '1px solid #dfe1e6', paddingTop: 12 }}>
        <Group justify="space-between" mb={4}>
          <Text size="sm" c="dimmed">{uiText('pos.cart.subtotal')}</Text>
          <Text fw={600} size="sm">
            {stationCurrency.symbol} {subtotal.toFixed(2)}
          </Text>
        </Group>
        <Group justify="space-between" mb={10}>
          <Text size="sm" c="dimmed">{uiText('ui.VAT')}</Text>
          <Text fw={600} size="sm">
            {stationCurrency.symbol} {vat.toFixed(2)}
          </Text>
        </Group>
        <Group justify="space-between" style={{ borderTop: '1px solid #dfe1e6', paddingTop: 8 }}>
          <Text fw={700} size="lg">{uiText('pos.cart.totalDue')}</Text>
          <Text fw={800} size="xl" color="#0052cc">
            {stationCurrency.symbol} {total.toFixed(2)}
          </Text>
        </Group>
      </div>

      {/* Payment Method Tabs */}
      {items.length > 0 && (
        <Tabs value={paymentMethod} onChange={(val) => setPaymentMethod(val as PaymentMethod)}>
          <Tabs.List>
            {PAYMENT_METHODS.map((method) => (
              <Tabs.Tab
                key={method.value}
                value={method.value}
                leftSection={<method.icon size={14} />}
              >
                {method.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>

          {/* Cash Tab */}
          <Tabs.Panel value="cash" pt="md">
            <Stack gap="sm">
              <Text size="sm" c="dimmed">{uiText('pos.cart.cashInfo')}</Text>
              <Text size="sm" fw={600}>{uiText('pos.cart.amountToCollect') + ' '}<span style={{ color: '#00875a', fontSize: 16 }}>{stationCurrency.symbol} {total.toFixed(2)}</span>
              </Text>
            </Stack>
          </Tabs.Panel>

          {/* Card Tab */}
          <Tabs.Panel value="card" pt="md">
            <Stack gap="sm">
              <TextInput
                label={uiText('pos.cart.cardRef')}
                placeholder={uiText('pos.cart.cardRefPlaceholder')}
                value={reference}
                onChange={(e) => setReference(e.currentTarget.value)}
              />
              <Text size="sm" fw={600}>{uiText('pos.cart.amountToCharge') + ' '}<span style={{ color: '#0052cc', fontSize: 16 }}>{stationCurrency.symbol} {total.toFixed(2)}</span>
              </Text>
            </Stack>
          </Tabs.Panel>

          {/* Mobile Money Tab */}
          <Tabs.Panel value="mobile_money" pt="md">
            <Stack gap="sm">
              <TextInput
                label={uiText('ui.Provider')} placeholder={uiText('ui.Airtel_Money_MTN_MoMo_or_other')} value={provider} onChange={e=>setProvider(e.currentTarget.value)}/>
              <TextInput
                label={uiText('pos.cart.mobileRef')}
                placeholder={uiText('pos.cart.mobileRefPlaceholder')}
                value={reference}
                onChange={(e) => setReference(e.currentTarget.value)}
              />
              <Text size="sm" fw={600}>{uiText('pos.cart.amountToCharge') + ' '}<span style={{ color: '#7950f2', fontSize: 16 }}>{stationCurrency.symbol} {total.toFixed(2)}</span>
              </Text>
            </Stack>
          </Tabs.Panel>

          {/* Split Payment Tab */}
          <Tabs.Panel value="split_payment" pt="md">
            <Stack gap="sm">
              <Text size="sm" c="dimmed">{uiText('pos.cart.splitInfo')}</Text>

              <Group grow>
                <Select
                  label={uiText('pos.cart.method')}
                  placeholder={uiText('ui.Select_method')}
                  value={tempSplitMethod}
                  onChange={(val) => setTempSplitMethod(val as PaymentMethod)}
                  data={PAYMENT_METHODS.filter((m) => m.value !== 'split_payment').map((m) => ({
                    value: m.value,
                    label: m.label,
                  }))}
                />
                <NumberInput
                  label={`Amount (${stationCurrency.symbol})`}
                  placeholder="0.00"
                  value={tempSplitAmount || ''}
                  onChange={(val) => setTempSplitAmount(typeof val === 'number' ? val : Number(val) || 0)}
                  min={0}
                  step={0.01}
                  decimalScale={2}
                />
              </Group>

              <Button onClick={addSplitPayment} size="sm" variant="light">{uiText('pos.cart.addToSplit')}</Button>

              {splitPayments.length > 0 && (
                <Stack gap="xs">
                  <Text size="sm" fw={600}>{uiText('pos.cart.payments')}</Text>
                  {splitPayments.map((payment, idx) => (
                    <Group key={idx} justify="space-between" style={{ padding: 8, background: '#f4f5f7', borderRadius: 4 }}>
                      <div>
                        <Text size="sm" fw={600}>
                          {PAYMENT_METHODS.find((m) => m.value === payment.method)?.label}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {stationCurrency.symbol} {payment.amount.toFixed(2)}
                        </Text>
                      </div>
                      <Button size="xs" variant="subtle" color="red" onClick={() => removeSplitPayment(idx)}>
                        <IconX size={14} />
                      </Button>
                    </Group>
                  ))}
                  <div style={{ padding: 8, background: '#deebff', borderRadius: 4, border: '1px solid #4c9aff' }}>
                    <Group justify="space-between">
                      <Text size="sm">
                        <strong>{uiText('pos.cart.totalCollected')}</strong> {stationCurrency.symbol} {splitTotal.toFixed(2)}
                      </Text>
                      <Text size="sm" fw={700} color={splitRemaining <= 0 ? '#00875a' : '#bf2600'}>{uiText('pos.cart.remaining') + ' '}{stationCurrency.symbol} {Math.max(0, splitRemaining).toFixed(2)}
                      </Text>
                    </Group>
                  </div>
                </Stack>
              )}
            </Stack>
          </Tabs.Panel>

          {/* Account Customer Tab */}
          <Tabs.Panel value="account_customer" pt="md">
            <Stack gap="sm">
              <TextInput
                label={uiText('pos.cart.accountId')}
                placeholder={uiText('pos.cart.accountIdPlaceholder')}
                value={accountCustomerId}
                onChange={(e) => setAccountCustomerId(e.currentTarget.value)}
              />
              <Text size="sm" fw={600}>{uiText('ui.Amount_to_charge_to_account') + ' '}<span style={{ color: '#0891b2', fontSize: 16 }}>{stationCurrency.symbol} {total.toFixed(2)}</span>
              </Text>
            </Stack>
          </Tabs.Panel>
        </Tabs>
      )}

      {/* Action Buttons */}
      {items.length > 0 && (
        <Group grow>
          <Button
            color="red"
            variant="light"
            leftSection={<IconX size={14} />}
            onClick={onCancelCart}
            disabled={isProcessing}
          >{uiText('pos.cart.cancelCart')}</Button>

          <Button
            color="green"
            variant="filled"
            leftSection={isProcessing ? undefined : <IconCheck size={14} />}
            onClick={handlePaymentComplete}
            disabled={
              isProcessing ||
              (paymentMethod === 'split_payment' && splitRemaining > 0.01) ||
              ((paymentMethod === 'card' || paymentMethod === 'mobile_money') && !reference) ||
              (paymentMethod === 'account_customer' && !accountCustomerId)
            }
            style={{ position: 'relative' }}
          >
            {isProcessing && <Loader size={14} style={{ marginRight: 8 }} />}{uiText('pos.cart.completeSale')}</Button>
        </Group>
      )}
    </Stack>
  );
}

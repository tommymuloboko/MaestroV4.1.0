import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
/**
 * Quick Clear Attendant Popup
 *
 * Two-panel workflow:
 *  1. LEFT  - Attendant summary cards (all attendants with pending sales)
 *  2. RIGHT - Detailed transaction table for the selected attendant
 *
 * Cashier can:
 *  - Add All to Cart (all pending for that attendant across every pump)
 *  - Add Selected    (tick individual rows first)
 *  - Proceed Payment (straight to checkout with everything added)
 */

import { useState, useMemo } from 'react';
import {
  Modal, Badge, Checkbox, Button, Group, Text, Stack,
  Loader, Center, Tooltip, ActionIcon,
} from '@mantine/core';
import {
  IconBolt, IconShoppingCart, IconShoppingCartPlus,
  IconCheck, IconX, IconPrinter, IconGasStation,
  IconUser, IconCurrencyDollar, IconDroplet,
} from '@tabler/icons-react';
import type {
  AttendantPendingSummary,
  QuickClearTransaction,
} from '../types/pumpsales';

// ─── Demo seed data ───────────────────────────────────────────────────────────
// In production replace with a React Query hook that hits:
//   GET /transactions?status=pending&group=attendant

const DEMO_ATTENDANTS: AttendantPendingSummary[] = [
  { attendantId: 'att-1', attendantName: 'John Banda',   pumpsUsed: [1, 2, 4], pendingTxCount: 8,  totalLitres: 245, totalAmount: 6860 },
  { attendantId: 'att-2', attendantName: 'Mary Phiri',   pumpsUsed: [3, 5],    pendingTxCount: 4,  totalLitres: 120, totalAmount: 3420 },
  { attendantId: 'att-3', attendantName: 'Kelvin Zulu',  pumpsUsed: [6],       pendingTxCount: 2,  totalLitres: 40,  totalAmount: 1100 },
  { attendantId: 'att-4', attendantName: 'Ruth Mwale',   pumpsUsed: [2, 3],    pendingTxCount: 3,  totalLitres: 87,  totalAmount: 2430 },
];

const DEMO_TRANSACTIONS: Record<string, QuickClearTransaction[]> = {
  'att-1': [
    { id: 'qt-1', pumpNo: 1, txNo: 'TX1001', product: 'Diesel', qtyLitres: 40, amount: 1120, time: '2026-05-05T08:12:00Z', status: 'Pending' },
    { id: 'qt-2', pumpNo: 2, txNo: 'TX1002', product: 'Petrol', qtyLitres: 25, amount: 700,  time: '2026-05-05T08:15:00Z', status: 'Pending' },
    { id: 'qt-3', pumpNo: 4, txNo: 'TX1003', product: 'Diesel', qtyLitres: 60, amount: 1680, time: '2026-05-05T08:20:00Z', status: 'Pending' },
    { id: 'qt-4', pumpNo: 1, txNo: 'TX1004', product: 'Diesel', qtyLitres: 35, amount: 980,  time: '2026-05-05T08:31:00Z', status: 'Pending' },
    { id: 'qt-5', pumpNo: 2, txNo: 'TX1005', product: 'Petrol', qtyLitres: 18, amount: 504,  time: '2026-05-05T08:45:00Z', status: 'Pending' },
    { id: 'qt-6', pumpNo: 4, txNo: 'TX1006', product: 'Diesel', qtyLitres: 67, amount: 1876, time: '2026-05-05T08:55:00Z', status: 'Pending' },
  ],
  'att-2': [
    { id: 'qt-7', pumpNo: 3, txNo: 'TX2001', product: 'Diesel', qtyLitres: 50, amount: 1400, time: '2026-05-05T09:00:00Z', status: 'Pending' },
    { id: 'qt-8', pumpNo: 5, txNo: 'TX2002', product: 'Diesel', qtyLitres: 70, amount: 1960, time: '2026-05-05T09:10:00Z', status: 'Pending' },
  ],
  'att-3': [
    { id: 'qt-9',  pumpNo: 6, txNo: 'TX3001', product: 'Petrol', qtyLitres: 20, amount: 560,  time: '2026-05-05T09:20:00Z', status: 'Pending' },
    { id: 'qt-10', pumpNo: 6, txNo: 'TX3002', product: 'Petrol', qtyLitres: 20, amount: 540,  time: '2026-05-05T09:30:00Z', status: 'Pending' },
  ],
  'att-4': [
    { id: 'qt-11', pumpNo: 2, txNo: 'TX4001', product: 'Petrol', qtyLitres: 30, amount: 840,  time: '2026-05-05T09:35:00Z', status: 'Pending' },
    { id: 'qt-12', pumpNo: 3, txNo: 'TX4002', product: 'Diesel', qtyLitres: 57, amount: 1590, time: '2026-05-05T09:40:00Z', status: 'Pending' },
  ],
};

const STATUS_COLOR: Record<string, string> = {
  Pending:        'yellow',
  'Added to Cart':'blue',
  Cleared:        'green',
};

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Left-panel attendant summary card */
function AttendantCard({
  summary,
  selected,
  onClick,
}: {
  summary: AttendantPendingSummary;
  selected: boolean;
  onClick: () => void;
}) {
  useUiLanguage();
  return (
    <button
      onClick={onClick}
      style={{
        display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer',
        background: selected ? '#deebff' : '#fff',
        border: `1px solid ${selected ? '#4c9aff' : '#dfe1e6'}`,
        borderLeft: `4px solid ${selected ? '#0052cc' : '#6554c0'}`,
        borderRadius: 6, padding: '12px 14px',
        transition: 'background 0.12s, border-color 0.12s',
        marginBottom: 8,
      }}
    >
      {/* Name row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          background: selected ? '#0052cc' : '#6554c0',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <IconUser size={16} color="#fff" />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#253858' }}>{summary.attendantName}</div>
          <div style={{ fontSize: 11, color: '#5e6c84' }}>
            {summary.pumpsUsed.length}{' ' + uiText('ui.pump')}{summary.pumpsUsed.length !== 1 ? 's' : ''}{' ' + uiText('ui.Pumps') + ' '}{summary.pumpsUsed.join(', ')}
          </div>
        </div>
        <Badge size="sm" color="yellow" ml="auto">{summary.pendingTxCount}{' ' + uiText('ui.pending')}</Badge>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <div style={{ background: '#f4f5f7', borderRadius: 4, padding: '6px 10px' }}>
          <div style={{ fontSize: 10, color: '#8993a4', marginBottom: 2 }}>{uiText('pos.quickClearPopup.totalLitres')}</div>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#253858' }}>
            {summary.totalLitres.toFixed(0)} L
          </div>
        </div>
        <div style={{ background: '#f4f5f7', borderRadius: 4, padding: '6px 10px' }}>
          <div style={{ fontSize: 10, color: '#8993a4', marginBottom: 2 }}>{uiText('reports.debtorsTransactions.totalAmount')}</div>
          <div style={{ fontWeight: 700, fontSize: 13, color: '#0052cc' }}>
            {stationCurrency.symbol} {summary.totalAmount.toLocaleString()}
          </div>
        </div>
      </div>
    </button>
  );
}

/** Right-panel transaction row */
function TxRow({
  tx,
  checked,
  onToggle,
}: {
  tx: QuickClearTransaction;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <tr
      style={{ cursor: 'pointer', borderBottom: '1px solid #f0f1f3' }}
      onClick={onToggle}
    >
      <td style={{ padding: '9px 10px', width: 36 }}>
        <Checkbox
          checked={checked}
          onChange={onToggle}
          onClick={e => e.stopPropagation()}
          size="sm"
        />
      </td>
      <td style={{ padding: '9px 8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <IconGasStation size={13} color="#5e6c84" />
          <span style={{ fontWeight: 700, fontSize: 12, color: '#253858' }}>P{tx.pumpNo}</span>
        </div>
      </td>
      <td style={{ padding: '9px 8px' }}>
        <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#5e6c84' }}>{tx.txNo}</span>
      </td>
      <td style={{ padding: '9px 8px' }}>
        <Badge
          size="xs"
          variant="light"
          color={tx.product === 'Diesel' ? 'yellow' : 'green'}
        >
          {tx.product}
        </Badge>
      </td>
      <td style={{ padding: '9px 8px', textAlign: 'right' }}>
        <span style={{ fontSize: 12, color: '#253858' }}>{tx.qtyLitres.toFixed(0)} L</span>
      </td>
      <td style={{ padding: '9px 8px', textAlign: 'right' }}>
        <span style={{ fontWeight: 700, fontSize: 12, color: '#253858' }}>{stationCurrency.symbol} {tx.amount.toLocaleString()}</span>
      </td>
      <td style={{ padding: '9px 8px', textAlign: 'right' }}>
        <span style={{ fontSize: 11, color: '#8993a4' }}>
          {new Date(tx.time).toLocaleTimeString('en-ZM', { hour: '2-digit', minute: '2-digit' })}
        </span>
      </td>
      <td style={{ padding: '9px 8px' }}>
        <Badge size="xs" color={STATUS_COLOR[tx.status] ?? 'gray'}>{tx.status}</Badge>
      </td>
    </tr>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
interface QuickClearAttendantPopupProps {
  opened: boolean;
  onClose: () => void;
  /** Called when cashier sends transactions to the cart */
  onAddToCart: (transactionIds: string[], description: string, totalAmount: number) => void;
}

export function QuickClearAttendantPopup({
  opened,
  onClose,
  onAddToCart,
}: QuickClearAttendantPopupProps) {
  useUiLanguage();
  const [selectedAttendantId, setSelectedAttendantId] = useState<string | null>(null);
  const [selectedTxIds, setSelectedTxIds] = useState<Set<string>>(new Set());
  const [isLoading] = useState(false); // swap to real query loading state

  // Derived data
  const attendants = DEMO_ATTENDANTS; // swap: usePendingAttendants()
  const activeTxns: QuickClearTransaction[] = useMemo(() => {
    if (!selectedAttendantId) return [];
    return DEMO_TRANSACTIONS[selectedAttendantId] ?? [];
  }, [selectedAttendantId]);

  const selectedAttendant = useMemo(
    () => attendants.find(a => a.attendantId === selectedAttendantId) ?? null,
    [attendants, selectedAttendantId],
  );

  const selectedTxns = useMemo(
    () => activeTxns.filter(t => selectedTxIds.has(t.id)),
    [activeTxns, selectedTxIds],
  );

  const allSelected =
    activeTxns.length > 0 && activeTxns.every(t => selectedTxIds.has(t.id));

  const selectedTotal  = useMemo(() => selectedTxns.reduce((s, t) => s + t.amount, 0),  [selectedTxns]);
  const selectedLitres = useMemo(() => selectedTxns.reduce((s, t) => s + t.qtyLitres, 0), [selectedTxns]);

  // Grand totals for selected attendant
  const attendantTotal  = useMemo(() => activeTxns.reduce((s, t) => s + t.amount, 0),  [activeTxns]);
  const attendantLitres = useMemo(() => activeTxns.reduce((s, t) => s + t.qtyLitres, 0), [activeTxns]);

  // Helpers
  const toggleTx = (id: string) => {
    setSelectedTxIds(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedTxIds(new Set());
    } else {
      setSelectedTxIds(new Set(activeTxns.map(t => t.id)));
    }
  };

  const handleAddSelected = () => {
    if (!selectedAttendant || selectedTxIds.size === 0) return;
    const ids = Array.from(selectedTxIds);
    onAddToCart(
      ids,
      `${selectedAttendant.attendantName} - ${ids.length} selected txn(s)`,
      selectedTotal,
    );
  };

  const handleAddAll = () => {
    if (!selectedAttendant || activeTxns.length === 0) return;
    const ids = activeTxns.map(t => t.id);
    onAddToCart(
      ids,
      `${selectedAttendant.attendantName} - All Pumps (${ids.length} txn)`,
      attendantTotal,
    );
  };

  const handleProceedPayment = () => {
    if (!selectedAttendant || activeTxns.length === 0) return;
    const ids = activeTxns.map(t => t.id);
    onAddToCart(
      ids,
      `${selectedAttendant.attendantName} - All Pumps`,
      attendantTotal,
    );
  };

  const handleClose = () => {
    setSelectedAttendantId(null);
    setSelectedTxIds(new Set());
    onClose();
  };

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      size="85vw"
      centered
      styles={{
        content: { maxHeight: '90vh', display: 'flex', flexDirection: 'column' },
        body:    { flex: 1, overflowY: 'auto', padding: 0 },
        header:  { borderBottom: '2px solid #dfe1e6', padding: '14px 20px' },
        title:   { fontWeight: 800, fontSize: 16 },
      }}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 6, background: '#6554c0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <IconBolt size={16} color="#fff" />
          </div>{uiText('pos.quickClear')}</div>
      }
    >
      <div style={{ display: 'flex', height: '70vh', minHeight: 420 }}>

        {/* ── LEFT PANEL: attendant list ── */}
        <div style={{
          width: 320, flexShrink: 0,
          borderRight: '1px solid #dfe1e6',
          overflowY: 'auto',
          padding: 16,
          background: '#f8f9fa',
        }}>
          <Text fw={700} size="sm" mb={4} style={{ color: '#253858' }}>{uiText('pos.quickClearPopup.attendantsWithSales')}</Text>
          <Text size="xs" c="dimmed" mb={14}>
            {attendants.length}{' ' + uiText('ui.attendant')}{attendants.length !== 1 ? 's' : ''}{' ' + uiText('ui.click_to_view_details')}</Text>

          {isLoading && (
            <Center py="xl"><Loader size="sm" /></Center>
          )}

          {!isLoading && attendants.length === 0 && (
            <Center py="xl">
              <Stack align="center" gap={6}>
                <IconCheck size={32} color="#00875a" />
                <Text size="sm" c="dimmed">{uiText('pos.quickClearPopup.allCleared')}</Text>
              </Stack>
            </Center>
          )}

          {!isLoading && attendants.map(a => (
            <AttendantCard
              key={a.attendantId}
              summary={a}
              selected={a.attendantId === selectedAttendantId}
              onClick={() => {
                setSelectedAttendantId(a.attendantId);
                setSelectedTxIds(new Set());
              }}
            />
          ))}
        </div>

        {/* ── RIGHT PANEL: transaction detail ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

          {/* Right header */}
          {selectedAttendant ? (
            <>
              {/* Attendant stats bar */}
              <div style={{
                padding: '12px 20px',
                borderBottom: '1px solid #dfe1e6',
                background: '#fff',
                display: 'flex',
                gap: 24,
                alignItems: 'center',
                flexWrap: 'wrap',
              }}>
                <div>
                  <Text fw={800} size="md" style={{ color: '#253858' }}>{selectedAttendant.attendantName}</Text>
                  <Text size="xs" c="dimmed">{uiText('ui.Pumps_2') + ' '}{selectedAttendant.pumpsUsed.join(', ')}
                  </Text>
                </div>

                <div style={{ display: 'flex', gap: 16, marginLeft: 'auto' }}>
                  {/* Litres stat */}
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, color: '#8993a4', marginBottom: 1 }}>{uiText('pos.quickClearPopup.totalLitres')}</div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#253858', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <IconDroplet size={13} color="#0052cc" />
                      {attendantLitres.toFixed(0)} L
                    </div>
                  </div>
                  {/* Amount stat */}
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, color: '#8993a4', marginBottom: 1 }}>{uiText('reports.debtorsTransactions.totalAmount')}</div>
                    <div style={{ fontWeight: 800, fontSize: 18, color: '#0052cc', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <IconCurrencyDollar size={15} color="#0052cc" />
                      {stationCurrency.symbol} {attendantTotal.toLocaleString()}
                    </div>
                  </div>
                  {/* Txn count */}
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, color: '#8993a4', marginBottom: 1 }}>{uiText('nav.transactions')}</div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: '#253858' }}>{activeTxns.length}</div>
                  </div>
                </div>
              </div>

              {/* Transaction table */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '0 4px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#f4f5f7', position: 'sticky', top: 0, zIndex: 1 }}>
                      <th style={{ padding: '9px 10px', width: 36 }}>
                        <Checkbox
                          checked={allSelected}
                          indeterminate={selectedTxIds.size > 0 && !allSelected}
                          onChange={toggleAll}
                          size="sm"
                        />
                      </th>
                      <th style={{ padding: '9px 8px', textAlign: 'left', color: '#5e6c84', fontWeight: 600 }}>{uiText('common.pump')}</th>
                      <th style={{ padding: '9px 8px', textAlign: 'left', color: '#5e6c84', fontWeight: 600 }}>{uiText('pos.pumpSales.colTxNo')}</th>
                      <th style={{ padding: '9px 8px', textAlign: 'left', color: '#5e6c84', fontWeight: 600 }}>{uiText('common.product')}</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right', color: '#5e6c84', fontWeight: 600 }}>{uiText('pos.pumpSales.colQty')}</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right', color: '#5e6c84', fontWeight: 600 }}>{uiText('common.amount')}</th>
                      <th style={{ padding: '9px 8px', textAlign: 'right', color: '#5e6c84', fontWeight: 600 }}>{uiText('common.time')}</th>
                      <th style={{ padding: '9px 8px', textAlign: 'left',  color: '#5e6c84', fontWeight: 600 }}>{uiText('settings.attendantsPanel.colStatus')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeTxns.map(tx => (
                      <TxRow
                        key={tx.id}
                        tx={tx}
                        checked={selectedTxIds.has(tx.id)}
                        onToggle={() => toggleTx(tx.id)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Selection summary bar */}
              {selectedTxIds.size > 0 && (
                <div style={{
                  padding: '8px 20px',
                  background: '#deebff',
                  borderTop: '1px solid #4c9aff',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 20,
                  fontSize: 12,
                }}>
                  <span style={{ color: '#0052cc', fontWeight: 700 }}>
                    {selectedTxIds.size}{' ' + uiText('pos.quickClearPopup.selected')}</span>
                  <span style={{ color: '#253858' }}>
                    {selectedLitres.toFixed(0)} L &nbsp;·&nbsp; <strong>{stationCurrency.symbol} {selectedTotal.toLocaleString()}</strong>
                  </span>
                </div>
              )}

              {/* Action buttons */}
              <div style={{ padding: '12px 20px', borderTop: '2px solid #dfe1e6', background: '#fff' }}>
                <Group justify="space-between">
                  {/* Left: secondary actions */}
                  <Group gap={8}>
                    <Tooltip label={uiText('ui.Add_selected_transactions_to_cart')}>
                      <Button
                        variant="light"
                        size="sm"
                        leftSection={<IconShoppingCartPlus size={14} />}
                        onClick={handleAddSelected}
                        disabled={selectedTxIds.size === 0}
                      >{uiText('ui.Add_Selected')}{selectedTxIds.size})
                      </Button>
                    </Tooltip>

                    <Tooltip label={uiText('ui.Add_all_attendant_transactions_to_cart')}>
                      <Button
                        variant="light"
                        color="indigo"
                        size="sm"
                        leftSection={<IconShoppingCart size={14} />}
                        onClick={handleAddAll}
                        disabled={activeTxns.length === 0}
                      >{uiText('pos.quickClearPopup.addAll')}</Button>
                    </Tooltip>

                    <Tooltip label={uiText('pos.quickClearPopup.printSlip')}>
                      <ActionIcon variant="default" size="lg">
                        <IconPrinter size={16} />
                      </ActionIcon>
                    </Tooltip>
                  </Group>

                  {/* Right: proceed */}
                  <Group gap={8}>
                    <Button
                      variant="default"
                      size="sm"
                      leftSection={<IconX size={14} />}
                      onClick={handleClose}
                    >{uiText('common.cancel')}</Button>
                    <Button
                      variant="filled"
                      color="green"
                      size="sm"
                      leftSection={<IconCheck size={14} />}
                      onClick={handleProceedPayment}
                      disabled={activeTxns.length === 0}
                    >{uiText('ui.Proceed_Payment') + ' '}{stationCurrency.symbol} {attendantTotal.toLocaleString()}
                    </Button>
                  </Group>
                </Group>
              </div>
            </>
          ) : (
            /* Empty-state: no attendant selected */
            <Center style={{ flex: 1 }}>
              <Stack align="center" gap={12}>
                <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#f4f5f7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconUser size={28} color="#8993a4" />
                </div>
                <Text fw={600} size="sm" c="dimmed">{uiText('ui.Select_an_attendant_on_the_left')}</Text>
                <Text size="xs" c="dimmed">{uiText('ui.Their_pending_transactions_will_appear_here')}</Text>
              </Stack>
            </Center>
          )}
        </div>
      </div>
    </Modal>
  );
}

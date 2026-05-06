/**
 * Pump Sales Pop-up Modal
 * Shows all uncleared attendant transactions for a selected pump
 */

import { useState, useMemo } from 'react';
import { Modal, Select, Button, Group, Badge, Table, Text, Stack, Checkbox, Center, Loader, ActionIcon, CopyButton, Tooltip } from '@mantine/core';
import {
  IconX, IconCheck, IconShoppingCart, IconFilter,
  IconPlus, IconUsers, IconCopy, IconCheck as IconCheckmark,
} from '@tabler/icons-react';
import { usePumpSalesTransactions } from '../api/pumpsales.api';
import type { PumpSalesTransaction } from '../types/pumpsales';

interface PumpSalesPopupProps {
  /** Pump ID to fetch transactions for */
  pumpId: number | null;
  /** Is popup open */
  opened: boolean;
  /** Close handler */
  onClose: () => void;
  /** Called when "Add Selected" clicked – returns selected transaction IDs */
  onAddSelected?: (transactionIds: string[], description: string) => void;
  /** Called when "Add Attendant Sales" clicked */
  onAddAttendantSales?: (transactionIds: string[], attendantName: string) => void;
  /** Called when "Add All Pump Sales" clicked */
  onAddAllSales?: (transactionIds: string[]) => void;
}

const STATUS_COLORS: Record<string, string> = {
  Pending: 'yellow',
  'Added to Cart': 'blue',
  Cleared: 'green',
};

export function PumpSalesPopup({
  pumpId,
  opened,
  onClose,
  onAddSelected,
  onAddAttendantSales,
  onAddAllSales,
}: PumpSalesPopupProps) {
  const { data: transactions = [], isLoading, isError } = usePumpSalesTransactions(pumpId, opened);

  // Filter state
  const [selectedAttendant, setSelectedAttendant] = useState<string | null>(null);
  const [selectedTransactionIds, setSelectedTransactionIds] = useState<Set<string>>(new Set());

  // Get unique attendants for filter
  const attendantOptions = useMemo(() => {
    const attendants = new Map<string, string>();
    transactions.forEach((tx) => {
      attendants.set(tx.attendantId, tx.attendantName);
    });
    return Array.from(attendants.entries()).map(([id, name]) => ({
      value: id,
      label: name,
    }));
  }, [transactions]);

  // Filter transactions by selected attendant
  const filteredTransactions = useMemo(() => {
    if (!selectedAttendant) return transactions;
    return transactions.filter((tx) => tx.attendantId === selectedAttendant);
  }, [transactions, selectedAttendant]);

  // Calculate totals
  const selectedTransactions = useMemo(
    () => filteredTransactions.filter((tx) => selectedTransactionIds.has(tx.id)),
    [filteredTransactions, selectedTransactionIds]
  );

  const selectedAmount = useMemo(
    () => selectedTransactions.reduce((sum, tx) => sum + tx.amount, 0),
    [selectedTransactions]
  );

  const totalAmount = useMemo(() => transactions.reduce((sum, tx) => sum + tx.amount, 0), [transactions]);

  const attendantTotal = useMemo(
    () =>
      selectedAttendant
        ? transactions
            .filter((tx) => tx.attendantId === selectedAttendant)
            .reduce((sum, tx) => sum + tx.amount, 0)
        : 0,
    [transactions, selectedAttendant]
  );

  // Toggle transaction selection
  const toggleTransaction = (txId: string) => {
    const newSelected = new Set(selectedTransactionIds);
    if (newSelected.has(txId)) {
      newSelected.delete(txId);
    } else {
      newSelected.add(txId);
    }
    setSelectedTransactionIds(newSelected);
  };

  // Select/deselect all filtered transactions
  const toggleAllFiltered = () => {
    const allFiltered = new Set(filteredTransactions.map((tx) => tx.id));
    const newSelected = new Set(selectedTransactionIds);

    // If all are selected, deselect all; otherwise, select all
    if (
      filteredTransactions.every((tx) => newSelected.has(tx.id))
    ) {
      filteredTransactions.forEach((tx) => newSelected.delete(tx.id));
    } else {
      filteredTransactions.forEach((tx) => newSelected.add(tx.id));
    }

    setSelectedTransactionIds(newSelected);
  };

  const handleAddSelected = () => {
    const ids = Array.from(selectedTransactionIds);
    const description = `${ids.length} transaction(s)`;
    onAddSelected?.(ids, description);
    onClose();
  };

  const handleAddAttendantSales = () => {
    if (!selectedAttendant) return;
    const ids = filteredTransactions.map((tx) => tx.id);
    const attendantName =
      attendantOptions.find((a) => a.value === selectedAttendant)?.label || 'Unknown';
    onAddAttendantSales?.(ids, attendantName);
    onClose();
  };

  const handleAddAllSales = () => {
    const ids = transactions.map((tx) => tx.id);
    onAddAllSales?.(ids);
    onClose();
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={`Pump ${pumpId} — Attendant Sales`}
      size="lg"
      centered
      styles={{
        title: { fontWeight: 700, fontSize: 16 },
        header: { borderBottom: '1px solid #dfe1e6' },
      }}
    >
      <Stack gap="md">
        {/* Filter Section */}
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <Select
            label="Filter by Attendant"
            placeholder="Show all attendants"
            searchable
            clearable
            value={selectedAttendant}
            onChange={setSelectedAttendant}
            data={attendantOptions}
            icon={<IconFilter size={14} />}
            style={{ flex: 1 }}
          />
          {selectedAttendant && (
            <Text size="sm" c="dimmed">
              Total: <strong>K {attendantTotal.toFixed(2)}</strong>
            </Text>
          )}
        </div>

        {/* Loading state */}
        {isLoading && (
          <Center py="xl">
            <Loader />
          </Center>
        )}

        {/* Error state */}
        {isError && (
          <div style={{ padding: 12, background: '#ffebe6', border: '1px solid #ffbdad', borderRadius: 6, color: '#bf2600' }}>
            <Text size="sm" fw={600}>
              Error loading transactions
            </Text>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !isError && filteredTransactions.length === 0 && (
          <Center py="xl">
            <Text c="dimmed" size="sm">
              No pending transactions
            </Text>
          </Center>
        )}

        {/* Transactions Table */}
        {!isLoading && !isError && filteredTransactions.length > 0 && (
          <>
            <div style={{ overflowX: 'auto' }}>
              <Table striped highlightOnHover size="sm">
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th style={{ width: 40 }}>
                      <Checkbox
                        checked={filteredTransactions.every((tx) =>
                          selectedTransactionIds.has(tx.id)
                        )}
                        indeterminate={
                          filteredTransactions.some((tx) => selectedTransactionIds.has(tx.id)) &&
                          !filteredTransactions.every((tx) => selectedTransactionIds.has(tx.id))
                        }
                        onChange={toggleAllFiltered}
                      />
                    </Table.Th>
                    <Table.Th>Attendant</Table.Th>
                    <Table.Th>Qty (L)</Table.Th>
                    <Table.Th>Amount</Table.Th>
                    <Table.Th>Tx No.</Table.Th>
                    <Table.Th>Product</Table.Th>
                    <Table.Th>Time</Table.Th>
                    <Table.Th>Status</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {filteredTransactions.map((tx) => (
                    <Table.Tr key={tx.id} style={{ cursor: 'pointer' }}>
                      <Table.Td onClick={() => toggleTransaction(tx.id)}>
                        <Checkbox
                          checked={selectedTransactionIds.has(tx.id)}
                          onChange={() => toggleTransaction(tx.id)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </Table.Td>
                      <Table.Td>
                        <Text fw={600} size="sm">
                          {tx.attendantName}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Text size="sm">{tx.qtyLitres.toFixed(2)}</Text>
                      </Table.Td>
                      <Table.Td>
                        <Text fw={600} size="sm">
                          K {tx.amount.toFixed(2)}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Group gap={6}>
                          <Text size="sm" c="dimmed">
                            {tx.txNo}
                          </Text>
                          <Tooltip label="Copy transaction number">
                            <CopyButton value={tx.txNo}>
                              {({ copied, copy }) => (
                                <ActionIcon
                                  size="xs"
                                  color={copied ? 'teal' : 'gray'}
                                  variant="subtle"
                                  onClick={copy}
                                >
                                  {copied ? <IconCheckmark size={12} /> : <IconCopy size={12} />}
                                </ActionIcon>
                              )}
                            </CopyButton>
                          </Tooltip>
                        </Group>
                      </Table.Td>
                      <Table.Td>
                        <Badge size="sm" variant="light">
                          {tx.product}
                        </Badge>
                      </Table.Td>
                      <Table.Td>
                        <Text size="xs" c="dimmed">
                          {new Date(tx.time).toLocaleTimeString('en-ZM', { hour: '2-digit', minute: '2-digit' })}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge size="sm" color={STATUS_COLORS[tx.status] || 'gray'}>
                          {tx.status}
                        </Badge>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </div>

            {/* Selection Summary */}
            {selectedTransactionIds.size > 0 && (
              <div
                style={{
                  padding: 12,
                  background: '#deebff',
                  border: '1px solid #4c9aff',
                  borderRadius: 6,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Text size="sm" fw={600}>
                  {selectedTransactionIds.size} selected • K {selectedAmount.toFixed(2)}
                </Text>
              </div>
            )}

            {/* Total Summary */}
            <div
              style={{
                padding: 12,
                background: '#f4f5f7',
                border: '1px solid #dfe1e6',
                borderRadius: 6,
              }}
            >
              <Text size="sm" c="dimmed" mb={4}>
                Pending on Pump {pumpId}: <strong>K {totalAmount.toFixed(2)}</strong> ({transactions.length} transactions)
              </Text>
            </div>
          </>
        )}

        {/* Action Buttons */}
        <Group grow>
          <Button
            variant="light"
            leftSection={<IconShoppingCart size={14} />}
            onClick={handleAddSelected}
            disabled={selectedTransactionIds.size === 0 || isLoading}
          >
            Add Selected
          </Button>

          <Button
            variant="light"
            leftSection={<IconUsers size={14} />}
            onClick={handleAddAttendantSales}
            disabled={!selectedAttendant || isLoading}
          >
            Add Attendant Sales
          </Button>

          <Button
            variant="filled"
            color="green"
            leftSection={<IconPlus size={14} />}
            onClick={handleAddAllSales}
            disabled={transactions.length === 0 || isLoading}
          >
            Add All Pump Sales
          </Button>

          <Button variant="default" leftSection={<IconX size={14} />} onClick={onClose}>
            Close
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

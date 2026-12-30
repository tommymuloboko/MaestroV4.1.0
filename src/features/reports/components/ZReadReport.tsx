import { uiText, useUiLanguage } from '@/lib/i18n';
import { useRef } from 'react';
import {
  Paper, Text, Group, Divider, Button, Stack, Badge, Box, SimpleGrid,
} from '@mantine/core';
import { IconPrinter, IconAlertTriangle, IconDroplet } from '@tabler/icons-react';
import { ReportSectionTitle } from './shared/ReportSectionTitle';

// ─── Static Z-Read Data ────────────────────────────────────────────────────────
// Shift 562 · TOMMY MULOBOKO · 08/05/2026 15:11 → 09/05/2026 07:32

const SHIFT = {
  number: 562,
  operator: 'Tommy',
  name: 'TOMMY MULOBOKO',
  startDate: '08/05/2026',
  startTime: '15:11',
  endDate: '09/05/2026',
  endTime: '07:32',
};

const TRANSACTIONS = [
  { label: 'Sales',        txQty: 100, amount: 8_799.00 },
  { label: 'Return',       txQty: 1,   amount: 200.00 },
  { label: 'Payout',       txQty: 0,   amount: 0.00 },
  { label: 'Receipts PMT', txQty: 1,   amount: 0.00 },
  { label: 'Account PMT',  txQty: 0,   amount: 0.00 },
];
const NET       = 45_200.00;
const NET_TAX   = 7_200.00;
const TAX_RATE  = 16;

const FUEL_ITEMS = [
  { item: 'DIESEL',     qty: '1,500.54', value: 34_200.00 },
  { item: 'UNLEADED',   qty: '1,000.20', value: 10_000.00 },
  { item: 'LUBRICANTS', qty: '10',       value:  1_000.00 },
];
const FUEL_TOTAL = { qty: '2,500.74', value: 45_200.00 };

const PUMP_ROWS = [1, 2, 3, 4, 5, 6].map((n) => ({
  pump:    `P ${n}`,
  opening: 100,
  closing: 200,
  theor:   100,
  actual:  100.89,
  diff:    0.89,
}));
const PUMP_TOTAL = { theor: 600, actual: 605.34, diff: 5.34 };

const CASHUP = [
  { label: 'Sales',           amount: 20_000.00 },
  { label: 'Float',           amount: 0.00 },
  { label: 'Card',            amount: 5_000.00 },
  { label: 'Mobile Money',    amount: 5_000.00 },
  { label: 'Account Sales',   amount: 5_000.00 },
  { label: 'Less Expenses',   amount: -2_000.00 },
  { label: 'Expected Cash',   amount: 3_000.00 },
];

const ATTENDANTS = [
  { name: 'TOMMY', txQty: 14, totalQty: '1,000.00', amount: 23_000.00 },
  { name: 'JERRY', txQty: 10, totalQty:   '600.00', amount: 16_000.00 },
  { name: 'DEBO',  txQty:  5, totalQty:   '200.00', amount: 13_000.00 },
];

const STOCK = [
  { item: 'DIESEL',      opening: '900.00',  closing: '500.00' },
  { item: 'UNLEADED',    opening: '1,000.00',closing: '500.00' },
  { item: 'XTREM OIL',   opening: '10',      closing: '5' },
  { item: 'PREM SAE 40', opening: '20',      closing: '6' },
];

const OFFLINE_SALES = [
  { pump: 'P 1', tx: 1, qty: 10 },
];

const TANK_ALARMS = [
  { tank: 'TANK 1', alarm: 'LOW STOCK' },
  { tank: 'TANK 2', alarm: 'HIGH WATER LEVEL' },
];

// ─── Helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number) {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ─── Sub-components ────────────────────────────────────────────────────────────

// ─── Main Report ───────────────────────────────────────────────────────────────

export function ZReadReport() {
  useUiLanguage();
  const printRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    const content = printRef.current;
    if (!content) return;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>Z-Read Report - Shift ${SHIFT.number}</title>
          <style>
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { font-family: 'Courier New', monospace; font-size: 11px; padding: 16px; color: #000; }
            h1 { font-size: 15px; font-weight: 700; text-align: center; }
            h2 { font-size: 11px; font-weight: 700; text-transform: uppercase; margin: 10px 0 4px;
                 border-bottom: 1px solid #000; padding-bottom: 2px; letter-spacing: 0.5px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 6px; }
            th, td { padding: 2px 4px; font-size: 10px; }
            th { font-weight: 700; border-bottom: 1px solid #000; }
            .right { text-align: right; }
            .bold  { font-weight: 700; }
            .divider { border-top: 1px dashed #000; margin: 6px 0; }
            .badge-warn { display:inline-block; padding: 1px 4px; border: 1px solid #000;
                          border-radius: 2px; font-size: 10px; margin-left: 8px; }
            .header-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 8px; }
            .kpi-grid { display: grid; grid-template-columns: repeat(3,1fr); gap: 4px; margin-bottom: 8px; }
            .kpi-box { border: 1px solid #ccc; padding: 4px; text-align: center; }
            .kpi-val { font-size: 12px; font-weight: 700; }
          </style>
        </head>
        <body>${content.innerHTML}</body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
    win.close();
  };

  return (
    <Stack gap="md">
      {/* Print button (hidden on actual print) */}
      <Group justify="flex-end" className="no-print">
        <Button
          leftSection={<IconPrinter size={16} />}
          variant="light"
          color="green"
          onClick={handlePrint}
        >{uiText('reports.zRead.printZRead')}</Button>
      </Group>

      {/* ── Printable body ── */}
      <div ref={printRef}>
        {/* ── Header ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <Text fw={800} size="lg" ta="center" tt="uppercase" mb={4}>{uiText('reports.zReadFull.reportTitle')}{SHIFT.number}
          </Text>
          <Text size="xs" ta="center" c="dimmed" mb="sm">{uiText('reports.zRead.generated') + ' '}{new Date().toLocaleString()}
          </Text>
          <Divider mb="sm" />
          <SimpleGrid cols={3} spacing="xs">
            <Box>
              <Text size="xs" c="dimmed">{uiText('reports.zReadFull.operator')}</Text>
              <Text fw={600} size="sm">{SHIFT.operator}</Text>
            </Box>
            <Box>
              <Text size="xs" c="dimmed">{uiText('reports.zReadFull.attendantName')}</Text>
              <Text fw={600} size="sm">{SHIFT.name}</Text>
            </Box>
            <Box>
              <Text size="xs" c="dimmed">{uiText('banking.colShift')}</Text>
              <Text fw={600} size="sm">{SHIFT.number}</Text>
            </Box>
            <Box>
              <Text size="xs" c="dimmed">{uiText('shifts.start')}</Text>
              <Text fw={600} size="sm">{SHIFT.startDate} {SHIFT.startTime}</Text>
            </Box>
            <Box>
              <Text size="xs" c="dimmed">{uiText('shifts.end')}</Text>
              <Text fw={600} size="sm">{SHIFT.endDate} {SHIFT.endTime}</Text>
            </Box>
          </SimpleGrid>
        </Paper>

        {/* ── Transactions Summary ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.txSummary')}</ReportSectionTitle>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--mantine-color-default-border)' }}>
                <th style={{ textAlign: 'left', padding: '4px 8px', fontSize: 11 }}>{uiText('common.type')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.colNoOfTx')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('common.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {TRANSACTIONS.map((t) => (
                <tr key={t.label} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                  <td style={{ padding: '4px 8px', fontSize: 12 }}>{t.label}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{t.txQty}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{fmt(t.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-green-light)' }}>
                <td colSpan={2} style={{ padding: '6px 8px', fontWeight: 700, fontSize: 13 }}>{uiText('reports.zReadFull.net')}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700, fontSize: 13 }}>{fmt(NET)}</td>
              </tr>
              <tr style={{ background: 'var(--mantine-color-blue-light)' }}>
                <td colSpan={2} style={{ padding: '4px 8px', fontWeight: 600, fontSize: 12 }}>{uiText('reports.zReadFull.netTax') + ' '}<Text span size="xs" c="dimmed">@ {TAX_RATE}%</Text>
                </td>
                <td style={{ padding: '4px 8px', textAlign: 'right', fontWeight: 600, fontSize: 12 }}>{fmt(NET_TAX)}</td>
              </tr>
            </tfoot>
          </table>
        </Paper>

        {/* ── Item Sales ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.itemSales')}</ReportSectionTitle>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--mantine-color-default-border)' }}>
                <th style={{ textAlign: 'left', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.colItem')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.colSalesQty')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.colValue')}</th>
              </tr>
            </thead>
            <tbody>
              {FUEL_ITEMS.map((fi) => (
                <tr key={fi.item} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                  <td style={{ padding: '4px 8px', fontSize: 12 }}>{fi.item}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{fi.qty}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{fmt(fi.value)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-green-light)' }}>
                <td style={{ padding: '6px 8px', fontWeight: 700 }}>{uiText('pos.invoices.invoiceTotal')}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>{FUEL_TOTAL.qty}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>{fmt(FUEL_TOTAL.value)}</td>
              </tr>
            </tfoot>
          </table>
        </Paper>

        {/* ── Pump Sales Totalizer ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.pumpTotalizer')}</ReportSectionTitle>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--mantine-color-default-border)' }}>
                {['Pump #', 'Opening', 'Closing', 'Theoretical', 'Actual Pumped', 'Diff'].map((h) => (
                  <th key={h} style={{ textAlign: h === 'Pump #' ? 'left' : 'right', padding: '4px 8px', fontSize: 11 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PUMP_ROWS.map((p) => (
                <tr key={p.pump} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                  <td style={{ padding: '4px 8px', fontWeight: 600, fontSize: 12 }}>{p.pump}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{p.opening.toFixed(2)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{p.closing.toFixed(2)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{p.theor.toFixed(2)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{p.actual.toFixed(2)}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12, color: p.diff > 0 ? 'var(--mantine-color-orange-6)' : 'inherit' }}>
                    {p.diff > 0 ? `+${p.diff.toFixed(2)}` : p.diff.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-green-light)' }}>
                <td colSpan={3} style={{ padding: '6px 8px', fontWeight: 700 }}>{uiText('pos.invoices.invoiceTotal')}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>{PUMP_TOTAL.theor.toFixed(2)}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>{PUMP_TOTAL.actual.toFixed(2)}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--mantine-color-orange-6)' }}>
                  +{PUMP_TOTAL.diff.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </Paper>

        {/* ── Cash Up ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.cashUp')}</ReportSectionTitle>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {CASHUP.map((c, i) => {
                const isExpense  = c.label === 'Less Expenses';
                const isExpected = c.label === 'Expected Cash';
                return (
                  <tr
                    key={c.label}
                    style={{
                      borderBottom: '1px solid var(--mantine-color-default-border)',
                      background: isExpected ? 'var(--mantine-color-green-light)' : undefined,
                      borderTop: i === CASHUP.length - 1 ? '2px solid var(--mantine-color-default-border)' : undefined,
                    }}
                  >
                    <td style={{ padding: '4px 8px', fontSize: 12, fontWeight: isExpected ? 700 : 400 }}>{c.label}</td>
                    <td style={{
                      padding: '4px 8px', textAlign: 'right', fontSize: 12,
                      fontWeight: isExpected ? 700 : 400,
                      color: isExpense ? 'var(--mantine-color-red-6)' : undefined,
                    }}>
                      {isExpense ? `(${fmt(Math.abs(c.amount))})` : fmt(c.amount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Paper>

        {/* ── Attendants Performance ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.attendantsPerformance')}</ReportSectionTitle>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--mantine-color-default-border)' }}>
                {['Name', 'TX Qty', 'Total Qty', 'Amount'].map((h) => (
                  <th key={h} style={{ textAlign: h === 'Name' ? 'left' : 'right', padding: '4px 8px', fontSize: 11 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ATTENDANTS.map((a) => (
                <tr key={a.name} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                  <td style={{ padding: '4px 8px', fontWeight: 600, fontSize: 12 }}>{a.name}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{a.txQty}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{a.totalQty}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{fmt(a.amount)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid var(--mantine-color-default-border)', background: 'var(--mantine-color-green-light)' }}>
                <td style={{ padding: '6px 8px', fontWeight: 700 }}>{uiText('pos.invoices.invoiceTotal')}</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>
                  {ATTENDANTS.reduce((s, a) => s + a.txQty, 0)}
                </td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>-</td>
                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>
                  {fmt(ATTENDANTS.reduce((s, a) => s + a.amount, 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        </Paper>

        {/* ── Stock Audit ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.stockAudit')}</ReportSectionTitle>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--mantine-color-default-border)' }}>
                <th style={{ textAlign: 'left', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.colItem')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.openingStock')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.closingStock')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('reports.zReadFull.consumed')}</th>
              </tr>
            </thead>
            <tbody>
              {STOCK.map((s) => {
                const open  = parseFloat(s.opening.replace(/,/g, ''));
                const close = parseFloat(s.closing.replace(/,/g, ''));
                const consumed = open - close;
                return (
                  <tr key={s.item} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                    <td style={{ padding: '4px 8px', fontWeight: 600, fontSize: 12 }}>{s.item}</td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{s.opening}</td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{s.closing}</td>
                    <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{consumed.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Paper>

        {/* ── Exception Report ── */}
        <Paper withBorder p="md" radius="md" mb="md">
          <ReportSectionTitle>{uiText('reports.zReadFull.exceptionReport')}</ReportSectionTitle>

          {/* Offline Sales */}
          <Text fw={600} size="sm" mb={6} mt={4}>{uiText('nav.offlineSales')}</Text>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--mantine-color-default-border)' }}>
                <th style={{ textAlign: 'left', padding: '4px 8px', fontSize: 11 }}>{uiText('common.pump')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('ui.TX')}</th>
                <th style={{ textAlign: 'right', padding: '4px 8px', fontSize: 11 }}>{uiText('ui.Qty')}</th>
              </tr>
            </thead>
            <tbody>
              {OFFLINE_SALES.map((o) => (
                <tr key={o.pump} style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}>
                  <td style={{ padding: '4px 8px', fontSize: 12 }}>{o.pump}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{o.tx}</td>
                  <td style={{ padding: '4px 8px', textAlign: 'right', fontSize: 12 }}>{o.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Tank Alarms */}
          <Text fw={600} size="sm" mb={6}>{uiText('reports.zReadFull.tankAlarms')}</Text>
          <Stack gap={6}>
            {TANK_ALARMS.map((ta) => (
              <Group key={ta.tank} gap="sm">
                <IconDroplet size={14} style={{ color: 'var(--mantine-color-blue-6)' }} />
                <Text size="sm" fw={600}>{ta.tank}</Text>
                <Badge
                  color={ta.alarm.includes('LOW') ? 'orange' : 'red'}
                  variant="light"
                  leftSection={<IconAlertTriangle size={10} />}
                  size="sm"
                >
                  {ta.alarm}
                </Badge>
              </Group>
            ))}
          </Stack>
        </Paper>
      </div>
    </Stack>
  );
}

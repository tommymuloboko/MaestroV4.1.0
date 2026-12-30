import { uiText, useUiLanguage } from '@/lib/i18n';
import { Accordion, Text, Stack, Group, Button, Badge, List, ThemeIcon, Box } from '@mantine/core';
import {
  IconLayoutDashboard,
  IconActivity,
  IconClock,
  IconRocket,
  IconUserPlus,
  IconUsers,
  IconGasStation,
  IconReportAnalytics,
  IconBriefcase,
  IconShieldCheck,
  IconSettings,
  IconPrinter,
  IconPoint,
} from '@tabler/icons-react';
import { usePrint } from '@/hooks/usePrint';
import { Link } from 'react-router-dom';
import { paths } from '@/routes/paths';

// ─── Print HTML generator ─────────────────────────────────────

function buildGuideHtml(data: GuideSection[]): string {
  const PAGE_STYLE = `
    @page { size: A4; margin: 18mm 15mm 22mm; }
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 10.5pt;
      color: #1a1a1a;
      line-height: 1.65;
      background: #fff;
    }

    /* ── Cover page ── */
    .cover {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 90vh;
      text-align: center;
      page-break-after: always;
    }
    .cover-badge {
      display: inline-block;
      background: #16a34a;
      color: #fff;
      font-size: 9pt;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
      padding: 4px 14px;
      border-radius: 999px;
      margin-bottom: 20px;
    }
    .cover h1 { font-size: 34pt; font-weight: 800; color: #111; letter-spacing: -1px; }
    .cover h2 { font-size: 18pt; font-weight: 400; color: #374151; margin-top: 6px; }
    .cover-divider {
      width: 56px; height: 4px;
      background: #16a34a;
      border-radius: 2px;
      margin: 22px auto;
    }
    .cover-meta { font-size: 9.5pt; color: #9ca3af; margin-top: 8px; }

    /* ── Table of contents ── */
    .toc { page-break-after: always; padding-top: 4px; }
    .toc h2 { font-size: 18pt; font-weight: 700; color: #111; margin-bottom: 18px; }
    .toc-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 7px 0;
      border-bottom: 1px dotted #e5e7eb;
      font-size: 10pt;
    }
    .toc-row:last-child { border-bottom: none; }
    .toc-num { font-weight: 700; color: #16a34a; margin-right: 10px; }
    .toc-label { flex: 1; color: #1a1a1a; }
    .toc-dots { flex: 1; border-bottom: 1px dotted #d1d5db; margin: 0 8px; position: relative; top: -3px; }

    /* ── Section pages ── */
    .section { page-break-before: always; }
    .section-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #f0fdf4;
      border-left: 5px solid #16a34a;
      border-radius: 0 6px 6px 0;
      margin-bottom: 16px;
    }
    .section-num {
      min-width: 30px; height: 30px;
      border-radius: 50%;
      background: #16a34a;
      color: #fff;
      font-size: 11pt;
      font-weight: 700;
      display: flex; align-items: center; justify-content: center;
      flex-shrink: 0;
    }
    .section-title { font-size: 15pt; font-weight: 700; color: #111; }
    .section-desc {
      font-size: 10pt;
      color: #4b5563;
      line-height: 1.7;
      margin-bottom: 16px;
      padding: 0 2px;
    }
    .steps-label {
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #6b7280;
      margin-bottom: 8px;
    }
    ol { padding-left: 22px; }
    ol li {
      font-size: 10pt;
      color: #1f2937;
      margin-bottom: 7px;
      line-height: 1.65;
    }
    ol li::marker { font-weight: 700; color: #16a34a; }

    /* ── Running page header/footer ── */
    .page-hf {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 8px;
      margin-bottom: 20px;
      border-bottom: 1.5px solid #16a34a;
    }
    .page-hf-left { font-size: 8.5pt; font-weight: 700; color: #16a34a; text-transform: uppercase; letter-spacing: 0.5px; }
    .page-hf-right { font-size: 8.5pt; color: #9ca3af; }

    @media print {
      .section { page-break-before: always; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `;

  const tocRows = data
    .map(
      (s, i) => `
      <div class="toc-row">
        <span class="toc-num">${i + 1}.</span>
        <span class="toc-label">${s.label}</span>
        <span class="toc-dots"></span>
      </div>`
    )
    .join('');

  const sections = data
    .map(
      (s, i) => `
      <div class="section">
        <div class="page-hf">
          <span class="page-hf-left">Maestro-Lite - User Guide</span>
          <span class="page-hf-right">Section ${i + 1} of ${data.length}</span>
        </div>
        <div class="section-header">
          <div class="section-num">${i + 1}</div>
          <div class="section-title">${s.label}</div>
        </div>
        <p class="section-desc">${s.description}</p>
        <div class="steps-label">Step-by-step</div>
        <ol>
          ${s.steps.map((step) => `<li>${step}</li>`).join('\n          ')}
        </ol>
      </div>`
    )
    .join('\n');

  const today = new Date().toLocaleDateString('en-ZA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Maestro-Lite User Guide</title>
  <style>${PAGE_STYLE}</style>
</head>
<body>

  <!-- Cover -->
  <div class="cover">
    <div class="cover-badge">Official Documentation</div>
    <h1>Maestro-Lite</h1>
    <h2>User Guide</h2>
    <div class="cover-divider"></div>
    <p class="cover-meta">Version 1.0.0 &nbsp;·&nbsp; ${today}</p>
    <p class="cover-meta" style="margin-top:4px">Fuel Station Back-Office Management System</p>
  </div>

  <!-- Table of Contents -->
  <div class="toc">
    <div class="page-hf">
      <span class="page-hf-left">Maestro-Lite - User Guide</span>
      <span class="page-hf-right">Table of Contents</span>
    </div>
    <h2>Table of Contents</h2>
    ${tocRows}
  </div>

  <!-- Sections -->
  ${sections}

</body>
</html>`;
}

interface GuideSection {
  value: string;
  label: string;
  badge?: string;
  icon: React.ElementType;
  color: string;
  description: string;
  steps: string[];
}

const sections: GuideSection[] = [
  {
    value: 'dashboard',
    label: 'Dashboard',
    icon: IconLayoutDashboard,
    color: 'blue',
    description:
      'The Dashboard is your starting point. It gives a real-time snapshot of station performance including today\'s sales, active shifts, tank alerts, and recent transactions.',
    steps: [
      'Open the app - the Dashboard loads automatically after login.',
      'Review the KPI cards at the top: Today\'s Revenue, Sales Count, Active Shifts, and Tank Alerts.',
      'Use the Quick Actions to navigate directly to Daily Reports, Monitoring, Station Shifts, or Reports.',
      'The Recent Unverified Transactions table shows shifts that still need manager verification.',
      'Charts update automatically as new transactions arrive via live data.',
    ],
  },
  {
    value: 'monitoring',
    label: 'Monitoring',
    icon: IconActivity,
    color: 'teal',
    description:
      'Monitoring provides a live overview of all pumps and tanks at the station. Use it to check fuel levels, pump status, and active transactions in real time.',
    steps: [
      'Click "Monitoring" in the sidebar to open the overview.',
      'The Overview tab shows all pumps and their current status (idle, fueling, offline).',
      'Click the "Pumps" tab to view each pump individually, including nozzle status and recent transactions.',
      'Click the "Tanks" tab to see current fuel levels, capacity, and alert thresholds.',
      'Click any pump to view its full transaction history.',
      'Click any tank to see historical level readings and trend charts.',
    ],
  },
  {
    value: 'shifts',
    label: 'Station Shifts',
    icon: IconClock,
    color: 'orange',
    description:
      'Station Shifts tracks every attendant shift at the station - from open through declaration, verification, and close. Use this to manage daily cash reconciliation.',
    steps: [
      'Navigate to "Shifts" in the sidebar.',
      'The list shows all shifts with their status: Open, Declared, Verified, or Disputed.',
      'Click a shift to view its full detail: pump readings, transactions, and declaration.',
      'Managers can verify a shift by reviewing transactions and confirming counted cash, card, and debtors totals.',
      'Disputed shifts are flagged for follow-up and can be reviewed at any time.',
      'Use the date filter to search shifts by date range.',
    ],
  },
  {
    value: 'advanced-shifts',
    label: 'Advanced Shifts',
    icon: IconRocket,
    color: 'violet',
    description:
      'Advanced Shifts provides a more detailed shift management view with deeper analytics and breakdown by fuel grade and payment type.',
    steps: [
      'Navigate to "Advanced Shifts" in the sidebar.',
      'Each shift card shows a full breakdown: petrol vs diesel, cash vs card vs debtors.',
      'Click a shift to drill into individual nozzle readings and transaction allocations.',
      'Use the verification panel to allocate unverified transactions to payment types.',
      'Managers approve or dispute directly from this screen.',
    ],
  },
  {
    value: 'attendants',
    label: 'Attendants',
    icon: IconUserPlus,
    color: 'green',
    description:
      'The Attendants screen manages all station staff. Each attendant is linked to an RFID tag used to start shifts and authorise transactions.',
    steps: [
      'Navigate to "Attendants" in the sidebar.',
      'The list shows all active attendants with their employee number and assigned tag.',
      'Click "Add Attendant" to register a new staff member - provide their name, employee ID, and PIN.',
      'To assign an RFID tag, go to Management → RFID Tags and link the tag to the attendant.',
      'Inactive attendants cannot start shifts - toggle their status from the attendant detail view.',
    ],
  },
  {
    value: 'debtors',
    label: 'Debtors',
    icon: IconUsers,
    color: 'red',
    description:
      'Debtors tracks customers with credit accounts at the station. Debtor transactions are recorded during shifts and reconciled against declarations.',
    steps: [
      'Navigate to "Debtors" in the sidebar.',
      'The list shows all registered debtors with outstanding balances.',
      'Click a debtor to view their full transaction history.',
      'Debtor amounts are declared by the attendant at shift close and verified by the manager.',
      'Use the Reports → Debtors Transactions report for a full date-range export.',
    ],
  },
  {
    value: 'forecourt',
    label: 'Forecourt',
    icon: IconGasStation,
    color: 'yellow',
    description:
      'Forecourt manages fuel prices, price scheduling, and unit configuration for all pumps.',
    steps: [
      'Navigate to "Forecourt" in the sidebar - it expands to show sub-sections.',
      '"Fuel Prices" shows the current live price per litre for each fuel grade.',
      '"Set Fuel Prices" lets managers update prices - changes take effect immediately.',
      '"Price Scheduler" allows prices to be scheduled in advance for a future date and time.',
      '"Unit Master" manages the pump and nozzle configuration for the station.',
    ],
  },
  {
    value: 'reports',
    label: 'Reports',
    icon: IconReportAnalytics,
    color: 'indigo',
    description:
      'Reports provides detailed financial and operational reports for the station. All reports can be filtered by date range and exported to CSV or printed.',
    steps: [
      'Navigate to "Reports" in the sidebar - it expands to show all report types.',
      'Select a report from the sidebar or from the segment control at the top.',
      '"Shift Summary" - totals by shift: sales, volume, variance, and status.',
      '"Daily Sales" - sales breakdown by payment type and attendant.',
      '"Attendant Performance" - individual attendant stats across a date range.',
      '"Pump Totals" - all raw transactions across pumps, filterable by pump and date.',
      '"Tank Inventory" - tank level history (requires ATG installation).',
      '"Variance Report" - highlights over/under variances by shift.',
      '"Debtors Transactions" - debtor amounts declared and actual across shifts.',
      '"Tank vs Pump" - compares tank dispensed volume against pump totals (requires ATG).',
      '"Exception: Offline Sales" - transactions captured while the system was offline (requires ATG).',
      '"Exception: Tank vs Pump Variance" - flags significant discrepancies between tank and pump data (requires ATG).',
      'Use the Export CSV button to download any report, or the Print button to print / save as PDF.',
    ],
  },
  {
    value: 'management',
    label: 'Management (RFID)',
    icon: IconBriefcase,
    color: 'cyan',
    description:
      'Management covers RFID tag administration and enrollment - the physical cards used by attendants and debtors to interact with pumps.',
    steps: [
      'Navigate to "Management" in the sidebar.',
      '"RFID Tags" lists all registered tags with their type (attendant or debtor) and assignment.',
      '"RFID Transactions" shows every tag tap event at the pumps.',
      '"Tag Enrollment" is used to register a new physical RFID card - tap the card on the reader and assign it to an attendant or debtor.',
      'Unassigned tags appear in the list and can be assigned at any time.',
    ],
  },
  {
    value: 'security',
    label: 'Security & Compliance',
    icon: IconShieldCheck,
    color: 'red',
    description:
      'Security & Compliance provides an audit trail of all significant actions in the system - logins, verifications, price changes, and configuration updates.',
    steps: [
      'Navigate to "Security & Compliance" in the sidebar.',
      'The audit log shows who did what and when - timestamped and attributed to a user.',
      'Use the date and action-type filters to search for specific events.',
      'This screen is read-only - audit records cannot be edited or deleted.',
    ],
  },
  {
    value: 'settings',
    label: 'Settings',
    icon: IconSettings,
    color: 'gray',
    description:
      'Settings lets you configure the station, manage your account, set up payment types, and configure printers.',
    steps: [
      'Navigate to "Settings" in the sidebar.',
      '"Station Config" - set the station ID and station name used across all reports.',
      '"Payment Types" - enable or disable payment methods (cash, card, debtors, mobile).',
      '"Printers" - configure receipt and report printers.',
      '"My Account" - change your login username or password.',
      '"User Guide" - this screen. Use the Print button to save it as a PDF reference.',
    ],
  },
];

export function UserGuidePanel() {
  useUiLanguage();
  const { isPrinting, printContent } = usePrint();

  return (
    <Stack gap="lg">
      <Button component={Link} to={paths.support} color="#c70049">{uiText('ui.Open_illustrated_user_manual_in_Support')}</Button>
      {/* Action bar */}
      <Group justify="space-between" align="center">
        <Text size="sm" c="dimmed">{uiText('ui.Quick_reference_for_station_operations_The_full_manual_in_Suppor')}</Text>
        <Button
          variant="light"
          leftSection={<IconPrinter size={16} />}
          onClick={() => printContent(buildGuideHtml(sections))}
          loading={isPrinting}
        >{uiText('ui.Print_Save_as_PDF')}</Button>
      </Group>

      {/* On-screen accordion */}
      <Accordion variant="separated" radius="md" multiple defaultValue={['dashboard']}>
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Accordion.Item key={section.value} value={section.value}>
              <Accordion.Control>
                <Group gap="sm" wrap="nowrap">
                  <ThemeIcon size={32} radius="md" color={section.color} variant="light">
                    <Icon size={18} stroke={1.5} />
                  </ThemeIcon>
                  <Box>
                    <Group gap="xs">
                      <Text size="sm" fw={600}>
                        {section.label}
                      </Text>
                      {section.badge && (
                        <Badge size="xs" color="orange" variant="light">
                          {section.badge}
                        </Badge>
                      )}
                    </Group>
                  </Box>
                </Group>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="md" pl={4}>
                  <Text size="sm" c="dimmed">
                    {section.description}
                  </Text>
                  <List
                    spacing="xs"
                    size="sm"
                    icon={
                      <ThemeIcon size={18} radius="xl" color={section.color} variant="light">
                        <IconPoint size={10} />
                      </ThemeIcon>
                    }
                  >
                    {section.steps.map((step, i) => (
                      <List.Item key={i}>{step}</List.Item>
                    ))}
                  </List>
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          );
        })}
      </Accordion>
    </Stack>
  );
}

// Print helpers for UI -> IPC communication
// These will be implemented when Electron/Tauri IPC is set up

export interface PrintOptions {
  copies?: number;
  printerName?: string;
  silent?: boolean;
}

const PRINT_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #111; font-size: 13px; background: #fff; }

  /* Visibility control */
  .no-print { display: none !important; }
  .print-only { display: block !important; }

  /* Layout helpers */
  .print-flex { display: flex !important; }
  .print-grid { display: grid !important; }

  /* Report header */
  .report-print-header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 12px; margin-bottom: 16px; border-bottom: 2px solid #22c55e; }
  .report-print-header-left h1 { font-size: 18px; font-weight: 700; color: #111; margin-bottom: 2px; }
  .report-print-header-left p { font-size: 12px; color: #555; }
  .report-print-header-right { text-align: right; font-size: 11px; color: #555; line-height: 1.6; }
  .report-print-header-right strong { color: #333; }

  /* KPI grid */
  .report-print-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 20px; }
  .report-print-kpi { border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 12px; background: #f9fafb; }
  .report-print-kpi-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.6px; font-weight: 600; color: #6b7280; margin-bottom: 3px; }
  .report-print-kpi-value { font-size: 15px; font-weight: 700; color: #111; }

  /* Section titles */
  .report-print-section { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: #374151; padding: 6px 8px; background: #f3f4f6; border-left: 3px solid #22c55e; margin: 16px 0 8px; }

  /* Tables */
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12px; }
  thead tr { background: #f3f4f6; }
  th { font-weight: 600; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; color: #374151; padding: 8px 10px; border: 1px solid #e5e7eb; text-align: left; }
  td { padding: 7px 10px; border: 1px solid #e5e7eb; color: #1f2937; vertical-align: top; }
  tr:nth-child(even) td { background: #f9fafb; }
  td.num, th.num { text-align: right; }
  td.bold { font-weight: 600; }
  td.green { color: #16a34a; font-weight: 600; }
  td.red { color: #dc2626; font-weight: 600; }
  td.dim { color: #9ca3af; }
  td.badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 600; }

  /* Footer */
  .report-print-footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #e5e7eb; display: flex; justify-content: space-between; font-size: 10px; color: #9ca3af; }

  @media print {
    body { padding: 0; }
    .no-print { display: none !important; }
    .print-only { display: block !important; }
  }
`;

export async function printElement(
  elementId: string,
  options: PrintOptions = {}
): Promise<void> {
  void options;
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`Element with id "${elementId}" not found`);
  }
  window.print();
}

export async function printHtml(
  html: string,
  options: PrintOptions = {}
): Promise<void> {
  void options;

  // Electron: use IPC bridge — window.open() is blocked in Electron
  if (window.electronAPI?.printHtml) {
    await window.electronAPI.printHtml(html);
    return;
  }

  // Browser fallback (dev mode)
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    throw new Error('Could not open print window');
  }
  printWindow.document.write(`<style>${PRINT_STYLES}</style>${html}`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
  printWindow.close();
}

export async function getAvailablePrinters(): Promise<string[]> {
  // Will be implemented with IPC
  return [];
}

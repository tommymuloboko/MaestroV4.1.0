import { uiText, useUiLanguage } from '@/lib/i18n';
import type { ReactNode } from 'react';

export interface PrintKpiItem {
  label: string;
  value: string;
}

interface ReportPrintWrapperProps {
  title: string;
  stationName?: string;
  dateRange?: string;
  generatedBy?: string;
  kpis?: PrintKpiItem[];
  children: ReactNode;
}

export function ReportPrintWrapper({
  title,
  stationName,
  dateRange,
  generatedBy,
  kpis = [],
  children,
}: ReportPrintWrapperProps) {
  useUiLanguage();
  const kpiCols = Math.min(kpis.length, 4);

  return (
    <div>
      {/* Header */}
      <div className="report-print-header">
        <div className="report-print-header-left">
          <h1>{title}</h1>
          {stationName && <p>{stationName}</p>}
        </div>
        <div className="report-print-header-right">
          {dateRange && (
            <div>
              <strong>{uiText('ui.Period')}</strong> {dateRange}
            </div>
          )}
          {generatedBy && (
            <div>
              <strong>{uiText('ui.Generated_by')}</strong> {generatedBy}
            </div>
          )}
          <div>
            <strong>{uiText('pos.statements.printed')}</strong> {new Date().toLocaleString()}
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      {kpis.length > 0 && (
        <div
          className="report-print-kpis"
          style={{ gridTemplateColumns: `repeat(${kpiCols}, 1fr)` }}
        >
          {kpis.map((kpi) => (
            <div key={kpi.label} className="report-print-kpi">
              <div className="report-print-kpi-label">{kpi.label}</div>
              <div className="report-print-kpi-value">{kpi.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Content */}
      {children}

      {/* Footer */}
      <div className="report-print-footer">
        <span>{uiText('ui.Maestro_Lite_Confidential')}</span>
        <span>{uiText('ui.Report_generated_on') + ' '}{new Date().toLocaleDateString()}</span>
      </div>
    </div>
  );
}

import { appendReportTotals } from '../reportLanguage';
import { uiText } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {reportStart} from '../smartReportSearch';
import {GridActions} from '@/components/common/GridActions';
import { useSearchParams } from 'react-router-dom';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { GradeTotals } from '../components/GradeTotals';
import { gradeTotals,type FuelLine } from '../gradeTotals';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Text, Loader, Center, Button } from '@mantine/core';
import { IconChartBar, IconRefresh } from '@tabler/icons-react';
import { DateRangePicker } from './ReportPeriod';
import { isRanked, PerformanceDashboard } from './PerformanceDashboard';
import './performance.css';
import { ReportPrintWrapper } from '@/components/print/ReportPrintWrapper';
import type { DateRange } from '@/types/common';
import { formatMoney, formatVolume } from '@/lib/utils/money';
import { useStationConfig } from '@/hooks/useStationConfig';
import { useAuth } from '@/hooks/useAuth';
import { usePtsByAttendant } from '../api/ptsLiveReports.hooks';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

const pad = (n: number) => String(n).padStart(2, '0');
function fmtDateTime(d: Date) {
  const y = d.getFullYear();
  const m = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  return `${y}-${m}-${day}T${d.toTimeString().slice(0,8)}`;
}

function fmtDateLabel(d: Date) {
  return d.toLocaleString('en-US', { hour:'2-digit', minute:'2-digit', year: 'numeric', month: 'short', day: '2-digit' });
}

export function AttendantPerformanceReport() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [dateRange, setDateRange] = useState<DateRange>(() => {
    const today = getLocalDayKey(new Date());
    const selected = searchParams.get('day') || today;
    const day = selected <= today && getLocalDayKey(new Date(selected+'T12:00:00')) === selected ? selected : today;
    return { start: new Date(reportStart(searchParams,day)+'T00:00:00'), end: new Date(day+'T23:59:59.999') };
  });

  const { stationName } = useStationConfig();
  const { user } = useAuth();

  const params = useMemo(() => {
    if (!dateRange.start || !dateRange.end) return null;
    return {
      from: fmtDateTime(dateRange.start),
      to: fmtDateTime(dateRange.end),
    };
  }, [dateRange]);

  const { data, isLoading, isError, refetch, isFetching, dataUpdatedAt } = usePtsByAttendant(params);
  const attendants = useMemo(
    () => [...(data?.attendants ?? [])].sort((a, b) => Number(isRanked(b))-Number(isRanked(a)) || b.total_amount - a.total_amount),
    [data],
  );

  // ── KPIs ────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const totalSales = attendants.reduce((s, r) => s + r.total_amount, 0);
    const totalVolume = attendants.reduce((s, r) => s + r.total_volume, 0);
    const totalTxns = attendants.reduce((s, r) => s + r.transaction_count, 0);
    return { count: attendants.filter(isRanked).length, totalTxns, totalSales, totalVolume };
  }, [attendants]);

  const dateRangeLabel = dateRange.start && dateRange.end
    ? `${fmtDateLabel(dateRange.start)} - ${fmtDateLabel(dateRange.end)}`
    : undefined;

  const totalSales = kpis.totalSales;

  const gradeSummary=gradeTotals(attendants.flatMap<FuelLine>(a=>a.transactions?.length?a.transactions:
    [{fuel_grade:'Petrol',...a.petrol},{fuel_grade:'Diesel',...a.diesel}].filter(g=>g.count>0)));
  const handleExportCsv = () => {
    downloadCsv(appendReportTotals(generateCsv(attendants, [
        { header: 'Attendant', accessor: (r) => r.attendant_name ?? 'UNTAGGED' },
        { header: 'Tag', accessor: (r) => r.tag ?? '' },
        { header: 'Transactions', accessor: (r) => r.transaction_count },
        { header: 'Total Sales', accessor: (r) => r.total_amount },
        { header: 'Total Volume (L)', accessor: (r) => r.total_volume },
        { header: 'Petrol Sales', accessor: (r) => r.petrol.amount },
        { header: 'Petrol Volume (L)', accessor: (r) => r.petrol.volume },
        { header: 'Diesel Sales', accessor: (r) => r.diesel.amount },
        { header: 'Diesel Volume (L)', accessor: (r) => r.diesel.volume },
      ]),gradeSummary),
      `attendant_performance_${new Date().toISOString().slice(0, 10)}.csv`,
    );
  };

  return (
    <div id="report-content" className="ap-page">
      <div className="no-print ap">
        <header className="ap-head">
          <IconChartBar size={46}/>
          <div><h1>{uiText('ui.Attendant_Performance_Report')}</h1>
            <em>{uiText('ui.Ranked_by_sales_value_for_the_selected_period')}</em>
          </div>
        </header>
        <div className="ap-panel ap-filters">
          <DateRangePicker value={dateRange} onChange={setDateRange} label={t('reports.period')} />
          <Button variant="default" leftSection={<IconRefresh size={17}/>} loading={isFetching}
            onClick={()=>void refetch()}>{uiText('common.refresh')}</Button>
          {dataUpdatedAt>0 && <Text size="xs" c="dimmed">{uiText('ui.Last_updated') + ' '}{new Date(dataUpdatedAt).toLocaleTimeString()}</Text>}
        </div>
        {isLoading ? <Center h={180}><Loader/></Center> :
          isError || data?.success===false ? <Alert color="red">{uiText('ui.Unable_to_load_attendant_sales_Refresh_to_retry')}</Alert> : <>
            <PerformanceDashboard rows={attendants} totals={kpis} actions={<>
              <GridActions title={uiText('nav.attendantPerformance')} scope={dateRangeLabel} file="attendant-performance"
                csv={handleExportCsv} disabled={!attendants.length} data={{
                  name:'Sales ranking',headers:['Rank','Attendant','Tag','Transactions','Litres',`Sales (${stationCurrency.code})`,'Share'],
                  rows:attendants.map((a,i)=>[isRanked(a)?(['Gold','Silver','Bronze'][i]??i+1):'-',
                    a.attendant_name??'Untagged',a.tag??'',a.transaction_count,a.total_volume,a.total_amount,
                    (totalSales?100*a.total_amount/totalSales:0).toFixed(1)+'%']),
                  sections:gradeSummary?[{name:gradeSummary.title,headers:['Fuel grade','Litres',`Sales (${stationCurrency.code})`],
                    rows:[...gradeSummary.grades,gradeSummary.total].map(g=>[g.grade,g.litres,g.amount])}]:[]
                }}/>
            </>}/>
            <GradeTotals summary={gradeSummary}/>
            {!attendants.length && <Text c="dimmed" ta="center" py="xl">{uiText('ui.No_attendant_data_for_selected_period')}</Text>}
          </>}
      </div>
      <div className="print-only">
        <ReportPrintWrapper
          title={uiText('ui.Attendant_Performance_Report')}
          stationName={stationName}
          dateRange={dateRangeLabel}
          generatedBy={user?.username}
          kpis={[
            { label: 'Attendants', value: String(kpis.count) },
            { label: 'Transactions', value: String(kpis.totalTxns) },
            { label: 'Total Sales', value: formatMoney(kpis.totalSales) },
            { label: 'Total Volume', value: formatVolume(kpis.totalVolume) },
          ]}
        >
          <GradeTotals summary={gradeSummary}/>
          <div className="report-print-section">{uiText('reports.attendantPerformance.attendantBreakdown')}</div>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{uiText('settings.attendantsPanel.colAttendant')}</th>
                <th>{uiText('shifts.tag')}</th>
                <th className="num">{uiText('reports.shiftSummary.txns')}</th>
                <th className="num">{uiText('monitoring.totalSales')}</th>
                <th className="num">{uiText('common.volume')}</th>
                <th className="num">{uiText('ui.Petrol_Vol')}</th>
                <th className="num">{uiText('ui.Diesel_Vol')}</th>
                <th className="num">{uiText('ui.of_Total')}</th>
              </tr>
            </thead>
            <tbody>
              {attendants.map((row, idx) => {
                const pct = totalSales > 0 ? ((row.total_amount / totalSales) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={row.attendant_name ?? 'untagged'}>
                    <td className="dim">{isRanked(row) ? idx + 1 : '-'}</td>
                    <td className="bold">{row.attendant_name ?? uiText('manageShifts.untagged')}</td>
                    <td>{row.tag ?? '-'}</td>
                    <td className="num">{row.transaction_count}</td>
                    <td className="num bold">{formatMoney(row.total_amount)}</td>
                    <td className="num">{formatVolume(row.total_volume)}</td>
                    <td className="num">{row.petrol.count > 0 ? formatVolume(row.petrol.volume) : '-'}</td>
                    <td className="num">{row.diesel.count > 0 ? formatVolume(row.diesel.volume) : '-'}</td>
                    <td className="num">{pct}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ReportPrintWrapper>
      </div>
    </div>
  );
}

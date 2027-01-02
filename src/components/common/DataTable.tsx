import { uiText } from '@/lib/i18n';
import {GridActions} from '@/components/common/GridActions';
import { useAccess } from '@/features/access/useAccess';
import { useRef } from 'react';
import { Table, Pagination, Group, Text, Loader, Center, Button } from '@mantine/core';
import { IconPrinter } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import './dataTable.css';
import { useExportCsv } from '@/hooks/useExportCsv';
import { usePrint } from '@/hooks/usePrint';
import { PrintLayout } from '@/components/print/PrintLayout';
import { useTranslation } from 'react-i18next';

interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  width?: number | string;
}

interface CsvColumnDef<T> {
  header: string;
  accessor: keyof T | ((row: T) => string | number);
}

interface DataTableProps<T> {
  data: T[];
  /** Limit the displayed rows while keeping all data for printing and CSV. */
  pageSize?: number;
  columns: Column<T>[];
  isLoading?: boolean;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  getRowKey: (row: T) => string;
  /** Pass csvColumns and exportFilename to enable the Export CSV toolbar button */
  csvColumns?: CsvColumnDef<T>[];
  exportFilename?: string;
  /** Pass printTitle to enable the Print toolbar button */
  printTitle?: string;
}

export type { Column, CsvColumnDef };

export function DataTable<T extends object>({
  data,
  columns,
  isLoading,
  page = 1,
  pageSize,
  totalPages = 1,
  onPageChange,
  onRowClick,
  emptyMessage = 'No data available',
  getRowKey,
  csvColumns,
  exportFilename,
  printTitle,
}: DataTableProps<T>) {
  const {can}=useAccess();
  const { exportToCsv } = useExportCsv<T>();
  const { isPrinting, printById } = usePrint();
  const printRef = useRef<string>(`print-table-${Math.random().toString(36).slice(2, 9)}`);
  const { t } = useTranslation();

  const showToolbar =
    (csvColumns && exportFilename) || printTitle;

  const handleExport = () => {
    if (csvColumns && exportFilename) {
      exportToCsv(data, csvColumns, exportFilename);
    }
  };

  const handlePrint = () => {
    printById(printRef.current);
  };

  if (isLoading) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    );
  }

  if (data.length === 0) {
    return (
      <Center py="xl">
        <Text c="dimmed">{t(emptyMessage, emptyMessage)}</Text>
      </Center>
    );
  }

  return (
    <>
      {showToolbar && csvColumns && exportFilename ? (
        <GridActions title={printTitle||exportFilename.replace(/[-_]/g,' ')} file={exportFilename} csv={handleExport}
          data={{headers:csvColumns.map(c=>c.header),rows:data.map(row=>csvColumns.map(({accessor})=>{
            const v=typeof accessor==='function'?accessor(row):row[accessor];
            return v==null?null:typeof v==='number'?v:String(v);
          }))}}/>
      ) : showToolbar && (
        <Group justify="flex-end" mb="xs" gap="xs">
          {can('reports.print') && printTitle && (
            <Button
              variant="light"
              size="xs"
              leftSection={<IconPrinter size={16} />}
              onClick={handlePrint}
              loading={isPrinting}
            >{uiText('common.print')}</Button>
          )}
        </Group>
      )}

      <div className="data-table-scroll">
      <Table striped highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            {columns.map((col) => (
              <Table.Th key={col.key} style={{ width: col.width }}>
                {col.header}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {(pageSize ? data.slice((page - 1) * pageSize, page * pageSize) : data).map((row) => (
            <Table.Tr
              key={getRowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              style={onRowClick ? { cursor: 'pointer' } : undefined}
            >
              {columns.map((col) => (
                <Table.Td key={col.key}>{col.render(row)}</Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      </div>

      {/* Hidden print-ready table */}
      {!csvColumns && can('reports.print') && printTitle && (
        <div id={printRef.current} style={{ display: 'none' }}>
          <PrintLayout title={printTitle}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr>
                  {columns
                    .filter((c) => c.key !== 'actions')
                    .map((col) => (
                      <th
                        key={col.key}
                        style={{
                          borderBottom: '2px solid #333',
                          padding: '6px 8px',
                          textAlign: 'left',
                        }}
                      >
                        {col.header}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={getRowKey(row)}>
                    {columns
                      .filter((c) => c.key !== 'actions')
                      .map((col) => (
                        <td
                          key={col.key}
                          style={{
                            borderBottom: '1px solid #ddd',
                            padding: '4px 8px',
                          }}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </PrintLayout>
        </div>
      )}

      {totalPages > 1 && onPageChange && (
        <Group justify="center" mt="md">
          <Pagination
            value={page}
            onChange={onPageChange}
            total={totalPages}
            size="sm"
          />
        </Group>
      )}
    </>
  );
}

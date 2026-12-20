import { useAccess } from '@/features/access/useAccess';
import { useCallback } from 'react';
import { generateCsv, downloadCsv } from '@/lib/utils/csv';

interface CsvColumn<T> {
  header: string;
  accessor: keyof T | ((row: T) => string | number);
}

export function useExportCsv<T extends object>() {
  const allowed=useAccess().can('reports.export');
  const exportToCsv = useCallback(
    (data: T[], columns: CsvColumn<T>[], filename: string) => {
      if(!allowed) return;
      const csv = generateCsv(data, columns);
      const timestampedFilename = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
      downloadCsv(csv, timestampedFilename);
    },
    [allowed]
  );

  return { exportToCsv };
}

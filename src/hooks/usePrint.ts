import { useAccess } from '@/features/access/useAccess';
import { useCallback, useState } from 'react';
import { printElement, printHtml, type PrintOptions } from '@/lib/utils/print';

export function usePrint() {
  const allowed=useAccess().can('reports.print');
  const [isPrinting, setIsPrinting] = useState(false);

  const printById = useCallback(
    async (elementId: string, options?: PrintOptions) => {
      if(!allowed) return;
      setIsPrinting(true);
      try {
        await printElement(elementId, options);
      } finally {
        setIsPrinting(false);
      }
    },
    [allowed]
  );

  const printContent = useCallback(async (html: string, options?: PrintOptions) => {
    if(!allowed) return;
      setIsPrinting(true);
    try {
      await printHtml(html, options);
    } finally {
      setIsPrinting(false);
    }
  }, [allowed]);

  return {
    isPrinting,
    printById,
    printContent,
  };
}

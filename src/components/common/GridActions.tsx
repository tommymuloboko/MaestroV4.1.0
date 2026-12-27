import { useRef,useState } from 'react';
import { IconPrinter,IconFileSpreadsheet,IconFileTypePdf } from '@tabler/icons-react';
import { useAccess } from '@/features/access/useAccess';
import { useStationConfig } from '@/hooks/useStationConfig';
import { usePrint } from '@/hooks/usePrint';
import { gridFile,printableGrid,readGrid,type GridData } from './gridFiles';
import './gridActions.css';

interface Props {
  title:string;
  file?:string;
  disabled?:boolean;
  data?:GridData;
  resolve?:()=>{grid:GridData;title:string;scope?:string}|undefined;
  scope?:string;
  print?:()=>void|Promise<void>;
  csv?:()=>void;
}

export function GridActions({title,file,disabled,data,resolve,print,csv,scope:customScope}:Props) {
  const {can}=useAccess();
  const {stationName}=useStationConfig();
  const {printContent}=usePrint();
  const ref=useRef<HTMLDivElement>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const scope=customScope??(data?'Filtered report':'Current grid rows');
  async function run(action:'print'|'xlsx'|'pdf'){
    if(busy||disabled||!can(action==='print'?'reports.print':'reports.export')) return;
    setBusy(true);
    setError('');
    try {
      if(action==='print' && print) return await print();
      const table=ref.current?.nextElementSibling;
      const resolved=resolve?.();
      const label=resolved?.title||title;
      const grid=resolved?.grid??data??(table instanceof HTMLTableElement?readGrid(table):null);
      if(!grid?.headers.length||!grid.rows.length){setError('No rows to export');return;}
      const subtitle=[scope.includes('Station: ')?'':stationName,resolved?.scope||scope,'Generated '+new Date().toLocaleString('en-GB')].filter(Boolean).join('  |  ');
      if(action==='print') return await printContent(printableGrid(label,subtitle,grid));
      const blob=await gridFile(action,label,subtitle,grid);
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download=(file||title).replace(/[^a-z0-9_-]+/gi,'_')+'.'+action;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    } catch {setError('Unable to prepare the report. Please try again.');}
    finally {setBusy(false);}
  }
  const blocked=busy||disabled;
  return <div ref={ref} className="ml-grid-tools no-print" aria-busy={busy} role="group" aria-label={title+' actions'}>
    {error && <span role="alert">{error}</span>}
    {can('reports.print') && <button type="button" disabled={blocked} title={print?'Print report':scope} onClick={()=>run('print')}><IconPrinter/>Print</button>}
    {can('reports.export') && <>
      <button type="button" disabled={blocked} data-format="xlsx" title={scope} onClick={()=>run('xlsx')}><IconFileSpreadsheet color="#098341"/>Excel</button>
      <button type="button" disabled={blocked} data-format="pdf" title={scope} onClick={()=>run('pdf')}><IconFileTypePdf color="#cf1949"/>PDF</button>
      {csv && <button type="button" disabled={blocked} onClick={csv}>CSV</button>}
    </>}
  </div>;
}

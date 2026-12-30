import {reportFile,reportHtml,type ReportSection} from './reportFiles';
import {downloadCsv} from '@/lib/utils/csv';
export type GridData = {sections?:ReportSection[];name?:string;headers:string[];rows:(string|number|null)[][]};

export function downloadGridCsv(file:string, {headers, rows}:GridData) {
  const line = (cells:(string|number|null)[]) => cells.map(value => {
    const text = typeof value === 'string' && /^\s*[=+@-]/.test(value) ? "'" + value : String(value ?? '')
    return '"' + text.replaceAll('"', '""') + '"'
  }).join(',')
  downloadCsv('\uFEFF' + [headers, ...rows].map(line).join('\r\n'), file)
}

function cellText(cell:HTMLTableCellElement) {
  const copy=cell.cloneNode(true) as HTMLElement;
  const elements=cell.querySelectorAll('*');
  copy.querySelectorAll('*').forEach((el,i)=>{
    const original=elements[i];
    if(original.getClientRects().length===0 || getComputedStyle(original).visibility==='hidden') el.remove();
  });
  copy.querySelectorAll('button,svg,script,style,[hidden],.no-print,input[type=password]').forEach(el=>el.remove());
  copy.querySelectorAll('input,textarea,select').forEach(el=>el.remove());
  const values=Array.from(cell.querySelectorAll<HTMLInputElement>('input[type=number],input[inputmode=decimal]'))
    .filter(input=>input.offsetWidth>0).map(input=>input.value);
  return [copy.textContent,...values].join(' ').replace(/\s+/g,' ').trim();
}

export function readGrid(table:HTMLTableElement):GridData {
  const visible=(cell:HTMLTableCellElement)=>cell.getClientRects().length>0;
  const lines=Array.from(table.rows).filter(row=>row.getClientRects().length>0);
  const header=lines.filter(row=>row.parentElement===table.tHead).at(-1);
  function cells(row:HTMLTableRowElement) {
    return Array.from(row.cells).filter(visible).flatMap(cell=>[cellText(cell),...Array<string>(cell.colSpan-1).fill('')]);
  }
  const names=header?cells(header):['Item','Value'];
  const rows=lines.filter(row=>row.parentElement!==table.tHead).map(cells);
  const width=rows.reduce((max,row)=>Math.max(max,row.length),names.length);
  const indices=Array.from({length:width},(_,i)=>i).filter(i=>
    !/^(actions|options|edit|delete)$/i.test(names[i]??'') && (names[i]||rows.some(r=>r[i])));
  return {headers:indices.map(i=>names[i]||'Column '+(i+1)),rows:rows.map(row=>indices.map(i=>row[i]??''))};
}

function sections(data:GridData):ReportSection[]{
  return [...(data.sections??[]),{name:data.name??'Report details',headers:data.headers,rows:data.rows}];
}

export function printableGrid(title:string,subtitle:string,data:GridData){
  return reportHtml(title,subtitle,sections(data));
}

export function gridFile(format:'xlsx'|'pdf',title:string,subtitle:string,data:GridData){
  return reportFile(format,title,subtitle,sections(data));
}

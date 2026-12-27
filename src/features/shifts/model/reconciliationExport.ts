import {reportFile,reportHtml} from '@/components/common/reportFiles';
export type Section={name:string;head:string[];rows:string[][]};

export async function output(kind:'print'|'xlsx'|'pdf',sections:Section[],print:(html:string)=>Promise<void>,id:string,prefix='Reconciliation'){
  const info=sections[0];
  const fields=Object.fromEntries(info.rows);
  const subtitle=[fields.Station,fields.Status,id,new Date().toLocaleString()].filter(Boolean).join('  |  ');
  const parts=sections.map(({name,head,rows})=>({name,headers:head,rows}));
  if(kind==='print')return print(reportHtml(info.name,subtitle,parts));
  const file=await reportFile(kind,info.name,subtitle,parts);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.download=prefix+'-'+id+'.'+kind;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

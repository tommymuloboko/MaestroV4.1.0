import { uiText, useUiLanguage } from '@/lib/i18n';
import {useState} from 'react';
import {Button,Group,Modal} from '@mantine/core';
import {notifications} from '@mantine/notifications';
import {useAccess} from '@/features/access/useAccess';
import {usePrint} from '@/hooks/usePrint';
import {markup,thermalPdf,thermalHtml,type Slip} from '../model/thermal';

export function ThermalPreview({build}:{build:()=>Slip|Promise<Slip>}){
  useUiLanguage();
  const [slip,setSlip]=useState<Slip>();
  const [busy,setBusy]=useState(false);
  const {can}=useAccess();
  const {printContent,isPrinting}=usePrint();
  async function run(action:()=>Promise<void>){
    setBusy(true);
    try{await action()}catch(error){console.error(error);notifications.show({color:'red',message:uiText('ui.Could_not_prepare_the_80_mm_report_Please_retry')})}
    finally{setBusy(false)}
  }
  if(!can('reports.print')&&!can('reports.export'))return null;
  return <>
    <button type="button" className="no-print" disabled={busy} onClick={()=>run(async()=>setSlip(await build()))}>{uiText('ui.80_mm_2')}</button>
    {slip&&<Modal opened centered zIndex={500} onClose={()=>setSlip(undefined)} title={uiText('ui.80_mm_receipt')} size={360}>
      <Group justify="center" mb="sm">
        {can('reports.print')&&<Button variant="default" loading={isPrinting} onClick={()=>run(()=>printContent(thermalHtml(slip)))}>{uiText('common.print')}</Button>}
        {can('reports.export')&&<Button variant="default" disabled={busy} onClick={()=>run(async()=>{(await thermalPdf(slip)).save(slip.reference+'.pdf')})}>{uiText('ui.Save_PDF')}</Button>}
      </Group>
      <div style={{maxHeight:'65vh',overflow:'auto'}} dangerouslySetInnerHTML={{__html:markup(slip)}}/>
    </Modal>}
  </>;
}

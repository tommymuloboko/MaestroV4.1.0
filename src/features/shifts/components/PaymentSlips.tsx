import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useState} from 'react';
import {Modal,Button,Group,Text} from '@mantine/core';
import {IconPlus,IconTrash} from '@tabler/icons-react';
import {slipTypes,slipTotal,validateSlips,type Slip} from '../model/paymentSlips';
import {number as fmt} from './Reconciliation';
import './payment-slips.css';

type Props={
  index:number;
  initial:Slip[]|null;
  system:number|null;
  accounts:string[];
  readOnly:boolean;
  onClose:()=>void;
  onApply:(rows:Slip[])=>void;
};
const empty=():Slip=>({reference:'',party:'',detail:'',amount:''});
export function PaymentSlips({index,initial,system,accounts,readOnly,onClose,onApply}:Props){
  useUiLanguage();
  const spec=slipTypes[index];
  const [rows,setRows]=useState<Slip[]>(()=>initial??(readOnly?[]:[empty()]));
  const [attempted,setAttempted]=useState(false);
  const issue=validateSlips(rows,index);
  const total=slipTotal(rows);
  const options=index===2?accounts:index===1?['Airtel Money','MTN MoMo','Zamtel Money']:[];
  function add(){
    setRows([...rows,empty()]);
    requestAnimationFrame(()=>{
      const el=document.querySelector<HTMLInputElement>('.payment-slips tbody tr:last-child input');
      el?.focus();
    });
  }
  function edit(i:number,k:keyof Slip,v:string){
    if(k==='amount'&&!/^\d{0,9}(\.\d{0,2})?$/.test(v))return;
    setRows(rows.map((row,j)=>j===i?{...row,[k]:v}:row));
  }
  return <Modal opened onClose={onClose} closeOnClickOutside={false} centered size="min(94vw, 930px)" zIndex={300}
    title={<Text fw={800} size="lg">{spec.title}{' ' + uiText('ui.Cashier_Cash_Up')}</Text>}>
    <div className="payment-slips">
      <div className="ps-summary" aria-live="polite">
        <div>{uiText('ui.System')}{stationCurrency.code})<strong>{fmt(system)}</strong></div>
        <div>{uiText('ui.Counted_2')}{stationCurrency.code})<strong>{fmt(total)}</strong></div>
        <div>{uiText('ui.Variance_3')}{stationCurrency.code})<strong>{fmt(system==null?null:total-system)}</strong></div>
      </div>
      <p>{index===0?uiText('ui.Use_one_row_per_slip_Never_enter_a_full_card_number_PIN_or_CVV'):uiText('ui.Enter_each_payment_separately_with_its_reference_and_amount')}</p>
      <datalist id="ps-options">{options.map((v,i)=><option key={i} value={v}/>)}</datalist>
      <div className="ps-list">
        <table><thead><tr><th>#</th><th>{spec.reference}</th><th>{spec.party}</th><th>{spec.detail} <small>{uiText('ui.optional')}</small></th><th>{uiText('ui.Amount')}{stationCurrency.code})</th>{!readOnly&&<th/>}</tr></thead>
          <tbody>{rows.map((row,i)=><tr key={i}><td>{i+1}</td>
            {(['reference','party','detail','amount'] as const).map(k=><td key={k}>
              <input aria-label={(k==='amount'?'Amount':spec[k])+' '+(i+1)} autoComplete="off" readOnly={readOnly}
                maxLength={k==='reference'?60:100} inputMode={k==='amount'?'decimal':'text'}
                list={k==='party'&&options.length?'ps-options':undefined}
                placeholder={k==='amount'?'0.00':k==='party'&&options.length?uiText('ui.Select_or_type'):''}
                value={row[k]} onChange={e=>edit(i,k,e.target.value)}/>
            </td>)}
            {!readOnly&&<td><button type="button" aria-label={'Remove entry '+(i+1)} onClick={()=>setRows(rows.filter((_,j)=>j!==i))}><IconTrash size={17}/></button></td>}
          </tr>)}</tbody>
        </table>
        {!rows.length&&<p>{uiText('ui.No_entries_Counted_amount_is_K0_00')}</p>}
      </div>
      {attempted&&issue&&<p role="alert">{issue}</p>}
      <Group justify="space-between" mt="md" gap="xs">
        {!readOnly&&<Group gap="xs">
          <Button variant="light" color="pink" leftSection={<IconPlus size={16}/>} onClick={add}>{uiText('ui.Add_entry')}</Button>
          {rows.length===1&&Object.values(rows[0]).every(v=>!v)&&<Button variant="subtle" color="gray" onClick={()=>onApply([])}>{uiText('ui.No_payments')}</Button>}
        </Group>}
        <Group gap="xs">
          <Button variant="default" onClick={onClose}>{readOnly?uiText('ui.Done'):uiText('common.cancel')}</Button>
          {!readOnly&&<Button color="#c50048" onClick={()=>{
            setAttempted(true);
            if(!issue)onApply(rows.map(row=>({reference:row.reference.trim(),party:row.party.trim(),detail:row.detail.trim(),amount:Number(row.amount).toFixed(2)})));
          }}>{uiText('ui.Apply') + ' '}{stationCurrency.symbol}{fmt(total)}</Button>}
        </Group>
      </Group>
    </div>
  </Modal>;
}

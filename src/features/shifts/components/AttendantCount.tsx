import { uiText, useUiLanguage } from '@/lib/i18n';
import {defaultCurrency as stationCurrency} from '@/config/stationDefaults';
import {useState} from 'react';
import {Modal,Button,Group,Text} from '@mantine/core';
import {attendantBalance,shiftFaces,faceLabel} from '../model/cashSheet';
import {number as fmt} from './Reconciliation';
import './attendant-count.css';

type Props={
  name:string;
  sales:number;
  values:(number|null)[];
  quantities:string[];
  readOnly:boolean;
  onClose:()=>void;
  onApply:(counts:string[])=>void;
};

export function AttendantCount({name,sales,values,quantities,readOnly,onClose,onApply}:Props){
  useUiLanguage();
  const [counts,setCounts]=useState(quantities);
  const faces=shiftFaces();
  const zambia=stationCurrency.code==='ZMW';
  const split=Math.ceil(faces.length/2);
  const amounts=faces.map((n,i)=>n*Number(counts[i]));
  const total=amounts.reduce((a,b)=>a+b,0);
  const empty=counts.every(q=>q==='');
  const {nonCash,expected,variance}=attendantBalance(sales,values,empty?null:total/100);
  const currency=(v:number|null)=>v==null?'—':(v<0?`-${stationCurrency.symbol}`:stationCurrency.symbol)+fmt(Math.abs(v));
  const status=variance==null?'Balance pending':variance<0?'Shortage':variance>0?'Overage':'Balanced';
  return <Modal opened onClose={onClose} size="xl" centered closeOnClickOutside={false}
    title={<Text fw={750}>{uiText('ui.Cash_count') + ' '}{name}</Text>} zIndex={300}>
    <div className="att-sales">
      <div>{uiText('ui.Total_sold')}<strong>{currency(sales)}</strong></div>
      <div>{uiText('ui.Less_other_payments')}<strong>{currency(nonCash)}</strong></div>
      <div>{uiText('ui.Expected_cash')}<strong>{currency(expected)}</strong></div>
    </div>
    <div className="att-breakdown">
      {['Card','Mobile money','Account / credit','Expenses','Cash drops'].map((label,i)=>
        <span key={label}>{label} <b>{currency(values[i+1])}</b></span>)}
    </div>
    {expected==null&&<Text size="xs" c="orange">{uiText('ui.Complete_the_missing_amounts_in_Attendant_Cash_Up_to_calculate_t')}</Text>}
    {(!!values[4]||!!values[5])&&<Text size="xs" mb={4}>{uiText('ui.Expected_cash_also_deducts_expenses_and_cash_drops')}</Text>}
    <div className="att-count">
      {(zambia?['Banknotes','Coins']:['Banknotes','Notes & other cash']).map((title,group)=>{
        const start=group*split;
        return <table key={title}>
          <thead><tr><th>{title}</th><th>{uiText('ui.Qty')}</th><th>{uiText('ui.Amount')}{stationCurrency.symbol})</th></tr></thead>
          <tbody>{faces.slice(start,start+split).map((face,offset)=>{
            const i=start+offset;
            return <tr key={face}><th>{faceLabel(face)}</th>
              <td><input type="text" inputMode="numeric" aria-label={faceLabel(face)+' quantity'} placeholder="0"
                readOnly={readOnly} value={counts[i]} maxLength={7} onFocus={e=>e.target.select()}
                onChange={e=>{
                  const q=e.target.value;
                  if(/^\d{0,7}$/.test(q))setCounts(old=>old.map((v,j)=>j===i?q:v));
                }}/></td>
              <td>{fmt(amounts[i]/100)}</td></tr>;
          })}</tbody>
          <tfoot><tr><th colSpan={2}>{uiText('pos.cart.subtotal')}</th><td>{fmt(amounts.slice(start,start+split).reduce((a,b)=>a+b,0)/100)}</td></tr></tfoot>
        </table>;
      })}
    </div>
    <div className="att-balance" aria-live="polite">
      <div>{uiText('ui.Cash_counted') + ' '}<strong>{currency(total/100)}</strong></div>
      <div data-status={status}>{status} <strong>{currency(variance)}</strong></div>
    </div>
    <Group justify="space-between" gap="xs">
      {!readOnly&&<Button variant="subtle" color="gray" onClick={()=>setCounts(faces.map(()=>''))}>{uiText('ui.Clear_quantities')}</Button>}
      <Group gap="xs">
        <Button variant="default" onClick={onClose}>{readOnly?uiText('ui.Done'):uiText('common.cancel')}</Button>
        {!readOnly&&<Button color="#c50048" disabled={empty&&quantities.every(q=>!q)} onClick={()=>onApply(counts)}>
          {empty?uiText('ui.Remove_count'):uiText('ui.Apply_count')}
        </Button>}
      </Group>
    </Group>
  </Modal>;
}

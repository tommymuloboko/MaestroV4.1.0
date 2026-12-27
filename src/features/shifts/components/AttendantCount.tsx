import {useState} from 'react';
import {Modal,Button,Group,Text} from '@mantine/core';
import {attendantBalance,faces,faceLabel} from '../model/cashSheet';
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
  const [counts,setCounts]=useState(quantities);
  const amounts=faces.map((n,i)=>n*Number(counts[i]));
  const total=amounts.reduce((a,b)=>a+b,0);
  const empty=counts.every(q=>q==='');
  const {nonCash,expected,variance}=attendantBalance(sales,values,empty?null:total/100);
  const currency=(v:number|null)=>v==null?'—':(v<0?'-K':'K')+fmt(Math.abs(v));
  const status=variance==null?'Balance pending':variance<0?'Shortage':variance>0?'Overage':'Balanced';
  return <Modal opened onClose={onClose} size="xl" centered closeOnClickOutside={false}
    title={<Text fw={750}>Cash count · {name}</Text>} zIndex={300}>
    <div className="att-sales">
      <div>Total sold<strong>{currency(sales)}</strong></div>
      <div>Less other payments<strong>{currency(nonCash)}</strong></div>
      <div>Expected cash<strong>{currency(expected)}</strong></div>
    </div>
    <div className="att-breakdown">
      {['Card','Mobile money','Account / credit','Expenses','Cash drops'].map((label,i)=>
        <span key={label}>{label} <b>{currency(values[i+1])}</b></span>)}
    </div>
    {expected==null&&<Text size="xs" c="orange">Complete the missing amounts in Attendant Cash-Up to calculate the balance.</Text>}
    {(!!values[4]||!!values[5])&&<Text size="xs" mb={4}>Expected cash also deducts expenses and cash drops.</Text>}
    <div className="att-count">
      {['Banknotes','Coins'].map((title,group)=>{
        const start=group*6;
        return <table key={title}>
          <thead><tr><th>{title}</th><th>Qty</th><th>Amount (K)</th></tr></thead>
          <tbody>{faces.slice(start,start+6).map((face,offset)=>{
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
          <tfoot><tr><th colSpan={2}>Subtotal</th><td>{fmt(amounts.slice(start,start+6).reduce((a,b)=>a+b,0)/100)}</td></tr></tfoot>
        </table>;
      })}
    </div>
    <div className="att-balance" aria-live="polite">
      <div>Cash counted <strong>{currency(total/100)}</strong></div>
      <div data-status={status}>{status} <strong>{currency(variance)}</strong></div>
    </div>
    <Group justify="space-between" gap="xs">
      {!readOnly&&<Button variant="subtle" color="gray" onClick={()=>setCounts(faces.map(()=>''))}>Clear quantities</Button>}
      <Group gap="xs">
        <Button variant="default" onClick={onClose}>{readOnly?'Done':'Cancel'}</Button>
        {!readOnly&&<Button color="#c50048" disabled={empty&&quantities.every(q=>!q)} onClick={()=>onApply(counts)}>
          {empty?'Remove count':'Apply count'}
        </Button>}
      </Group>
    </Group>
  </Modal>;
}

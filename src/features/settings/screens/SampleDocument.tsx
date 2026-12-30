import { uiText, useUiLanguage } from '@/lib/i18n';
import { useStationConfig } from '@/hooks/useStationConfig';
import { getLocalDayKey } from '@/lib/utils/dayKey';
import { ExpectedItems, PaperProduct, PaperSummary, StatementBody } from '@/features/inventory/screens/BusinessPaper';
import { amount } from '@/features/fuelPos/screens/register';
import type { DocumentType } from '../documentDesign';

const lines = [
  {sku:'WAT-500', name:'Mineral Water 500 ml', qty:24, unit:'Bottle', cost:350, location:'Main Store', pending:12},
  {sku:'OIL-5L', name:'Engine Oil 5 L', qty:6, unit:'Can', cost:62000, location:'Main Store', pending:6},
];

const supplier = 'Sample Supplies Ltd';

export function SampleDocument({type}: {type: Exclude<DocumentType, 'receipt'>}) {
  useUiLanguage();
  const {regional: {region}} = useStationConfig();
  const money = (value: number) => region.currency.symbol + ' ' + amount(value);
  const today = getLocalDayKey(new Date());
  const start = today.slice(0, 8) + '01';
  if (type === 'supplierStatement' || type === 'customerStatement') {
    const payable = type === 'supplierStatement';
    return <StatementBody party={payable ? supplier : 'Sample Customer'} currency={region.currency.code}
      note={payable ? 'The closing balance is the amount owed to the supplier.' : 'Negative balances are customer funds held on deposit.'}
      rows={[
        [start, 'Opening balance', '', '', '', 120],
        [today, payable ? 'Supplier invoice' : 'Sale', 'INV-0001', payable ? '' : 350, payable ? 350 : '', 470],
        [today, 'Payment', 'PAY-0001', payable ? 200 : '', payable ? '' : 200, 270],
        [today, 'Closing balance', '', '', '', 270],
      ]}/>;
  }

  const fields = {
    request: [['Requested by','Sample user'],['Request date',today],['Department','Shop'],['Status','Approved']],
    rfq: [['Requisition','PR-0001'],['RFQ date',today],['Suppliers',supplier],['Subject','Stock replenishment']],
    quote: [['Supplier',supplier],['Quote date',today],['RFQ','RFQ-0001'],['Payment terms','30 days']],
    order: [['Supplier',supplier],['Order date',today],['Delivery location','Main Store'],['Status','Open']],
    expected: [['Supplier',supplier],['Expected delivery',today],['Delivery location','Main Store'],['Status','Partially Received']],
    receive: [['Supplier',supplier],['Received date',today],['Purchase order','PO-0001'],['Delivery note','DN-0001']],
    invoice: [['Supplier',supplier],['Invoice date',today],['Goods received note','GRN-0001'],['Payment terms','30 days']],
    return: [['Supplier',supplier],['Return date',today],['Goods received note','GRN-0001'],['Reason','Damaged goods']],
    payment: [['Supplier',supplier],['Supplier invoice','INV-0001'],['Payment date',today],['Method','Bank Transfer'],['Reference','BANK-0001'],['Status','Partially Paid']],
  };
  const meta = <dl className="print-meta">{fields[type].map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
  if (type === 'expected') return <>{meta}<ExpectedItems lines={lines} notes="Deliver to the main store."/></>;
  const rate = region.registered ? region.vatRate : 0;
  const net = lines.reduce((sum, item) => sum + item.cost * item.qty, 0);
  const vat = Math.round(net * rate / 100);
  if (type === 'payment') return <>{meta}
    <PaperSummary notes="Part payment by bank transfer.">
      <div className="print-totals">
        <p>{uiText('ui.Invoice_amount') + ' '}<b>{money(net + vat)}</b></p>
        <p>{uiText('ui.Payment_amount') + ' '}<b>{money(200000)}</b></p>
        <p>{uiText('ui.Current_invoice_balance') + ' '}<b>{money(net + vat - 200000)}</b></p>
      </div>
    </PaperSummary>
  </>;

  const priced = type !== 'request' && type !== 'rfq';
  const totals = {quote:'Total Quotation', order:'Total Order Value', receive:'Total Receipt Value',
    invoice:'Total Invoice Value', return:'Total Return Value'};
  return <>
    {meta}
    <table className="plain-table">
      <thead><tr><th>{uiText('ui.Product_Item_2')}</th><th>{uiText('ui.Stock_location')}</th>
        <th>{type === 'return' ? uiText('ui.Returned') : type === 'receive' || type === 'invoice' ? uiText('ui.Received') : uiText('common.quantity')}</th>
        {priced ? <><th>{uiText('ui.Unit_cost')}</th><th>{uiText('common.amount')}</th></> : <th>{uiText('ui.Unit')}</th>}</tr></thead>
      <tbody>{lines.map(item => <tr key={item.sku}>
        <td><PaperProduct sku={item.sku} name={item.name}/></td><td>{item.location}</td><td>{item.qty}</td>
        {priced ? <><td>{money(item.cost)}</td><td>{money(item.qty * item.cost)}</td></> : <td>{item.unit}</td>}
      </tr>)}</tbody>
    </table>
    <PaperSummary notes={type === 'return' ? 'Packaging damaged in transit.' : 'Stock replenishment for the shop.'}>
      <div className="print-totals">
        {priced ? <>
          <p>{uiText('pos.cart.subtotal') + ' '}<b>{money(net)}</b></p>
          <p>{uiText('ui.VAT_3')}{rate}%) <b>{money(vat)}</b></p>
          <p>{totals[type]} <b>{money(net + vat)}</b></p>
        </> : <p>{uiText('ui.Total_items') + ' '}<b>{lines.length}</b></p>}
      </div>
    </PaperSummary>
  </>;
}

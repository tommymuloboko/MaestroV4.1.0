import { uiText, useUiLanguage } from '@/lib/i18n';
import { useMemo, useRef, useState } from 'react';
import { Alert, Button, Group, Modal, NativeSelect, TextInput } from '@mantine/core';
import { IconPrinter } from '@tabler/icons-react';
import type { Book } from '../stockroom';
import { supplierStatement } from '../supplierStatement';
import { BusinessPaper, printPaper, StatementBody } from './BusinessPaper';

type Props = {
  book: Book;
  station: string;
  currency: string;
  day: string;
  audit: string;
  canPrint: boolean;
  close: () => void;
};

export function SupplierStatement({book, station, currency, day, audit, canPrint, close}: Props) {
  useUiLanguage();
  const paper = useRef<HTMLElement>(null);
  const [name, select] = useState(book.suppliers[0]?.name || '');
  const [from, start] = useState(day.slice(0, 8) + '01');
  const [to, end] = useState(day);
  const [error, warn] = useState('');
  const supplier = book.suppliers.find(s => s.name === name);
  const valid = !!supplier && !!from && !!to && from <= to;
  const rows = useMemo(() => {
    if (!valid) return null;
    try {
      return supplierStatement(book, name, from, to);
    } catch {
      return null;
    }
  }, [book, name, from, to, valid]);

  return <Modal opened onClose={close} centered size={900} title={uiText('ui.Supplier_Statement')}>
    <Group align="flex-end" mb="md" gap="sm">
      <NativeSelect label={uiText('ui.Supplier')} flex="1 1 190px" value={name} onChange={e => select(e.target.value)}
        data={book.suppliers.map(s => s.name)}/>
      <TextInput type="date" label={uiText('ui.From')} value={from} max={to} onChange={e => start(e.target.value)}/>
      <TextInput type="date" label={uiText('ui.To')} value={to} min={from} onChange={e => end(e.target.value)}/>
      {canPrint && <Button color="#c90049" leftSection={<IconPrinter size={17}/>} disabled={!rows}
        onClick={() => {
          warn('');
          if (paper.current) void printPaper(paper.current).catch(() => warn('Unable to print the supplier statement.'));
        }}>{uiText('common.print')}</Button>}
    </Group>
    {error && <Alert color="red">{error}</Alert>}
    {supplier && rows ? <div style={{overflowX:'auto'}}>
      <BusinessPaper ref={paper} documentType="supplierStatement" station={station}
        title={uiText('ui.Supplier_Statement')} number={from + ' – ' + to} audit={audit}>
        <StatementBody party={[name, supplier.code].filter(Boolean).join(' · ')} currency={currency}
          details={[supplier.address, supplier.email, supplier.tpin].filter(Boolean).join(' · ')}
          rows={rows} note="The closing balance is the amount owed to the supplier."/>
      </BusinessPaper>
    </div> : <Alert color="orange">{valid ? uiText('ui.Check_the_supplier_records_before_printing') : uiText('ui.Choose_a_supplier_and_a_valid_date_range')}</Alert>}
  </Modal>;
}

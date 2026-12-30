import { uiText, useUiLanguage } from '@/lib/i18n';
import { createContext, useContext, type CSSProperties, type ReactNode, type Ref } from 'react';
import { printHtml } from '@/lib/utils/print';
import { accents, copyForPrint, defaults, logoSource, readDesign, type DocumentDesign, type DocumentType } from '@/features/settings/documentDesign';
import styles from './businessPaper.css?inline';

const PaperDesign = createContext(defaults);

type Props = {
  ref?: Ref<HTMLElement>;
  station: string;
  title: string;
  number: string;
  children: ReactNode;
  audit: ReactNode;
  className?: string;
  documentType?: DocumentType;
  design?: DocumentDesign;
};

// Keep the document's identity, audit information and amounts separate from its presentation.
export function BusinessPaper({ref, station, title, number, children, audit, className = '', documentType, design = readDesign(documentType)}: Props) {
  useUiLanguage();
  return <PaperDesign.Provider value={design}>
    <style>{styles}</style>
    <article ref={ref} className={'business-paper ' + className} data-document={documentType} data-layout={design.layout}
      style={{'--paper-accent': accents[design.accent]} as CSSProperties}>
      <header className="business-letterhead">
        <div>
          {design.showLogo && <img className="document-logo" src={logoSource(design)} alt=""/>}
          <h1>{station}</h1>
          {design.details && <p className="paper-details">{design.details}</p>}
        </div>
        <div className="paper-heading">
          <h2>{design.uppercase ? title.toUpperCase() : title}</h2>
          <b>{number}</b>
        </div>
      </header>
      {children}
      {design.showSignature && <div className="paper-signature">
        <span>{uiText('ui.Signature')}</span><span>{uiText('common.date')}</span>
      </div>}
      {design.footer && <p className="paper-footer">{design.footer}</p>}
      <div className="print-footer">{audit}</div>
    </article>
  </PaperDesign.Provider>;
}

export function PaperProduct({sku, name}: {sku: string; name?: string}) {
  const {showSku} = useContext(PaperDesign);
  return <>
    {showSku && name && name !== sku && <small className="paper-sku">{sku}</small>}
    <b>{name || sku}</b>
  </>;
}

export function PaperSummary({children, notes}: {children?: ReactNode; notes?: string}) {
  useUiLanguage();
  const {terms} = useContext(PaperDesign);
  return <div className="paper-summary" style={!children ? {gridTemplateColumns:'1fr'} : undefined}>
    <div>
      {notes && <><strong>{uiText('common.notes')}</strong><p className="print-note">{notes}</p></>}
      {terms && <><strong>{uiText('ui.Terms_conditions')}</strong><p className="paper-terms">{terms}</p></>}
    </div>
    {children}
  </div>;
}

type StatementProps = {
  party: string;
  currency: string;
  details?: string;
  rows: (string | number | null)[][];
  note?: string;
};

export function StatementBody({party, currency, details, rows, note}: StatementProps) {
  useUiLanguage();
  return <>
    <dl className="print-meta">
      <div><dt>{uiText('banking.colAccount')}</dt><dd>{party}</dd>{details && <dd>{details}</dd>}</div>
      <div><dt>{uiText('ui.Currency')}</dt><dd>{currency}</dd></div>
    </dl>
    <table className="statement-lines">
      <thead><tr>{['Date', 'Description', 'Reference', 'Debit', 'Credit', 'Balance'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>
        {row.map((v, j) => <td key={j}>{typeof v === 'number' ?
          v.toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2}) : v}</td>)}
      </tr>)}</tbody>
    </table>
    <PaperSummary notes={note}/>
  </>;
}

type DeliveryLine = {sku: string; name?: string; location: string; qty: number; pending: number};

export function ExpectedItems({lines, notes}: {lines: DeliveryLine[]; notes?: string}) {
  useUiLanguage();
  return <>
    <table>
      <thead><tr>{['Product / Item','Stock location','Ordered','Received','Outstanding'].map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{lines.map((l, i) => <tr key={i}>
        <td><PaperProduct sku={l.sku} name={l.name}/></td><td>{l.location}</td>
        <td>{l.qty}</td><td>{l.qty - l.pending}</td><td>{l.pending}</td>
      </tr>)}</tbody>
    </table>
    <PaperSummary notes={notes}><div className="print-totals">
      <p>{uiText('ui.Outstanding_quantity') + ' '}<b>{lines.reduce((n, l) => n + l.pending, 0)}</b></p>
    </div></PaperSummary>
  </>;
}

export async function printPaper(node: HTMLElement) {
  const copy = await copyForPrint(node);
  await printHtml('<!doctype html><meta charset="utf-8"><style>' + styles +
    '@page{size:A4;margin:14mm}body{margin:0;padding:0}</style>' + copy.outerHTML);
}

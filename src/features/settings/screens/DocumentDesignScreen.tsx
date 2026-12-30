import { uiText } from '@/lib/i18n';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Group, Switch, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import {
  IconCheck, IconChevronRight, IconFileInvoice, IconPhoto, IconPrinter,
  IconFiles, IconRestore, IconUpload,
} from '@tabler/icons-react';
import { useStationConfig } from '@/hooks/useStationConfig';
import { paths } from '@/routes/paths';
import { BusinessPaper, printPaper } from '@/features/inventory/screens/BusinessPaper';
import { ReceiptPaper, printReceipt } from '@/features/fuelPos/screens/SalesReceipt';
import type { Entry } from '@/features/fuelPos/screens/register';
import {
  accents, defaults, designFor, documentIds, documentTypes, editDesign, layouts, loadLogo, logoSource,
  readDesignBook, saveDesignBook, textLimit, type DocumentDesign, type DocumentType,
} from '../documentDesign';
import { SampleDocument } from './SampleDocument';
import './documentDesign.css';

const layoutHints: Record<DocumentDesign['layout'], string> = {
  Modern: 'Colour accents and a highlighted total',
  Classic: 'Traditional serif type and a ruled heading',
  Compact: 'Tighter spacing for longer item lists',
  Executive: 'Structured panels for details and totals',
  Minimal: 'Fine lines for ink-friendly printing',
  Bold: 'Solid colour letterhead and total',
  Elegant: 'Centred letterhead and serif type',
};

function sampleSale(): Entry {
  return {
    id: 'SAMPLE-001', action: 'Sale', shift: 'S001', cashier: 'Sample cashier',
    time: new Date().toISOString(), lines: [{id:'1', name:'Unleaded', pump:1,
      litres:10, qty:1, price:35000, attendant:'Sample attendant'}],
    value:35000, discount:0, reason:'Sample', parts:[{method:'Cash',value:35000,ref:''}],
  };
}

export function DocumentDesignScreen() {
  const { t } = useTranslation();
  const { stationName, regional } = useStationConfig();
  const station = stationName || 'Maestro Station';
  const [saved, setSaved] = useState(readDesignBook);
  const [book, setBook] = useState(saved);
  const [type, selectType] = useState<DocumentType>('order');
  const [shared, setShared] = useState(false);
  const receipt = type === 'receipt';
  const statement = type === 'supplierStatement' || type === 'customerStatement';
  const scope = shared ? undefined : type;
  const draft = designFor(book, scope);
  const selected = documentTypes[type];
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sale] = useState(sampleSale);
  const preview = useRef<HTMLElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(book) !== JSON.stringify(saved);
  const update = (change: Partial<DocumentDesign>) => setBook(previous => editDesign(previous, scope, change));

  async function upload(image: File) {
    setBusy(true);
    setError('');
    try {
      update({logo: await loadLogo(image), showLogo: true});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the logo.');
    } finally {
      setBusy(false);
    }
  }

  function save() {
    setError('');
    try {
      saveDesignBook(book);
      setSaved(book);
      notifications.show({color: 'teal', message: 'Document design saved for ' + station + ' on this device.'});
    } catch {
      setError('Could not save the design on this device. Check storage space or try a smaller logo.');
    }
  }

  async function print() {
    if (!preview.current) return;
    setError('');
    setBusy(true);
    try {
      await (receipt ? printReceipt : printPaper)(preview.current);
    } catch {
      setError('Could not open the print dialog. Check the printer and try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="design-page">
    <div className="design-top">
      <div>
        <Link to={paths.settings}>{t('nav.settings')} <IconChevronRight size={14}/></Link>
        <h1>{t('nav.documentDesign')}</h1>
        <p>{station} · {dirty ? uiText('ui.Unsaved_changes_Save_includes_all_edited_designs') : uiText('ui.Settings_for_this_device')}</p>
      </div>
      <Group gap="xs">
        {dirty && <Button variant="subtle" color="pink" disabled={busy}
          onClick={() => {setBook(saved); setError('');}}>{uiText('ui.Discard_changes')}</Button>}
        <Button variant="default" disabled={busy || (!shared && !book.overrides[type])} leftSection={<IconRestore size={17}/>}
          onClick={() => {update(shared ? defaults : book.shared); setError('');}}>
          {shared ? uiText('ui.Restore_defaults') : uiText('ui.Use_shared_design')}
        </Button>
        <Button color="#c90049" disabled={busy || !dirty} leftSection={<IconCheck size={18}/>} onClick={save}>{uiText('ui.Save_design')}</Button>
      </Group>
    </div>
    {error && <Alert color="red" role="alert">{error}</Alert>}
    <div className="design-columns">
      <section className="design-controls">
        <label className="design-document">{uiText('ui.Document_type')}<select aria-label={uiText('ui.Document_type')} value={type} disabled={busy}
            onChange={e => selectType(e.target.value as DocumentType)}>
            {['Procurement', 'Statements', 'Point of sale'].map(group =>
              <optgroup key={group} label={group}>
                {documentIds.filter(id => (id === 'receipt' ? 'Point of sale' :
                  id.endsWith('Statement') ? 'Statements' : 'Procurement') === group).map(id =>
                  <option key={id} value={id}>{documentTypes[id].label}{book.overrides[id] ? ' ' + uiText('ui.Custom') : ''}</option>)}
              </optgroup>)}
          </select>
        </label>
        <div className="design-types" role="group" aria-label={uiText('ui.Edit_design_for')}>
          <button type="button" disabled={busy} aria-pressed={!shared} onClick={() => setShared(false)}><IconFileInvoice/>{uiText('ui.This_document')}</button>
          <button type="button" disabled={busy} aria-pressed={shared} onClick={() => setShared(true)}><IconFiles/>{uiText('ui.Shared_defaults')}</button>
        </div>
        <div className="design-fields">
          {shared && <p>{uiText('ui.Shared_settings_apply_to_every_document_except_fields_you_custom')}</p>}
          {!receipt && <>
            <div className="design-selects">
              <label>{uiText('ui.Layout')}<select value={draft.layout} onChange={e => update({layout:e.target.value as DocumentDesign['layout']})}>
                  {layouts.map(name => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label>{uiText('ui.Accent_colour')}<select value={draft.accent} onChange={e => update({accent:e.target.value as DocumentDesign['accent']})}>
                  {Object.keys(accents).map(name => <option key={name}>{name}</option>)}
                </select>
              </label>
            </div>
            <div className="design-colours" role="group" aria-label={uiText('ui.Accent_colour_palette')}>
              {Object.entries(accents).map(([name, colour]) =>
                <button key={name} type="button" style={{backgroundColor:colour}} title={name} aria-label={name}
                  aria-pressed={name === draft.accent} onClick={() => update({accent:name as DocumentDesign['accent']})}>
                  {draft.accent === name && <IconCheck size={16}/>}
                </button>)}
            </div>
            <p>{layoutHints[draft.layout]}</p>
            <label className="design-heading">{uiText('ui.Document_heading')}<select value={draft.uppercase ? 'upper' : 'title'} onChange={e => update({uppercase:e.target.value === 'upper'})}>
                <option value="title">{uiText('ui.Title_case')}</option>
                <option value="upper">{uiText('ui.UPPERCASE')}</option>
              </select>
            </label>
          </>}
          <div className="design-logo">
            <Switch color="pink" aria-label={uiText('ui.Show_logo')} checked={draft.showLogo}
              onChange={e => update({showLogo:e.currentTarget.checked})}/>
            {draft.showLogo ? <img src={logoSource(draft)} alt={uiText('ui.Station_logo')}/> : <IconPhoto size={32}/>}
            <div><h2>{shared ? uiText('ui.Shared_logo') : uiText('ui.Document_logo')}</h2><p>{uiText('ui.PNG_or_JPG_up_to_2_MB')}</p></div>
            <input hidden ref={file} type="file" accept="image/png,image/jpeg" aria-label={uiText('ui.Station_logo_file')}
              onChange={e => {
                const image = e.target.files?.[0];
                e.target.value = '';
                if (image) void upload(image);
              }}/>
            <Button size="xs" variant="default" disabled={busy} leftSection={<IconUpload size={15}/>}
              onClick={() => file.current?.click()}>{uiText('ui.Upload_logo')}</Button>
          </div>
          {draft.logo && <Button size="xs" variant="subtle" color="pink" disabled={busy}
            onClick={() => update({logo:'', showLogo:true})}>{uiText('ui.Use_Maestro_logo')}</Button>}
          {receipt ? <>
            <Textarea label={uiText('ui.Receipt_footer')} placeholder={uiText('ui.Thank_you_for_visiting')} rows={3} maxLength={160}
              value={draft.receiptFooter} onChange={e => update({receiptFooter:e.target.value})}/>
            <p>{uiText('ui.Applies_to_sales_receipts_and_fuel_ticket_copies_Thermal_receipt')}</p>
          </> : <>
            <div className="design-toggles">
              {!statement && type !== 'payment' && <label><input type="checkbox" checked={draft.showSku}
                onChange={e => update({showSku:e.target.checked})}/>{uiText('ui.Show_product_SKU')}</label>}
              <label><input type="checkbox" checked={draft.showSignature}
                onChange={e => update({showSignature:e.target.checked})}/>{uiText('ui.Show_signature_area')}</label>
            </div>
            <Textarea label={uiText('ui.Company_contact_registration_details')} rows={2} maxLength={textLimit} placeholder={uiText('ui.Address_phone_email_or_TPIN')}
              value={draft.details} onChange={e => update({details:e.target.value})}/>
            <Textarea label={uiText('ui.Terms_conditions')} rows={2} maxLength={textLimit} placeholder={shared ? uiText('ui.Default_terms_for_A4_documents') : 'Terms for ' + selected.label.toLowerCase()}
              value={draft.terms} onChange={e => update({terms:e.target.value})}/>
            <Textarea label={uiText('ui.Footer_message')} rows={1} maxLength={textLimit} placeholder={uiText('ui.Message_at_the_bottom_of_each_document')}
              value={draft.footer} onChange={e => update({footer:e.target.value})}/>
          </>}
        </div>
      </section>
      <section className="design-preview">
        <div className="design-preview-head">
          <h2>{shared ? uiText('ui.Shared_preview') : uiText('ui.Live_preview')} · {selected.title}</h2>
          <span>{receipt ? uiText('ui.80_mm_2') : 'A4'}</span>
          <Button variant="default" size="xs" disabled={busy} onClick={print} leftSection={<IconPrinter size={16}/>}>{uiText('ui.Print_sample')}</Button>
        </div>
        <div className="design-sheet">
          {receipt ? <ReceiptPaper ref={preview} design={draft} station={station} bill={{...sale,region:regional.region}}/> :
            <BusinessPaper ref={preview} station={station} design={draft} documentType={type}
              title={selected.title} number={selected.prefix + '-0001'}
              audit="Sample document · Maestro Station">
              <SampleDocument type={type}/>
            </BusinessPaper>}
        </div>
      </section>
    </div>
  </div>;
}

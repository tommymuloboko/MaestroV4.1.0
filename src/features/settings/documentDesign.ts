import { getSetting, setSetting } from '@/lib/storage/settings';
import lion from '@/assets/logo/station-lion.png';

// Maestro ERP's estimate designer palette and layout names.
export const accents = {
  Magenta: '#b91570', Blue: '#1759aa', Emerald: '#08754f', Slate: '#334155',
  Purple: '#7139a8', Teal: '#087477', Navy: '#243b70', Burgundy: '#8c2445',
  Orange: '#a3440b', Gold: '#80600b', Indigo: '#4845a2', Charcoal: '#30343b',
};
export const layouts = ['Modern', 'Classic', 'Compact', 'Executive', 'Minimal', 'Bold', 'Elegant'] as const;
export const textLimit = 2000;

export type DocumentDesign = {
  layout: typeof layouts[number];
  accent: keyof typeof accents;
  logo: string;
  showLogo: boolean;
  showSku: boolean;
  showSignature: boolean;
  uppercase: boolean;
  details: string;
  terms: string;
  footer: string;
  receiptFooter: string;
};

export const defaults: DocumentDesign = {
  layout: 'Modern', accent: 'Magenta', logo: '', showLogo: true,
  showSku: true, showSignature: true, uppercase: false,
  details: '', terms: '', footer: '', receiptFooter: '',
};

export const documentTypes = {
  request: {label: 'Purchase Requisitions', title: 'Purchase Requisition', prefix: 'PR'},
  rfq: {label: 'Requests for Quotation', title: 'Request for Quotation', prefix: 'RFQ'},
  quote: {label: 'Supplier Quotations', title: 'Supplier Quotation', prefix: 'SQ'},
  order: {label: 'Purchase Orders', title: 'Purchase Order', prefix: 'PO'},
  expected: {label: 'Expected Deliveries', title: 'Expected Delivery', prefix: 'PO'},
  receive: {label: 'Goods Received Notes', title: 'Goods Received Note', prefix: 'GRN'},
  invoice: {label: 'Supplier Invoices', title: 'Supplier Invoice', prefix: 'INV'},
  return: {label: 'Purchase Returns', title: 'Purchase Return', prefix: 'PRN'},
  payment: {label: 'Supplier Payments', title: 'Supplier Payment', prefix: 'PAY'},
  supplierStatement: {label: 'Supplier Statements', title: 'Supplier Statement', prefix: 'SUP'},
  customerStatement: {label: 'Customer Statements', title: 'Customer Statement', prefix: 'CUS'},
  receipt: {label: 'POS Receipt', title: 'POS Receipt', prefix: 'POS'},
} as const;
export type DocumentType = keyof typeof documentTypes;
export const documentIds = Object.keys(documentTypes) as DocumentType[];
type Overrides = Partial<Record<DocumentType, Partial<DocumentDesign>>>;
export type DesignBook = {shared: DocumentDesign; overrides: Overrides};

const key = 'document_design_v1';
function sanitize(saved: Partial<DocumentDesign>): DocumentDesign {
  return {
    layout: saved.layout && layouts.includes(saved.layout) ? saved.layout : defaults.layout,
    accent: saved.accent && Object.hasOwn(accents, saved.accent) ? saved.accent : defaults.accent,
    showLogo: saved.showLogo !== false,
    showSku: saved.showSku !== false,
    showSignature: saved.showSignature !== false,
    uppercase: saved.uppercase === true,
    logo: typeof saved.logo === 'string' && /^data:image\/(png|jpeg);base64,/.test(saved.logo) ? saved.logo : '',
    details: typeof saved.details === 'string' ? saved.details.slice(0, textLimit) : '',
    terms: typeof saved.terms === 'string' ? saved.terms.slice(0, textLimit) : '',
    footer: typeof saved.footer === 'string' ? saved.footer.slice(0, textLimit) : '',
    receiptFooter: typeof saved.receiptFooter === 'string' ? saved.receiptFooter.slice(0,160) : '',
  };
}

// Existing station designs remain the defaults. Only store fields changed for
// a document so that a shared logo or contact update still reaches the others.
function differences(design: DocumentDesign, shared: DocumentDesign) {
  return Object.fromEntries(Object.entries(design).filter(([field, value]) =>
    shared[field as keyof DocumentDesign] !== value)) as Partial<DocumentDesign>;
}

export function readDesignBook(): DesignBook {
  const stored = getSetting<Partial<DocumentDesign> & {overrides?: Overrides} | null>(key, null);
  const shared = sanitize(stored ?? {});
  const overrides: Overrides = {};
  for (const id of documentIds) {
    const fields = stored?.overrides?.[id];
    if (!fields) continue;
    const custom = differences(sanitize({...shared, ...fields}), shared);
    if (Object.keys(custom).length) overrides[id] = custom;
  }
  return {shared, overrides};
}

export function designFor(book: DesignBook, id?: DocumentType): DocumentDesign {
  return id ? {...book.shared, ...book.overrides[id]} : book.shared;
}

export function readDesign(id?: DocumentType) {
  return designFor(readDesignBook(), id);
}

export function editDesign(book: DesignBook, id: DocumentType | undefined, change: Partial<DocumentDesign>): DesignBook {
  const shared = id ? book.shared : {...book.shared, ...change};
  const overrides = {...book.overrides};
  if (id) overrides[id] = {...overrides[id], ...change};
  for (const type of documentIds) {
    if (!overrides[type]) continue;
    const custom = differences({...shared, ...overrides[type]}, shared);
    if (Object.keys(custom).length) overrides[type] = custom;
    else delete overrides[type];
  }
  return {shared, overrides};
}

export function saveDesignBook({shared, overrides}: DesignBook) {
  setSetting(key, {...shared, overrides});
}

export const logoSource = (design: DocumentDesign) => design.logo || lion;

export async function loadLogo(file: File) {
  if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    throw new Error('Choose a PNG or JPEG logo up to 2 MB.');
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('This logo could not be opened. Try another image.');
  });
  try {
    const scale = Math.min(1, 480 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    image.close();
  }
}

// Electron prints from a separate local document, so bundled image paths need embedding.
export async function copyForPrint(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement;
  const source = node.querySelector('img');
  if (source && !source.src.startsWith('data:')) {
    await source.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = Math.round(256 * source.naturalHeight / source.naturalWidth);
    canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
    copy.querySelector('img')!.src = canvas.toDataURL();
  }
  return copy;
}

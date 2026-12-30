# Procurement in Maestro POS and Maestro Lite

This review covers the ten Maestro Lite procurement pages. It compares the original application code in `C:\My PC\Devs\Maestro Pos Software\react-app` with the current Lite inventory screens and stockroom rules. It describes implemented behavior. It does not contain supplier records, prices from a live database or bank details.

## Document flow

1. Register the supplier and products.
2. Raise a purchase requisition for the items needed. Original POS checks spending limits and budgets when the requester submits it.
3. Invite suppliers to quote, record their replies and select a winning bid. Direct ordering is also available.
4. Issue a purchase order (PO). Its delivery date and outstanding quantities drive delivery tracking.
5. Record each delivery on a goods received note (GRN). This is when accepted goods increase stock.
6. Match the supplier invoice against the order and delivery. Record returns or credits as needed.
7. Record payments against the outstanding balance. Retain the supplier statement and payment references for reconciliation.

## 1. Suppliers

**Lite page** `/inventory/supplier` · **Original POS** Suppliers, Prices & Terms, Supplier Accounts

The original supplier form records name, contact person, telephone, email, TPIN, address, country, city, payment terms in days, bank, branch, account name and account number. The buyer can also create a supplier from a purchase order. Separate screens maintain agreed item prices and supplier credit limits and show balances, ageing and statements.

**Lite today.** The supplier form captures name, contact person and phone. The supplier then becomes available for product setup, RFQs and direct POs. The original bank details, tax fields and negotiated terms are absent from this form.

**Source** `src/pages/Party.jsx:58–87`, `electron/procure.cjs:62–85,362–385`, `electron/purchasing.cjs:458–501`.

## 2. Purchase Requisitions

**Lite page** `/inventory/request` · **Original POS** Procure to Pay → Requisitions

The requester enters a department, required date, notes and one or more lines with an item or description, quantity and estimated cost. Drafts and rejected requests can be edited. Submission checks category budgets and approval limits. An eligible request can be approved automatically or sent to a manager or administrator. Rejection requires an explanation. A blocking budget exception requires an explicit override and justification. Each line must be linked to a product before conversion.

The recorded states are draft, submitted, approved, rejected, converted and cancelled. An approved requisition can lead to competitive quotations or a direct PO. A configured sourcing threshold can require a reason for proceeding directly.

**Lite today.** One stock-tracked SKU, destination, quantity and reference per request. The request can feed an RFQ immediately. The stockroom does not implement the original approval queue or budget check.

**Source** `src/pages/Procure.jsx:47–133`, `electron/procure.cjs:146–280`.

## 3. Requests for Quotation

**Lite page** `/inventory/rfq` · **Original POS** Procure to Pay → RFQs

Original POS starts from an approved requisition, invites at least two distinct suppliers and optionally sets a closing date. Each supplier receives the same item list for comparison. The RFQ groups replies, identifies complete bids and can be awarded or cancelled. Creating an RFQ has no stock effect.

**Lite today.** Select a requisition, one supplier and a deadline. Repeat for each additional supplier. A duplicate invitation for the same request and supplier is blocked. Lite allows the process to proceed with one supplier.

**Source** `src/pages/Procure.jsx:134`, `electron/procure.cjs:262–361`.

## 4. Supplier Quotations

**Lite page** `/inventory/quote` · **Original POS** Quotations, Quote Compare and RFQ replies

Original POS records line prices, lead time, payment terms and validity. The comparison tools can match imported product lines and compare prices by item. An RFQ award requires a price on every line. Choosing a more expensive bid or awarding with fewer than two complete bids requires a reason of at least five characters. Awarding creates a PO, closes competing offers and links the requisition to the resulting order.

**Lite today.** Select an RFQ and enter the supplier quote number and unit cost. Each invitation accepts one quotation. Selecting it in Purchase Orders carries forward its cost. Lite prevents two winning orders against the same requisition.

**Source** `src/pages/Quotations.jsx`, `src/pages/QuoteCompare.jsx`, `electron/purchasing.cjs:29–200`, `electron/procure.cjs:281–349`.

## 5. Purchase Orders

**Lite page** `/inventory/order` · **Original POS** Purchase Orders

Original POS accepts a supplier, expected delivery date, notes, currency, exchange rate and multiple product lines with quantities and unit costs. The approval policy checks the order total and category limits. An order can open immediately or await approval. Only open or partially received orders can be received. Cancellation is restricted to open orders and orders awaiting approval.

**Lite today.** Select an existing quote or choose Direct purchase and provide SKU, supplier, quantity, unit cost and destination. Enter the delivery date. Placing an order creates no stock. Lite records a single SKU per order and does not run the original order-value approval policy.

**Source** `src/pages/PurchaseOrders.jsx`, `electron/service.cjs` functions `createPo` and `cancelPo`, `electron/supplierops.cjs:111–124`.

## 6. Expected Deliveries

**Lite page** `/inventory/expected` · **Original POS** Purchase order lines and supplier delivery performance

Original POS stores the expected date on the PO and tracks ordered quantity, delivered quantity and lines closed short. The expected date also contributes to supplier reliability reporting. I found this functionality within the order and supplier screens rather than a separate Expected Deliveries screen in the original navigation.

**Lite today.** This is a calculated list with order number, supplier, product, destination, outstanding units and expected date. Outstanding units equal ordered units minus all linked receipt quantities. Partial receipts leave the order visible. Fully received orders leave the list. A purchase return does not automatically reopen the order.

**Source** `src/App.jsx:127–135`, `src/pages/PurchaseOrders.jsx:235`, `electron/service.cjs:921–989`, `electron/supplierops.cjs:47`. Lite calculation in `src/features/inventory/stockroom.ts:34–40`.

## 7. Goods Received Notes

**Lite page** `/inventory/receive` · **Original POS** Purchase Orders → Receive and Goods Received

Original POS captures the delivery note, invoice reference, receipt notes, accepted and damaged quantities, damage notes, batch, expiry and unit costs. It supports landed costs, receipt exchange rates and serial or IMEI capture where required. Extra quantities require explicit acceptance. A buyer can close the remaining shortfall. Accepted units enter tracked stock. Damaged units count towards delivery but stay out of saleable stock. The PO becomes partial or received.

**Lite today.** Select an outstanding PO and enter quantity, batch, optional expiry and delivery note. Lite rejects expired goods and quantities above the remaining order. It creates a stock lot at the order cost and destination. The form has no separate damage, over-delivery acceptance or short-close controls.

**Source** `src/pages/PurchaseOrders.jsx:199–206`, `src/pages/GoodsReceived.jsx`, `electron/service.cjs:921–997`.

## 8. Supplier Invoices

**Lite page** `/inventory/invoice` · **Original POS** Supplier Invoices and Procure to Pay → Matching

Original POS supports invoice number, supplier, invoice and due dates, receipt link, amounts, tax and currency. It checks for duplicate supplier invoice numbers, receipt ownership and prior invoicing of the same GRN. Terms can calculate the due date. Matching checks the invoice against purchasing and receiving records, with configurable tolerances, suspected duplicates and payment holds. A manager can release exceptions. Payments must be reversed before changing a paid invoice total or voiding it.

**Lite today.** Select a GRN and enter invoice number and due date. Amount follows the receipt quantity and cost. Lite blocks duplicate receipt billing and repeated invoice numbers for the same supplier. The invoice changes the payable balance without adding stock a second time.

**Source** `src/pages/SupplierInvoices.jsx`, `electron/purchasing.cjs:201–281`, `electron/procure.cjs:386–519`.

## 9. Purchase Returns

**Lite page** `/inventory/return` · **Original POS** Supplier Credit Notes

Original POS supports damaged goods, short deliveries, physical returns, price corrections and other credits. The credit can reference a supplier, GRN and invoice. It records the date, reason, amount, tax, notes and item lines. A physical return can remove tracked units from stock. Damage and shortage claims do not remove stock because those units were never accepted. Credits can be applied against invoices.

**Lite today.** Select the receipt, quantity and reference. Lite removes available units from the original receipt lot and reduces the related payable using the receipt cost. Where an invoice exists, the return value cannot exceed the unpaid balance. A fully paid invoice therefore needs a separate credit workflow that this Lite form does not provide.

**Source** `src/pages/SupplierCredits.jsx`, `electron/purchasing.cjs:372–457`.

## 10. Supplier Payments

**Lite page** `/inventory/payment` · **Original POS** Supplier Accounts, Supplier Invoices and Supplier Payments & Scores

Original POS supports cash, bank transfer, mobile money, cheque and card. Payment details include amount, payment date, reference and notes. Payments can be partial or full. A supplier-level payment allocates across eligible base-currency invoices in due-date order. Foreign-currency invoices have a separate settlement calculation. The original system supports reversals, ageing, payment schedules, bank matching and configurable holds on unmatched invoices.

**Lite today.** Select the invoice and enter the amount already paid and a unique payment reference. The form rejects overpayment and repeated references. It requires station payment access. Saving records an external payment and does not transfer funds.

**Source** `src/pages/SupplierAccounts.jsx`, `src/pages/SupplierInsights.jsx`, `electron/purchasing.cjs:282–371,458–501`, `electron/supplierops.cjs:19–46`, `electron/procure.cjs:490–591`.

## Worked example

Suppose a buyer orders 100 units at K20 each. The following example assumes no tax, freight or currency adjustment. Each row shows the position after the action. The quantities refer only to this order.

| Action | Still expected | Saleable units | Unpaid invoice |
|---|---:|---:|---:|
| Place order | 100 | 0 | — |
| Receive 60 good units | 40 | 60 | — |
| Invoice the 60 received units | 40 | 60 | K1,200 |
| Return 5 units and apply K100 credit | 40 | 55 | K1,100 |
| Record K700 payment | 40 | 55 | K400 |
| Pay the remaining K400 | 40 | 55 | K0 |

The final 40 units are still expected even after the first invoice is settled. If those 40 arrive later, they generate a new GRN. If five units arrived damaged in the first delivery, original POS could record them as damaged during receipt and avoid a second stock deduction.

## Code reference

Original POS references above are relative to `C:\My PC\Devs\Maestro Pos Software\react-app`. The original navigation is in `src/App.jsx`. The Lite comparison uses `src/features/inventory/screens/Stockroom.tsx` for forms and lists, `src/features/inventory/stockroom.ts` for posting and balances, and `src/features/inventory/stockroomData.ts` for station and device storage.

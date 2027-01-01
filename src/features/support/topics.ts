export type Topic = {
  id: string
  group: string
  title: string
  menu: string
  route: string
  intro: string
  steps: string[]
  tip: string
}

export const topics: Topic[] = [
  {
    id:'overview', group:'Getting started', title:'Read the dashboard', menu:'Dashboard', route:'/dashboard',
    intro:'Check which station and period you are viewing before you compare sales or act on an alert.',
    steps:[
      'Confirm the station name at the top. If you have access to several stations, select the name to switch.',
      'Choose Today, 7 days or 30 days. For specific dates, open the calendar and apply a range.',
      'Read Total Fuel Sales, Fuel Sold and Transactions together. Use Sales by fuel grade and Sales by pump to find the source of a change.',
      'Check Needs attention for current issues. Select Customize to choose the panels you want to see.',
    ],
    tip:'The example shows 18 transactions for the selected period. Pump and tank warnings reflect current conditions even when you select earlier dates.',
  },
  {
    id:'pos', group:'Getting started', title:'Take a payment', menu:'Cashier POS', route:'/pos-terminal',
    intro:'Collect payment for the right pump ticket, shop items or a combined sale.',
    steps:[
      'Match the pump, product, attendant, litres and amount under Unpaid Fuel. Select the correct ticket to add it to Current Sale.',
      'Choose Shop to add shop items. For a named or account customer, use Select Customer and check the account before charging it.',
      'Review the items and Total Payable. Choose the actual payment method. For Split Payment, check that the parts cover the total.',
      'Choose Accept Payment and complete the prompts. Verify the receipt and confirm the ticket has cleared. Use Reprint for another copy.',
    ],
    tip:'If a customer is still deciding, use Hold Sale and later Recall Sale. Check the existing ticket before attempting a payment again.',
  },
  {
    id:'customers', group:'Getting started', title:'Set up a customer', menu:'Customers / Customer Overview', route:'/customers/overview',
    intro:'Create one record for each customer so the cashier can link sales to the right account.',
    steps:[
      'Open View register and search for the customer by name or account number. Check for an existing record first.',
      'Select New Customer. Enter the customer name, contact details and the correct account type.',
      'For a credit or prepaid customer, review the account terms or available balance. Use Vehicles & Drivers to maintain fleet details.',
      'Save and find the record in Customer Register. Use Customer Statements to review sales, payments and the balance over a period.',
    ],
    tip:'If a customer cannot pay on account, check the account status and available credit or prepaid balance before retrying.',
  },
  {
    id:'pumps', group:'Pumps & tanks', title:'Check pump status', menu:'Pumps / Pump Status', route:'/monitoring/pumps',
    intro:'Find the pump involved in a sale or check which pumps have stopped reporting.',
    steps:[
      'Select Refresh and check the counts for Online, Dispensing, Offline and Idle.',
      'Choose a status or fuel grade to narrow the list. Match the pump number and product to the customer’s ticket.',
      'Check Last Sale, Amount and Last used. Open Pump Transactions to confirm the individual ticket and time.',
      'If a pump stays offline, record its number and last update for the station supervisor.',
    ],
    tip:'Idle means the pump is online but currently free. An offline pump may have an out-of-date last sale.',
  },
  {
    id:'tanks', group:'Pumps & tanks', title:'Read tank levels', menu:'Tank Monitoring / Live Tank Monitoring', route:'/monitoring/tanks',
    intro:'Review product height, available fuel, empty space and recent alarms for a tank.',
    steps:[
      'Select Tanks and match the tank number to the product. Check the time of the reading.',
      'Read Product Height in millimetres and Product Volume in litres. Ullage is the empty space remaining in the tank.',
      'Compare the water height and temperature with recent readings. Use Trends to change the time period.',
      'Open Deliveries for recent receipts or Alarms to investigate a warning. Record the tank and time when reporting a discrepancy.',
    ],
    tip:'An automatic tank gauge (ATG) supplies the automatic reading. Check the reading time before comparing it with a manual dip.',
  },
  {
    id:'charts', group:'Pumps & tanks', title:'Set up a strapping table', menu:'Tank Monitoring / Tank Strapping Tables', route:'/tank-stock/charts',
    intro:'A strapping table converts a measured height into litres for one specific tank.',
    steps:[
      'Find the tank and inspect its active chart and height range. Choose Add Strapping Table or Replace for a new version.',
      'Select the registered tank. Enter the capacity in litres manually and check the tank reference, product and calibration dates.',
      'Enter the certified height and volume pairs, or use Template and import the completed CSV or Excel file. Set the approved tolerance and settling time.',
      'Select Validate Table. Correct any flagged points. Save Draft for review or Save & Activate when the approved data is ready.',
    ],
    tip:'Use the calibration certificate for that tank. Only enable linear interpolation when approved. A reading outside the chart range cannot be converted.',
  },
  {
    id:'dips', group:'Pumps & tanks', title:'Record a manual dip', menu:'Tank Monitoring / Manual Tank Dips', route:'/tank-stock/manual',
    intro:'Enter a measured height, check the calculated litres and compare them with the automatic gauge.',
    steps:[
      'Choose the correct tank and product. Check its chart version and the permitted height range.',
      'Enter Manual dip and Water dip in millimetres. Choose the reason, such as Routine, Shift or Delivery.',
      'Compare Calculated stock with the ATG reading and its timestamp. Add remarks explaining a variance when requested.',
      'Select Save Dip. Verify the entry under Dip History and review outstanding differences in Tank Reconciliation.',
    ],
    tip:'Manual minus ATG gives the variance. A negative value means the calculated manual volume is below the gauge volume.',
  },
  {
    id:'delivery', group:'Pumps & tanks', title:'Register a fuel delivery', menu:'Fuel Deliveries / Delivery Register', route:'/fuel-deliveries',
    intro:'Track a tanker delivery from the supplier note through the opening and closing readings.',
    steps:[
      'Select Register Delivery. Enter the supplier, delivery reference, truck and expected quantity for each product.',
      'Record the quality check results from your station’s inspection. Resolve any blocking warning with the responsible supervisor.',
      'Review Opening dips and Allocate tanks. Verify the product, receiving tank and expected litres before the authorized approval.',
      'Follow the register through Offloading and Closing checks. Compare expected and received litres, explain differences and verify the Reconciled status.',
    ],
    tip:'Use this register for bulk fuel. For goods received against a purchase order, open Procurement and choose Expected Deliveries.',
  },
  {
    id:'attendants', group:'Attendants & RFID', title:'Add a fuel attendant', menu:'Attendants / Attendants', route:'/attendants',
    intro:'Create an attendant and link a pump access tag in a single form.',
    steps:[
      'Select New Attendant and enter the full name. Add phone, email, national registration card (NRC) and country details where available.',
      'Confirm the Active setting. A fuel attendant uses the tag for pump sales and does not need a software login or role.',
      'Choose Use Existing Tag for an available card, Enroll New Tag for a reader scan, or Scan or Type Number for manual entry.',
      'Check the selected number, add the start date or notes and select Create Attendant. Verify the name and tag together in the list.',
    ],
    tip:'If the card is missing from the available list, check RFID Tags for an existing assignment or an inactive status.',
  },
  {
    id:'enrollment', group:'Attendants & RFID', title:'Enroll a new RFID card', menu:'Attendants / Tag Enrollment', route:'/tag-enrollment',
    intro:'Register a new card from the enrollment reader and associate it with an attendant.',
    steps:[
      'Check the reader name and connection status. Use Test Connection if the reader does not show Connected.',
      'Tap one card. Match the number and scan time in Pending Scans. Choose Register, or Dismiss to discard the wrong scan.',
      'Verify the tag number including any leading zeros. Choose the attendant, then add a label and notes if needed.',
      'Select Register Tag and verify that the number appears beside the correct attendant in the register.',
    ],
    tip:'A pending scan is waiting for registration. Check the assigned list before scanning the card again.',
  },
  {
    id:'tags', group:'Attendants & RFID', title:'Review assigned tags', menu:'Attendants / RFID Tags', route:'/management/rfid-tags',
    intro:'Check which cards are in use and find an available card for a new attendant.',
    steps:[
      'Search by tag number, label or attendant. Use Assigned or Unassigned to check who holds a card.',
      'Check the status and Assigned To column. Active and assigned describe different things. A working card may still be unassigned.',
      'Use the pencil or the row menu to review the tag and permitted changes. Confirm the owner before changing an assignment.',
      'Clear the search and verify the updated assignment. Use Export if you need a copy of the filtered register.',
    ],
    tip:'When a card is lost, identify its exact number and notify the person responsible for pump access before issuing a replacement.',
  },
  {
    id:'catalogue', group:'Shop & stock', title:'Add a product', menu:'Products & Inventory / Product Catalogue', route:'/inventory/product',
    intro:'Set up a shop item with a unique code, selling price and opening stock.',
    steps:[
      'Select Add Product. Enter the product name, item code (SKU) and optional barcode. Search for an existing item first.',
      'Choose a category, unit of measure and supplier. Enter the cost and selling price and check the displayed VAT calculation.',
      'For a physical item, confirm Track stock, Opening stock and Reorder level. Use the service option only for items with no stock.',
      'Choose Save product. Search the catalogue for the item, then check the opening units in Stock Overview.',
    ],
    tip:'Opening units go into Shop at the entered cost. If the same units are already on a goods receipt, avoid counting them a second time.',
  },
  {
    id:'stock', group:'Shop & stock', title:'Check stock and reorder levels', menu:'Products & Inventory / Stock Overview', route:'/inventory/overview',
    intro:'Identify items running low and trace how a quantity changed.',
    steps:[
      'Review Products, Available Units, Reorder Needed and Open Orders. Filter the list to Reorder to focus on items at or below minimum.',
      'Find the product and compare On hand with Shop available. Check Expiry & Batch Tracking if the available quantity is lower.',
      'Use Stock Movements to trace receipts, sales and transfers. Check open orders before raising another request.',
      'Record a location change through Stock Transfers. Use Stock Take for a physical count and Stock Adjustments for an authorized correction.',
    ],
    tip:'Shop availability excludes expired stock. Check the location and batch before correcting an apparent shortage.',
  },
  {
    id:'suppliers', group:'Procurement', title:'Register a supplier', menu:'Procurement / Suppliers', route:'/inventory/supplier',
    intro:'Create an active supplier record before inviting quotations or raising an order.',
    steps:[
      'Search Supplier List by name or code to avoid a duplicate. Choose Add Supplier for a new business.',
      'Enter the supplier name, code and category. Confirm the status is Active for a supplier you intend to use.',
      'Add the contact person, phone, email and address. Record the tax number, payment terms and any verified bank details.',
      'Select Save Supplier. Find the supplier again and check the contact and payment terms before placing an order.',
    ],
    tip:'If the supplier does not appear in an order or quotation, check the active status and which suppliers were invited.',
  },
  {
    id:'request', group:'Procurement', title:'Submit a purchase requisition', menu:'Procurement / Purchase Requisitions', route:'/inventory/request',
    intro:'A purchase requisition (PR) records the items a department needs and why.',
    steps:[
      'Select New Requisition. Verify the date, requester and department. Enter a specific purpose such as replenishing shop drinks.',
      'Use Add Item for each product or Bulk Upload for a list. Check each product, stock location, quantity and unit of measure.',
      'Add any remarks and an optional PDF, JPG or PNG up to 5 MB. Select Submit Requisition and note the PR number.',
      'Use View on the saved row to open the PR document. An authorized reviewer can check and approve it for quotations.',
    ],
    tip:'Bulk Upload adds item rows. The attachment field stores supporting documents on the current device.',
  },
  {
    id:'rfq', group:'Procurement', title:'Request supplier prices', menu:'Procurement / Requests for Quotation', route:'/inventory/rfq',
    intro:'Use an approved PR to prepare a request for quotation (RFQ) for one or more suppliers.',
    steps:[
      'Choose New RFQ and select the purchase requisition. Check the item count and total quantity. Use View PR to confirm the source.',
      'Review the RFQ date, quotation deadline and subject. Choose individual suppliers or the option for all registered suppliers.',
      'Check the imported products, specifications, quantities and units. Enter the delivery location and any instructions.',
      'Choose Create RFQ. Open the saved document and verify the suppliers before sharing it through your usual purchasing process.',
    ],
    tip:'A missing PR may still be pending approval, already ordered or out of eligible items. Check its status before creating another one.',
  },
  {
    id:'quote', group:'Procurement', title:'Record a supplier quotation', menu:'Procurement / Supplier Quotations', route:'/inventory/quote',
    intro:'Enter the supplier’s offer against its RFQ so you can compare prices and terms.',
    steps:[
      'Choose Record Quotation. Select the RFQ and the supplier that submitted the offer.',
      'Enter the supplier’s quote number, quote date and validity date. Check the imported RFQ lines against the offer.',
      'Enter each unit cost. Check the extended amounts, VAT and total. Record payment terms, delivery lead time and any exclusions.',
      'Save the quotation. Compare offers for the same request and check validity before using a quotation on a purchase order.',
    ],
    tip:'If a supplier is missing, check who was invited on the RFQ. An expired or rejected quote cannot supply an order.',
  },
  {
    id:'order', group:'Procurement', title:'Create a purchase order', menu:'Procurement / Purchase Orders', route:'/inventory/order',
    intro:'Create a purchase order (PO) directly or use a quotation to load the supplier and quoted lines.',
    steps:[
      'Select New PO. For a quoted order, set Order Source to Supplier Quotation and choose the valid quote. For a direct order, choose Direct Purchase and the supplier.',
      'Confirm Order Date and Expected Delivery. Check the imported products, quantities and costs or add the direct purchase items.',
      'Verify the stock and delivery locations. Compare the subtotal, VAT and total with the approved offer and enter any instructions.',
      'Select Create Purchase Order. Find the PO number under Expected Deliveries when the goods arrive.',
    ],
    tip:'Use Import from PR/RFQ when ordering from outstanding requested items. Confirm the required quantities before creating the PO.',
  },
  {
    id:'receive', group:'Procurement', title:'Receive goods against a PO', menu:'Procurement / Expected Deliveries', route:'/inventory/expected',
    intro:'Record what arrived and create a goods received note (GRN) for the supplier invoice.',
    steps:[
      'Find the outstanding PO and select Receive Goods. Match the supplier, delivery note and ordered quantities with the delivery.',
      'Enter the receipt date, delivery note number, receiver and any batch or expiry details.',
      'Enter the actual Received Qty for each line. Enter zero for an item that did not arrive. Check the receiving location and add any shortage notes.',
      'Check the receipt total and select Receive Goods. Verify the GRN under Goods Received Notes. Outstanding units remain on the order.',
    ],
    tip:'PO-0002 in the example orders 24 waters, 12 juices and 6 colas. If only 10 juices arrived, enter 10 and leave 2 outstanding.',
  },
  {
    id:'invoice', group:'Procurement', title:'Record a supplier invoice', menu:'Procurement / Supplier Invoices', route:'/inventory/invoice',
    intro:'Match the invoice with the goods actually received before recording the amount payable.',
    steps:[
      'Select Record Invoice and choose the unbilled GRN. Use View GRN to check the supplier, delivery reference and quantities.',
      'Enter the supplier’s invoice number, invoice date and payment due date. Verify the payment terms.',
      'Compare each unit cost and line amount with the supplier invoice. Investigate a difference before posting.',
      'Add a reference, notes or a supporting invoice file. Select Record Invoice and verify the resulting balance.',
    ],
    tip:'In the screenshot, GRN-0003 covers 42 units. The subtotal of K222.00 plus K35.52 VAT gives K257.52 due.',
  },
  {
    id:'returns', group:'Procurement', title:'Return goods to a supplier', menu:'Procurement / Purchase Returns', route:'/inventory/return',
    intro:'Link a return to the original receipt to identify the goods and their unit costs.',
    steps:[
      'Choose New Return and select the GRN. Confirm the supplier and the received products with View GRN.',
      'Enter the return date and select the reason. Keep only the affected items and enter the quantity being returned on each line.',
      'Confirm the return quantities and total value. Add notes describing the condition or delivery issue.',
      'Select Return Goods, then check the return number, remaining stock and supplier balance against the supplier’s credit document.',
    ],
    tip:'Use the original GRN to check previous returns. A quantity already returned cannot be returned again.',
  },
  {
    id:'payment', group:'Procurement', title:'Record a supplier payment', menu:'Procurement / Supplier Payments', route:'/inventory/payment',
    intro:'Apply a payment to the correct outstanding supplier invoice and verify the remaining balance.',
    steps:[
      'Choose Record Payment. Select the invoice and confirm the supplier name, invoice amount and outstanding balance.',
      'Enter the amount actually paid. For a partial payment, check the remaining balance before continuing.',
      'Confirm the payment date, reference and method. Add any details needed to match the payment with the bank or cash record.',
      'Select Record Payment. Check the payment reference and confirm the updated balance under Supplier Invoices.',
    ],
    tip:'Record Payment documents a payment made through your normal payment process. Check the payment list before entering a transaction again.',
  },
  {
    id:'shifts', group:'Shifts & accounts', title:'Review a station shift', menu:'Shift Management / Station Shifts', route:'/station-shifts',
    intro:'Check the shift, attendants and fuel totals before starting the closing process.',
    steps:[
      'Locate the Open row and confirm the shift ID and start time. Use Details to review the correct shift.',
      'Compare Active Attendants and Fuel Sold with the shift records. Investigate missing or unassigned sales.',
      'Use X-Read for a running summary. Review outstanding tickets with the cashier before selecting End Shift.',
      'After closing, find the completed shift in Reconciliation and compare each payment method with the recorded amounts.',
    ],
    tip:'An X-Read lets you review totals while work continues. Opening a summary does not close the shift.',
  },
  {
    id:'closing', group:'Shifts & accounts', title:'End a shift', menu:'Top bar / End Shift', route:'/station-shifts',
    intro:'Work through the four closing checks and confirm the handover only when the readings agree.',
    steps:[
      'Open End Shift and review the unpaid tickets going to Attendant Cash-Up. Finish dispensing and clear any open carts or held sales.',
      'In Pump Readings, verify each closing meter against its opening reading. Investigate unexpected differences.',
      'In Tank Readings, enter manual closing dips in millimetres. Check calculated volume, ATG height, ATG volume, water and variance. Enter any required remarks.',
      'In Review & Close, check pump totals, tank stock and the handover message. Confirm only when you are ready for the next shift shown.',
    ],
    tip:'In Attendant Cash-Up, select a name to review tickets across pumps. Enter each person’s collections and explain any shortage or overage.',
  },
  {
    id:'dayend', group:'Shifts & accounts', title:'Run day end', menu:'Shift Management / Run Day End', route:'/run-day-end',
    intro:'Review the entire business day after the individual shifts have been checked.',
    steps:[
      'Confirm the station, business day and scheduled closing time. Select Refresh status to load current results.',
      'Run the checks and review open shifts, fuel tickets, shop sales, payments, meters, stock and deliveries.',
      'Resolve outstanding items on their original screens. Return to day end and run the checks again.',
      'Review the final totals and confirmation carefully. Confirm only for the intended business day, then check the closing report status.',
    ],
    tip:'Running checks keeps the business day open. Final confirmation locks the records and prepares the next day.',
  },
  {
    id:'holders', group:'Shifts & accounts', title:'Manage Fuel POS account holders', menu:'Accounts / Account Holders', route:'/fuel-pos',
    intro:'Set up a prepaid or postpaid fuel account on this device. Total Outstanding includes only postpaid balances.',
    steps:[
      'Search for the company or account number first. If the account exists, select its pencil to edit it.',
      'For a new account, open New Account if the form is hidden. Check the suggested number, choose the account type and enter the company name.',
      'Add the contact and billing details. Enter the opening balance for Prepaid or the credit limit and payment terms for Postpaid.',
      'Check the billing cycle and status, then select Create Account or Save Changes. Use the type tabs and status filter to narrow the list before exporting.',
    ],
    tip:'Settle the balance before changing account type. To keep a record of a former customer, edit the account and select Closed.',
  },
  {
    id:'debtors', group:'Shifts & accounts', title:'Manage legacy debtors', menu:'Accounts / Legacy Debtors', route:'/debtors',
    intro:'Check existing station debtors and balances here. Prepaid and postpaid Fuel POS accounts have a separate register under Account Holders.',
    steps:[
      'Search for the company or account number. Use Active or Inactive and the balance filter to narrow the list before exporting.',
      'To add a debtor, open New Account Holder if the form is hidden. Check the suggested number and enter the company or surname, status and contact details.',
      'Enter the opening amount owed once. Check the credit limit and billing cycle, then select Create Account Holder. Older servers keep the cycle on this device.',
      'Use the pencil to edit. Select the blue account number for settings, vehicles, drivers and recent fuel transactions. Closing a debtor retains the balance.',
    ],
    tip:'If the station cannot confirm an opening balance, check the saved account before making any adjustment. Creating it again could duplicate the debt.',
  },
  {
    id:'accounts', group:'Shifts & accounts', title:'Review the accounts overview', menu:'Accounts / Accounts', route:'/fuel-pos/accounts',
    intro:'Review sales, expenses, net profit and cash positions over the same period.',
    steps:[
      'Choose the date range at the top. Read the sales and expense figures with the previous-period comparisons.',
      'Use Income & Expenses or Profit & Loss to see changes across the period. Check the split by payment method.',
      'Open the cash and bank register to inspect balances. Review Receivables for customers and Payables for suppliers.',
      'Use Transactions to trace an entry and Reports for the supporting statement. Keep the period consistent when comparing screens.',
    ],
    tip:'The cash and bank balance includes earlier activity. It can differ from the net profit earned during the selected period.',
  },
  {
    id:'chart', group:'Shifts & accounts', title:'Manage the chart of accounts', menu:'Accounts / Accounts / Chart of Accounts', route:'/fuel-pos/accounts',
    intro:'Find an account by code or name and check how transactions are classified.',
    steps:[
      'Choose Chart of Accounts. Search by code or name, then filter by account type and active status.',
      'Check Account Groups for an existing group of the right type. Choose New Account when a separate account is required.',
      'Enter a unique code and name, select the type and group, and save. Find the new account again to verify its classification.',
      'Use Opening Balances for the initial setup and Journal Entries to review subsequent postings. Check the affected balances after saving.',
    ],
    tip:'If a code already exists, review the existing account first. A second opening balance can distort the starting position.',
  },
  {
    id:'expenses', group:'Shifts & accounts', title:'Record an expense', menu:'Accounts / Expenses', route:'/accounts/expenses',
    intro:'Record an operating expense and find it later by its reference, description or category.',
    steps:[
      'Under Record an Expense, enter a description that identifies the purchase or service, such as Generator service.',
      'Choose the category and date. Enter the amount in the displayed currency and compare it with the receipt.',
      'Select Add Expense once. Check that the new reference and amount appear in All Expenses.',
      'Use the period tabs or search to locate an entry. Use the pencil for a permitted correction, or Export for the filtered list.',
    ],
    tip:'The table total reflects the filtered results. The summary cards use their own time periods. A locked business day restricts edits.',
  },
  {
    id:'banking', group:'Shifts & accounts', title:'Select shifts for banking', menu:'Accounts / Banking', route:'/banking',
    intro:'Identify the completed shifts whose cash will be counted together.',
    steps:[
      'Set From, To, Station and Shift Status. Choose Find Shifts.',
      'Confirm each shift number, manager and time. Compare Expected Cash with Cash Counted and check the variance status.',
      'Select the intended shifts. Review the selection count and combined totals at the bottom.',
      'Choose Continue to Count Cash. Verify the shift shown before entering any denomination counts.',
    ],
    tip:'For FT-20260502-01 in the example, total sales are K28,450.00 and expected cash is K17,350.00. Card, mobile and account sales are separate.',
  },
  {
    id:'count', group:'Shifts & accounts', title:'Count cash and prepare a deposit', menu:'Accounts / Banking / Count Cash', route:'/banking',
    intro:'Count notes and coins by denomination, then compare the physical cash with the expected amount.',
    steps:[
      'Confirm the shift details and Expected Cash. Enter the number of pieces for each denomination using the quantity field or plus and minus controls.',
      'Check the row totals and Grand Total. Compare Cash Counted with Expected Cash. Recount and investigate any variance.',
      'Use Print Cash Count when a paper count sheet is needed. When the checks allow it, select Save & Continue to Banking.',
      'At Prepare Deposit, verify the selected shifts, destination bank, amount and reference against the deposit details before recording it.',
    ],
    tip:'For three K100 notes, enter 3 in Counted Qty. The row total is K300.00. Reset clears the count you are entering.',
  },
  {
    id:'reports', group:'Reports', title:'Find and export a report', menu:'Reports / Reports Overview', route:'/reports',
    intro:'Choose a report and period before printing or sharing the results.',
    steps:[
      'Expand Reports. Use Reports Overview to start with sales totals, or choose a report for shifts, pumps, tanks or attendants.',
      'Set the Date & Time Range and any available station, shift, product or payment filters. Confirm the period in the report.',
      'Check totals and the detail rows. A dash can indicate an unavailable figure. Review the report scope before interpreting it as zero.',
      'Use Print, Excel, PDF or CSV if available for your role. Verify the title and date range in the exported copy.',
    ],
    tip:'For a difference in reported sales, compare the same station, period and transaction types. Fuel and shop sales can appear in different reports.',
  },
  {
    id:'date', group:'Reports', title:'Set a date and time range', menu:'Reports / Cash Variance Report', route:'/reports/cash-variance',
    intro:'Filter an entire day or focus on the hours of a single shift.',
    steps:[
      'Set the station and shift if the report offers those filters. Open Date & Time Range.',
      'Choose a preset such as Today, Yesterday or Last 7 Days. For exact dates, choose Custom Range and select both dates on the calendar.',
      'Set the From and To times. For a shift that ends after midnight, choose the following day as the end date.',
      'Read Selected Range, choose Apply and check the updated report. Choose Cancel to keep the original period.',
    ],
    tip:'For a missing late sale, check whether the report ends before the ticket time or on the wrong day.',
  },
  {
    id:'transactions', group:'Reports', title:'Trace an attendant sale', menu:'Reports / Attendant Transactions', route:'/reports/attendant-transactions',
    intro:'Match a fuel sale with the attendant, RFID tag, pump and ticket time.',
    steps:[
      'Set Period From and Period To, then narrow the times around the transaction.',
      'Search by attendant, tag, pump or fuel. Use Tagged or Untagged to isolate the records you need.',
      'Compare the ticket number, pump, product, litres, price and amount. Check both the start and end times.',
      'For an unassigned sale, record its ticket details and check the card in RFID Tags. Export or print the filtered result if permitted.',
    ],
    tip:'Tagged / Total describes the filtered records. An untagged ticket alone does not identify the operator.',
  },
  {
    id:'financial', group:'Reports', title:'Read accounting reports', menu:'Accounts / Accounts / Reports', route:'/fuel-pos/accounts',
    intro:'Open a financial statement and check how its figures relate to the reporting period.',
    steps:[
      'In Accounts, choose Reports and set the required date range. Review the sales, expense and net profit totals.',
      'Open Profit & Loss for revenue and expenses. Use Balance Sheet for balances as of the period end.',
      'Review Cash Flow for movements in funds and Sales Tax (VAT) for the recorded output and input amounts.',
      'Use Trial Balance to inspect individual accounts. Trace unexpected balances to the underlying transactions and journal entries.',
    ],
    tip:'Check whether a report covers a period or shows a balance as of a particular date. The two views answer different questions.',
  },
  {
    id:'questions', group:'Reports', title:'Ask a station question', menu:'Smart Questions', route:'/smart-questions',
    intro:'Get a quick answer about fuel sales, cashier activity, tanks or equipment.',
    steps:[
      'Choose a suggested question or enter a question in the search field. Include a period, such as the current shift.',
      'Select Ask. Check the answer and the filters beneath it, including the dates, status and grouping.',
      'Read the scope note to see which records the answer includes. If nothing matches, check the station and widen the period.',
      'Select All Reports to find a detailed report when you need individual records or an export.',
    ],
    tip:'The illustrated answer counts six unpaid pump tickets, three Diesel and three Unleaded. Shop sales are excluded from that question.',
  },
  {
    id:'users', group:'Administration', title:'Manage employee access', menu:'Settings / User Management', route:'/settings/users',
    intro:'Give employees the access required for their work at the correct station.',
    steps:[
      'Search User Management for the employee first. For pump-only staff, choose Add Fuel Attendant and assign an RFID tag.',
      'For a software user, select Add Employee. Complete the account details, choose the role and confirm assigned stations.',
      'Review Roles & Permissions, Station Access and any Approval Rules with the station administrator before saving changes.',
      'Confirm that the user is active at the intended station. Review Audit Logs when investigating unexpected access changes.',
    ],
    tip:'A missing menu can reflect the employee’s role. Cashier-only accounts stay in Cashier POS. Share the PDF with staff who work only at the terminal.',
  },
  {
    id:'design', group:'Administration', title:'Customize a document or receipt', menu:'Settings / Document Design', route:'/settings/document-design',
    intro:'Set up a common appearance or customize one procurement document, statement or POS receipt.',
    steps:[
      'Choose a Document type. Select This document for one template or Shared defaults for common settings.',
      'Choose the layout, accent colour and heading style. Upload a PNG or JPG logo up to 2 MB and enter the contact details.',
      'Check available fields, terms and footer text. Review Live preview and use Print sample to check the layout on the target paper.',
      'Choose Save design. Open a real document on the same device to confirm the result. Use shared design to return a template to the common settings.',
    ],
    tip:'The settings apply to this device. A different till may need its own logo, receipt layout and printer settings.',
  },
  {
    id:'backup', group:'Administration', title:'Back up device records', menu:'Settings / Backup & Restore / Create Backup', route:'/settings/data-backup',
    intro:'As a station administrator, save a password-protected copy of the records held on this device.',
    steps:[
      'Check the station, Demo or Live indicator, and On this device list. Complete outstanding work before taking the backup.',
      'Choose Create Backup. Enter and confirm a password of at least 10 characters. Keep it separately from the file.',
      'Include procurement attachments if needed. Available PDF, JPG and PNG files can be included up to 64 MB combined.',
      'Select Download Backup and check that the .maestro file was saved. Keep another copy away from this computer and test it with Preview Restore.',
    ],
    tip:'A device backup covers local records. The shared Live PostgreSQL database requires a separate server backup. Keep separate copies for each till.',
  },
  {
    id:'restore', group:'Administration', title:'Restore a device backup', menu:'Settings / Backup & Restore / Restore Backup', route:'/settings/data-backup',
    intro:'Preview a saved file before replacing records for the same station.',
    steps:[
      'Close other Maestro windows. Choose Restore Backup, select a trusted .maestro file and enter the password used when it was created.',
      'Choose Preview Restore. Check the source date and review the new, replaced, unchanged and skipped entries. Stop if the list is unexpected.',
      'Download the recovery copy and verify it was saved. Keep the file password. Confirm the changes and choose Restore Backup.',
      'Select Reload Maestro. Check recent transactions, totals and documents before resuming work. Keep the recovery file until verification is complete.',
    ],
    tip:'Demo and Live files stay separate. If a backup will not open, verify the station, file and password. A lost backup password cannot be reset.',
  },
  {
    id:'migration', group:'Administration', title:'Import older Maestro data', menu:'Settings / Backup & Restore / Migrate Data', route:'/settings/data-backup',
    intro:'Use the existing MaestroV4.1.0 profile or a supported JSON export to upgrade local records.',
    steps:[
      'Back up the current records. For a same-folder upgrade, sign in using the same Windows user, Maestro profile, company and station.',
      'Choose Migrate Data and Scan This Installation. For an older inventory or device export, choose Select file, then Preview Import.',
      'Review the counts. Duplicates stay in place. Conflicts and locked expenses are skipped. A linked stock book needs an empty device register.',
      'Choose a recovery password, save the recovery copy and confirm Apply Migration. Reload Maestro and compare the imported entries with the source.',
    ],
    tip:'If nothing is found, check which profile made the original records. Copying the program folder alone does not move the profile or the shared station database.',
  },
]

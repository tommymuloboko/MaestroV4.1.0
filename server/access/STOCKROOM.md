# Maestro Fuel & Shop

## Installation

The desktop and the station API use the same inventory rules. Use the PostgreSQL integration in [README](README.md) to stage the station update in a separate folder for review. The installer compiles the TypeScript rules into access/stock-engine.cjs and stages the cashier routes, stockroom, permissions and SQL migration together. Back up the database before deployment. Restart the station API after installing the reviewed changes. Check that an authorized GET /api/handover/stock returns the expected station ID.

Existing device inventory stays under Previous device records. Reconcile opening counts before using live sales. The first station read imports existing maestro_pos_products once as Shop stock. Opening units with no recorded cost leave margins unknown. Subsequent reads and writes use maestro_stockroom. Do not maintain a second product list through direct SQL writes.

## Roles

Administrators have inventory access. Newly provisioned station managers can manage products, procurement and inventory. For existing custom roles, assign View station inventory or Manage products, stock and purchasing. Posting a supplier payment requires accounts.post and honors the existing supervisor rule. Cashier sales require pos.sell and an open shift.

## Older station servers

If both access and stockroom routes are absent (HTTP 404), users with inventory permissions can work with a separate catalogue labeled **Local inventory**. It lives in this app profile on this device, scoped to the server address, company and station. Shop Reports read those same records. Cashier sales, transfers to another station and supplier payments require the shared service. Access denials, connection failures and missing routes after a successful stockroom connection do not enable local mode.

Use **Export local records** to save a JSON copy before clearing app data, changing the server address or upgrading the station. After the update, the station book takes priority. The local export remains available to inventory managers in the same profile. Reconcile physical counts and existing POS stock before entering any local balances on the server. There is no automatic upload or merge.

## Product entry

Open **Products & Inventory → Product Catalogue → Add Product**. Enter a barcode or scan the packaging. Leave the SKU blank to generate a code. Existing SKUs are fixed so that stock, receipts and transfers remain linked. To edit an item, use the three dots on its card and choose **Edit product**.

Enter cost and markup, or enter a selling price directly. Check **Incl. VAT** if the amount already includes tax. The highlighted breakdown shows what the till will charge. The primary and optional second prices are stored inclusive of VAT. The till uses the primary price. The rate follows the station unless you choose a different percentage or clear **VAT applies**. Existing station exclusions still take precedence at checkout.

Choose or drop a JPEG, PNG or WebP file up to 12 MB. Maestro stores a compressed preview with the product and displays it in the catalogue and at the till. Keep the original file separately.

Opening units require a cost price and stock adjustment permission. They are recorded once in Shop. Use **Adjust stock** or receive a delivery for later changes. Services have no lots or reorder warnings. Product changes that also add a category, supplier, opening stock or change existing prices require the associated permissions.

## A first delivery

1. Create the product with a category, unit and retail price in the station currency. Enter quantities in whole selling units.
2. Add the supplier. Create a requisition, request quotations from suppliers and record their offers. Select a quotation in Purchase Orders or create a direct order. Each purchasing document covers one SKU.
3. Check Expected Deliveries and receive each batch separately using its delivery note. Record partial deliveries against the same order. Shop stock is available to Cashier POS. Warehouse receipts must first be transferred to Shop.
4. Match one invoice per receipt. The amount comes from received quantity and order cost. Returns credit the original receipt. Returns exceeding an unpaid balance require separate supplier credit handling. Record completed payments with their bank or cash reference. Maestro does not transmit funds or send RFQs externally.
5. Review Profitability and Shop & Inventory reports. Sales include VAT where applicable, less discounts. Batch cost uses earliest expiry first. Reconcile VAT separately before using margin for financial statements.

## Locations and stations

Shop and Warehouse exist by default. Add other locations in Warehouses. A station transfer requires both stations on the same database, access to both, and matching SKU, name and unit. Use the destination Shop or Warehouse and move stock locally from there. The receipt and issue commit in one transaction. The inventory page is scoped to the current station.

The service uses a JSONB ledger per station and serializes inventory changes under a row lock. Test with expected transaction volumes before high-volume deployment. Demo data is isolated in memory. Never use it for inventory balances.

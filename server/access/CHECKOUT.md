# Maestro station checkout

Use this package on the PC that hosts the PostgreSQL station-server-3001 API when a signed-in request to `GET /api/handover/pos` returns 404. The desktop may still show unpaid fuel from the pump report. That report cannot settle a ticket.

If the station already runs the full Maestro access integration, check the deployed version and reverse proxy routing for `/api/handover/*`. Installing a second checkout handler can conflict with that integration. An unsigned 401 alone does not verify that checkout is installed.

## Stage on the station server

Extract the ZIP outside the running server folder. In PowerShell from the extracted folder, replace the example path with the station service's actual source folder. Use a new output folder.

```powershell
node .\stageCheckout.cjs "C:\path\to\station-server-3001" ".\staged"
node --check .\staged\index.js
```

This creates a proposed index.js and maestro-checkout folder. The command leaves the deployed service untouched. Review the changes and test against a database copy with simulated tickets. Use the station's existing Node.js runtime (18 or later), bcrypt, jsonwebtoken, JWT_SECRET and primary PostgreSQL connection. The database role must be able to apply maestro-checkout/postgres.sql. The station must already be importing completed deliveries into pump_report_transactions.

## Roll out

1. Confirm the existing administrator or cashier has an active station assignment and a role with pos.sell. Confirm one open shift. Reconcile device-only drafts, cash movements and shop inventory before switching. Export any device inventory. It does not upload automatically.
2. During a maintenance window with no dispensing or transactions in progress, back up the service and database and stop the station API. From the extracted folder, run the command below with the actual path of the stopped service.

   ```powershell
   node .\stageCheckout.cjs --install "C:\path\to\station-server-3001"
   ```

   The installer checks the server layout and syntax, preserves the original index.js in a private backup folder and installs the checkout module. It prints the backup path. It does not start the API, confirm payments or change pump settings.

3. Restart the same API process. Check startup logs for migration errors. The standard server health response at `/api/health` now includes `"checkout": true`. If a signed-in request still gives 404, verify that the station hostname routes to the updated process, including the full `/api/handover` path.
4. In Cashier POS choose **Retry checkout**, or sign in again. Verify **Current Sale**, the open shift, unpaid tickets, prices, VAT settings and shared balances. Select the ticket again and confirm the tender before accepting payment. Do not re-enter an already settled payment.
5. If validation fails, keep tills closed. Stop the API and restore the saved index.js.original as index.js. Restart the API. Preserve any recorded payments and reconcile the database before resuming sales.

This package adds cashier and shared stock routes behind the existing station authentication middleware. Pump control, login and shift routes remain unchanged. Remove the checkout-only bootstrap when upgrading to the full station integration, which includes these routes.

## Customers

The Customers menu and Cashier POS use `/api/handover/customers` with the existing station session. Install the updated server and migration before enabling the live register. Demo keeps its own practice records. Use fictional identities, tags, PINs and files in Demo.

### Live setup

1. Back up the server and database and use the normal station rollout procedure. The full integration and the checkout package both include the customer engine and the PostgreSQL migration. Use a single authoritative writable PostgreSQL database for all stations in the company. Verify company and station IDs, currency, server time zone and the HTTPS connection. A separate copy of the database at each station cannot control shared balances.
2. Set `MAESTRO_CUSTOMERS_SHARED=1` on servers connected to that database. Restart the server using the site's normal procedure. The first customer write sets the company currency. The server rejects currency mismatches. Account spending requires a connection for every sale. No offline credit or prepaid queue is provided.
3. Check the Customers actions in role settings and assign them to existing custom roles. The administrator has full access. Cashiers on the new preset have lookup and balance permissions. Enable create, payments or top-ups for staff who need those actions. Use approval rules for a second person on credit limits, pricing, payments, refunds or account approvals. Restrict document and fleet editing to trusted staff. Review any existing device accounts or debtor records separately. There is no automatic transfer of their balances.
4. Register a customer, then choose Manage. New profiles start on cash terms. Configure the account and its restrictions, set a credit limit or record a deposit, then add price rules, credentials, vehicles and drivers. Amounts in the UI are in the company currency. Blank product and station lists allow all. Multiple names, registrations or IDs use commas. Monthly volume pricing applies to the next purchase after reaching the threshold. Loyalty redemptions reduce the sale at checkout. Points are consumed oldest first.
5. Select Customer at the till before accepting payment. Account uses the selected customer's credit or prepaid funds. A split purchase applies the balance check to the account portion. Use the payment provider's confirmation reference for externally settled payments. Maestro OTP payment is a recording method. Customer OTP and fuel orders are separately issued one-use credentials. No payment gateway or SMS service runs in this package.
6. Customer Reports includes account ageing, shifts, exceptions and the audit trail. Statements and invoices are generated for the displayed period. Use PDF or Excel for a file. Draft links depend on installed message handlers and a stored phone or email. WhatsApp requires an international phone number. The operator reviews and sends each message. For long statements, attach the exported PDF in the email client.

### Forecourt option

The eligibility check has no hardware effect. Live volume presets require the full station integration, the monitored controller service, an active assigned attendant, an open attendant shift, and both POS and pump permissions. The standalone checkout package does not authorise hardware.

Leave `MAESTRO_CUSTOMER_NOZZLES` unset unless the station operator has commissioned the controller and verified nozzle mappings, grade names and current prices. The optional JSON object maps the station UUID to an array of entries such as `{"pump":1,"nozzle":1,"product":"Diesel","price":3818}`. Prices use minor units per litre. Keep the configured prices in sync with the forecourt. The preset sends a volume only and never sets the pump price. Review the indicated retail price with the attendant before confirming.

A customer preset places a hold on the account before contacting the controller. A missing response leaves that hold in place. Check the actual pump and ticket before releasing a hold in the profile. Release does not stop a pump. The cashier must select the same customer and fleet details again if the cart is lost. Checkout revalidates the actual ticket and credentials. Any mismatch requires review.

### Data and verification

The company register stores profiles, limits, pricing, fleet data, documents, hashed live credentials and ledger events. The checkout transaction locks the company record, checks availability, records a unique journal reference and posts the sale and stock changes together. Keep database access, backups and document retention restricted. This shared-database integration does not replicate data into a separate Maestro Central installation. A separate deployment needs an agreed API, identity mapping and reconciliation of existing data.

Run `node --test src/features/customers/model.test.cjs` for account controls. The station integration suite uses a disposable PostgreSQL cluster and the station server source specified by `MAESTRO_SERVER`. Build the training file and use `scripts/check-demo.cjs --customers` under Electron for a simulated sale. The tests issue no physical pump commands.

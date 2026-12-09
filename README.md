# SmartDukaan — Smart Retail Shop Management & Billing System

SmartDukaan is a mobile-first retail shop management and point-of-sale (POS) application designed for small grocery and neighbourhood stores. It brings product management, barcode/QR workflows, billing, payments, stock visibility, expiry tracking and sales reporting into one workspace.

The project is built around a practical shop workflow: maintain inventory, scan or select products at the billing counter, calculate discounts, collect or defer payment, save bills and review business activity.

> **Project status:** Core application modules are implemented in the current project code. Before using this repository for a live shop, review the production-readiness notes below—particularly authentication integration, deployment security, backups and payment verification.

---

## Contents

- [Highlights](#highlights)
- [Technology Stack](#technology-stack)
- [Application Modules](#application-modules)
- [Billing Workflows](#billing-workflows)
- [Barcode and QR Workflows](#barcode-and-qr-workflows)
- [Inventory and Stock Rules](#inventory-and-stock-rules)
- [Database Design](#database-design)
- [Project Structure](#project-structure)
- [Local Setup](#local-setup)
- [Configuration](#configuration)
- [Running the Application](#running-the-application)
- [API Overview](#api-overview)
- [Important Business Rules](#important-business-rules)
- [Troubleshooting and Engineering Fixes](#troubleshooting-and-engineering-fixes)
- [Known Limitations and Production Checklist](#known-limitations-and-production-checklist)
- [Development Notes](#development-notes)

## Highlights

- Mobile-first dashboard with a dark navy/purple liquid-glass visual theme.
- Product catalogue with create, update, delete, search and category support.
- Inventory quantity, minimum-stock and inventory-value summaries.
- Camera-based barcode/QR scanning.
- External barcode catalogue lookup through multiple providers.
- QR label generation for saved inventory products.
- EAN-13-style barcode labels for loose products sold by weight or volume.
- POS billing cart with customer name, quantity editing and discounts.
- Cash, manually confirmed UPI and Pay Later checkout flows.
- Saved bills with invoice details and receipt actions.
- PDF receipt workflow and WhatsApp message sharing.
- Payment history and pending-payment visibility.
- Sales reports with date filtering and payment-method summaries.
- Expiry tracking and low-stock/out-of-stock notifications.
- Shop settings for shop identity, owner name, address, phone and UPI ID.

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | React, JavaScript, Vite |
| Routing | React Router |
| UI icons | Lucide React |
| Charts | Recharts |
| Camera barcode scanning | html5-qrcode |
| QR generation | qrcode.react and backend QR endpoint |
| Backend | Python, FastAPI |
| Data validation | Pydantic |
| ORM | SQLAlchemy |
| Database | SQLite |
| API communication | Fetch API / JSON REST endpoints |

## Application Modules

### 1. Owner Dashboard

The dashboard provides a quick overview of the shop, including:

- Total products and stock units.
- Low-stock product count.
- Inventory cost value based on purchase price and available stock.
- Product distribution by category.
- Shortcuts to common inventory operations.
- Owner and shop identity in the application header.

Dashboard figures are derived from saved application data rather than a static dashboard dataset.

### 2. Product Management

The Products module supports:

- Adding, editing and deleting products.
- Product name, category, brand and barcode/product code.
- Unit of measurement.
- MRP, purchase price and selling price.
- Available stock and minimum-stock threshold.
- Manufacturing and expiry dates.
- Product search and category filtering.
- Product QR-code generation.

Product data is stored in the SQLite `products` table.

### 3. QR Scanner and Barcode Lookup

The scanning workflow supports camera scanning and product-code lookup.

For an existing inventory product, the application can find the saved product and use it in the billing workflow.

For an unknown retail barcode, the backend can try multiple catalogue sources, including:

- OpenMRP India (when configured with a developer key).
- UPCitemdb.
- Open Food Facts.
- Open Beauty Facts.
- Open Pet Food Facts.
- Open Products Facts.

Catalogue coverage depends on the scanned barcode and the availability of each external provider. Product details such as MRP, manufacturing date and expiry date are not guaranteed to exist in public catalogues. Verify catalogue information against the physical product packaging before saving it.

### 4. Generate QR

The application can generate QR labels for products already registered in inventory. This is separate from the loose-product EAN-13 barcode label workflow.

### 5. New Billing / POS

The billing counter supports:

- Searching inventory products.
- Scanning a product barcode or QR code.
- Adding products to a cart.
- Editing quantities.
- Entering a customer name.
- Applying a percentage discount.
- Calculating subtotal, discount amount and grand total.
- Checking available stock before completing a sale.
- Proceeding to the payment collection step.

### 6. Loose-Product Barcode Labels

Loose goods such as rice, pulses or liquids often need to be sold in quantities smaller than one kilogram or litre.

SmartDukaan supports a separate loose-product barcode definition:

1. Create a loose-product label from the Products section.
2. Enter its name, category, pricing unit (`kg` or `litre`) and rate per unit.
3. Generate a unique EAN-13 barcode and print the label.
4. Attach the label to the loose-product container.
5. Scan the label at the billing counter.
6. Enter the customer's requested quantity in grams/kg or millilitres/litres.
7. The application converts the entered quantity to the saved pricing unit and calculates the line amount.
8. Add the item to the current bill.

Loose barcode definitions are stored separately from normal inventory products. They do not create a regular inventory product or deduct normal product stock.

The billing flow also supports a temporary loose item for an unregistered barcode. The operator can enter the item details and quantity for the current bill without saving it to the Products catalogue or the permanent loose-barcode definitions. The item is stored as a bill line when the sale is saved.

### 7. Discounts

The billing workflow accepts a discount percentage and calculates:

- Discount amount.
- Final amount payable.

The backend validates the discount percentage and calculates the saved sale totals.

### 8. Payments

The checkout supports three options:

| Method | Behaviour |
|---|---|
| Cash | Records the amount received and calculates change. |
| UPI | Displays the configured UPI payment workflow; the owner manually confirms receipt before the bill is marked paid. |
| Pay Later | Saves the bill as pending without creating a payment record. |

For Pay Later, the bill is saved with a pending status. Inventory stock for normal inventory items is deducted when the bill is saved, preventing the same stock from being sold again while payment is outstanding. The owner can collect payment later through the pending-bill/payment workflow.

**UPI is not automatically verified against a bank or payment gateway.** The current flow relies on manual confirmation by the shop owner.

### 9. All Bills and Receipts

The All Bills module provides access to saved invoices, their items, totals, status and payment information.

The receipt workflow supports:

- Viewing a saved bill.
- Printing or saving a receipt as PDF through the browser print flow.
- Sharing a prefilled bill summary through WhatsApp.

Actual PDF output depends on the browser's print/save-to-PDF support.

### 10. Payments

The Payments module displays recorded payment entries. Pending bills are distinct from completed payment records: a Pay Later bill is not represented as a successful payment until a Cash or UPI payment is recorded.

### 11. Sales Reports

The reporting endpoint and UI provide sales summaries based on saved bills, including:

- Date-range filtering.
- Paid and pending bill counts.
- Net sales from paid bills.
- Subtotal and discounts.
- Average paid bill value.
- Daily sales totals.
- Payment-method totals.
- Top product summaries.

**Sales revenue is not the same as profit.** A reliable profit report requires accurate purchase-cost history for the quantities sold. The current reporting logic should not be treated as a full accounting or tax report.

### 12. Expiry and Stock Alerts

The application includes expiry tracking for products with saved expiry dates, plus low-stock and out-of-stock indicators. Alert accuracy depends on product dates and stock levels being maintained correctly.

### 13. Shop Settings

Shop settings include:

- Shop name.
- Owner name.
- Shop address.
- Phone number.
- UPI ID.

The saved owner name is used in the application header/profile presentation. The UPI ID is used by the payment UI where applicable.

---

## Billing Workflows

### Regular inventory product

```text
Select or scan product
        |
        v
Validate available stock
        |
        v
Add product and quantity to cart
        |
        v
Apply discount (optional)
        |
        v
Create sale and deduct inventory quantity
        |
        v
Choose Cash / UPI / Pay Later
        |
        +------ Cash or confirmed UPI ------> Mark bill PAID
        |
        +------ Pay Later ------------------> Keep bill PENDING
        |
        v
Bill appears in All Bills
```

### Loose product

```text
Create loose barcode definition
        |
        v
Print and attach EAN-13 label
        |
        v
Scan at New Billing
        |
        v
Enter grams/kg or ml/litre
        |
        v
Convert quantity to kg/litre
        |
        v
Calculate amount from saved unit rate
        |
        v
Add loose item to cart
        |
        v
Save bill and complete/defer payment
```

A temporary loose item follows the same calculation and bill-line process, but its details are not saved as a reusable product or loose barcode definition.

## Inventory and Stock Rules

- Regular inventory products are checked against available stock before a sale is created.
- Regular product quantities are deducted when the sale is saved, including Pay Later sales.
- Loose barcode and temporary loose items are not linked to regular inventory stock and therefore do not deduct from the `products` table.
- Quantity and selling-price units must match. For example, a product priced at ₹70 per kg must use stock and billing quantities expressed in kg (or converted from grams).
- Enter manufacturing and expiry dates accurately; the application cannot infer missing dates from a barcode.

## Database Design

The backend uses SQLite with SQLAlchemy models.

| Table | Purpose |
|---|---|
| `shop_settings` | Shop and owner configuration, including UPI ID. |
| `products` | Regular inventory catalogue and stock. |
| `sales` | Invoice header, customer, totals, discount and status. |
| `sale_items` | Snapshot of each item sold on a bill. |
| `payments` | Recorded Cash/UPI payment details. |
| `loose_barcode_products` | Reusable loose-product barcode definitions and per-unit rates. |
| `owner_accounts` | Owner account records and password hashes for the backend authentication implementation. |
| `auth_sessions` | Hashed session tokens and expiry timestamps. |

The database file is created locally by the backend configuration. Back it up before upgrading or modifying the application.

## Project Structure

```text
SmartDukaan/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── models.py
│   │   └── schemas.py
│   ├── requirements.txt
│   └── create_owner.py          # Include if present in your local project
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Sidebar.jsx
│   │   │   ├── StatCard.jsx
│   │   │   └── Topbar.jsx
│   │   ├── pages/
│   │   │   ├── Billing.jsx
│   │   │   ├── Bills.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── ExpiryTracking.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Payments.jsx
│   │   │   ├── Products.jsx
│   │   │   ├── SalesReports.jsx
│   │   │   ├── Scanner.jsx
│   │   │   └── Settings.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── phase3.css
│   └── package.json
│
└── README.md
```

The exact local project may contain additional assets, CSS files or setup scripts. Keep your actual files when following this overview.

---

## Local Setup

### Prerequisites

- Python 3.10 or newer (the project has been developed/tested in a Python 3.12 environment).
- Node.js and npm.
- Git.
- A modern browser with camera access for barcode scanning.
- A webcam or mobile camera for scanning labels.

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/<your-repository>.git
cd SmartDukaan
```

Replace the repository URL and folder name with your actual GitHub repository details.

### 2. Set up the backend

Windows PowerShell:

```powershell
cd backend

python -m venv venv
.\venv\Scripts\Activate.ps1

pip install -r requirements.txt
```

If PowerShell blocks activation, use:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\venv\Scripts\Activate.ps1
```

### 3. Configure environment variables

If you use external barcode catalogue credentials, create a local `.env` file in the backend directory and add the provider key expected by your backend configuration.

Example:

```env
OPENMRP_API_KEY=your_api_key_here
```

Do not commit real API keys, passwords, session secrets or database files to GitHub.

### 4. Start the backend

From the `backend` directory:

```powershell
uvicorn app.main:app --reload
```

The API runs at:

```text
http://127.0.0.1:8000
```

FastAPI interactive documentation:

```text
http://127.0.0.1:8000/docs
```

### 5. Set up the frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Vite normally serves the frontend at:

```text
http://localhost:5173
```

### 6. Frontend API URL

The frontend API helper defaults to `http://localhost:8000`. To use another backend URL, configure:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Place frontend environment variables in `frontend/.env.local` and restart Vite after changing them.

---

## Configuration

### Shop details

After opening the application, configure the shop name, owner name, address, phone and UPI ID in Shop Settings.

### Barcode provider access

External barcode catalogues can return incomplete results or be temporarily unavailable. Some providers require a key. The application should allow manual correction when product details cannot be found.

### Camera access

Camera scanning requires browser permission. On deployed sites, browsers generally require a secure HTTPS context for camera access (localhost is treated specially during development).

---

## API Overview

The FastAPI application currently exposes the following main route groups:

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Backend health check. |
| `GET`, `PUT` | `/api/settings` | Read and update shop settings. |
| `GET` | `/api/products` | List/search products. |
| `GET` | `/api/products/categories` | Product categories. |
| `GET` | `/api/products/summary` | Inventory summary. |
| `POST` | `/api/products` | Create product. |
| `GET` | `/api/products/{id}` | Read product. |
| `PUT` | `/api/products/{id}` | Update product. |
| `DELETE` | `/api/products/{id}` | Delete product. |
| `GET` | `/api/products/scan/{code}` | Find saved product by code. |
| `GET` | `/api/barcode/lookup/{code}` | Look up a barcode in external catalogues. |
| `POST` | `/api/barcode/scan/{code}` | Look up and save a catalogue result to inventory. |
| `POST` | `/api/products/{id}/qr-code` | Generate a product QR code. |
| `POST` | `/api/loose-barcodes` | Create a reusable loose-product barcode definition. |
| `GET` | `/api/loose-barcodes/{barcode}` | Retrieve a loose-product barcode definition. |
| `POST` | `/api/sales` | Create a bill. |
| `GET` | `/api/sales` | List saved bills. |
| `GET` | `/api/sales/{id}` | Retrieve a bill and its items. |
| `POST` | `/api/sales/{id}/payment` | Record Cash or manually confirmed UPI payment. |
| `GET` | `/api/payments` | List recorded payments. |
| `GET` | `/api/reports/sales` | Sales analytics for a date range. |
| `POST` | `/api/auth/login` | Backend owner login endpoint. |
| `POST` | `/api/auth/logout` | Revoke the current backend session. |

See `/docs` for the request and response schemas exposed by the running API.

---

## Troubleshooting and Engineering Fixes

The following are practical issues encountered during development and the corresponding engineering approaches used to resolve or investigate them.

| Issue | Cause / resolution |
|---|---|
| Frontend could not resolve `html5-qrcode` | The scanner dependency was missing from the frontend installation. Add/install the dependency and restart Vite. |
| Vite import-analysis errors | Usually caused by an incorrect import path, missing package or mismatched exported function. Verify the file path and export name, then restart the dev server. |
| API function reported as “not exported” | The frontend imported a function that was not exported from `services/api.js`. Keep API service exports and imports aligned. |
| Browser CORS errors | The frontend and backend use different local origins. FastAPI CORS middleware was configured for the local Vite development origins. Production deployments must configure their own allowed origins. |
| Barcode scan returned no product | A barcode may not exist in public catalogues. The lookup flow checks multiple catalogue providers and provides a manual-entry path when data is unavailable. |
| MRP/manufacturing/expiry details missing | Public barcode catalogues do not guarantee these fields. Verify the physical package and enter missing information manually. |
| FastAPI `Request` type conflict | `urllib.request.Request` and `fastapi.Request` have the same class name. Import them with distinct aliases when both are needed. |
| Pylance reported undefined `secrets`, `hashlib`, `hmac`, `datetime` or `timezone` | Add the corresponding standard-library imports at the top of the backend module. |
| Fractional loose-product quantity | Use consistent base units (kg/litre) for pricing and convert grams/ml before calculating the line amount. Validate positive quantities and available inventory where applicable. |
| Loose items should not become stock products | Store reusable loose barcode definitions separately and save temporary loose entries as bill-line snapshots. Do not deduct normal inventory for these loose lines. |
| Pending payment should not count as revenue | Keep Pay Later bills in a pending state and create a payment record only when Cash or UPI is actually collected. Sales reports count paid bills as revenue. |

---

## Known Limitations and Production Checklist

The following points should be addressed or verified before public or live-shop deployment.

### Authentication integration

The backend source contains owner login/logout endpoints, password hashing and session-token validation. However, the frontend entry point in the reviewed project archive still uses a local demo-login flag rather than calling those backend endpoints. The login form and backend authentication must be fully connected and tested together before treating the application as securely authenticated.

Do not deploy the current frontend/backend combination as a production-secured owner login until this integration is completed.

### Payment verification

- UPI payment confirmation is manual.
- There is no bank/payment-gateway webhook verification in the current implementation.
- Do not treat a displayed QR code or customer screenshot as automatic proof of payment.

### Inventory and accounting

- Loose barcode items are not tracked as weighed inventory stock.
- Profit reporting requires historical purchase-cost data and cost-of-goods-sold calculations.
- The current sales report is an operational summary, not a GST/tax filing or accounting system.
- Review stock and bill records regularly.

### Database and deployment

- SQLite is suitable for local development and small single-instance deployments, but evaluate PostgreSQL or another managed database for concurrent multi-user or larger deployments.
- Configure database backups and test restoration.
- Use HTTPS in production.
- Restrict CORS to the real frontend domain.
- Store credentials and provider API keys in environment variables or a secrets manager.
- Do not commit `.env`, `*.db`, `venv/`, `node_modules/`, build output or private customer data.
- Add automated tests for checkout, discounts, stock deduction, Pay Later collection, barcode lookup and session expiry.
- Add monitoring and structured logs before production.

### Barcode label compatibility

The loose-product label generator creates an EAN-13-format barcode with an internal-use prefix. Test the printed label with the actual scanner/printer combination and ensure the barcode prefix does not conflict with codes used by external suppliers or retail standards in your operating environment.

---

## Development Notes

SmartDukaan was developed iteratively, with the implementation organised around retail workflows: project foundation, product management, scanning, QR labels, billing, discounts, payments, receipts, reporting and expiry/stock visibility. Later updates added loose-product quantity handling, reusable barcode labels, temporary loose bill items and Pay Later checkout.

AI-assisted support was used selectively for troubleshooting minor development errors and debugging issues. Product requirements, workflow decisions and project direction were defined as part of the project development process.

---

## Future Enhancements

Potential next improvements include:

- Complete end-to-end owner authentication integration and automated security tests.
- Automated UPI payment gateway integration and verified payment webhooks.
- Supplier and purchase management.
- Stock adjustment history and audit logs.
- Customer accounts, credit ledger and due reminders for Pay Later bills.
- Profit and cost-of-goods-sold reporting.
- Role-based staff accounts and permissions.
- PostgreSQL deployment for multi-user usage.
- Automated backups and restore tools.
- Automated frontend and backend test suites.

---

## License

Add a license file before publishing or distributing this repository. If no license is included, the repository's default copyright remains with its owner and reuse permissions are not automatically granted.

# Receipt Vault - CFO Executive Dashboard

A comprehensive CFO-grade financial management dashboard built on top of [pwa-auth](https://github.com/nicell/pwa-auth) for enterprise OAuth authentication. Manages receipts, invoices, approvals, and financial analytics with SOX-compliant audit trails.

## Quick Start

1. Serve the `dashboard/` directory with any static file server:
   ```bash
   # Using Python
   cd dashboard && python3 -m http.server 8080

   # Using Node.js
   npx serve dashboard

   # Using PHP
   cd dashboard && php -S localhost:8080
   ```

2. Open `http://localhost:8080` in your browser.

3. Sign in using OAuth (Microsoft, Google, Facebook, Apple) or use a **Demo Role** button to explore with sample data.

## Authentication

### OAuth Providers (via pwa-auth)

The dashboard integrates the `<pwa-auth>` web component supporting four OAuth providers:

| Provider  | Key Type             | Configuration Attribute |
|-----------|----------------------|------------------------|
| Microsoft | Application Client ID | `microsoftkey`         |
| Google    | OAuth Client ID       | `googlekey`            |
| Facebook  | App ID                | `facebookkey`          |
| Apple     | Services ID           | `applekey`             |

To use your own OAuth keys, update the `<pwa-auth>` element attributes in `index.html`. The current keys are demo/test keys from the pwa-auth project.

### Demo Role Login

For testing without OAuth setup, four demo role buttons are available on the login screen:

- **CFO** - Full access to all features including command center, budgets, and forecasting
- **Finance Manager** - Access to approvals, department analytics, and most reports
- **Accountant** - Access to receipts, invoices, scanning, and search
- **Employee** - Basic access to upload receipts and view own submissions

### Role-Based Access Control

Navigation items are gated by role level using `data-min-role` attributes:

| Role             | Level | Access                                                    |
|------------------|-------|-----------------------------------------------------------|
| CFO              | 4     | All features + CFO Command Center + Audit Trail           |
| Finance Manager  | 3     | Approvals + Email Scraper + most analytics                |
| Accountant       | 2     | Receipts + Invoices + Upload + Local Scanner + Search     |
| Employee         | 1     | Dashboard + Upload only                                   |

## Features

### Dashboard (All Roles)
- Summary stat cards: total receipts, total amount, pending approvals, categories
- Interactive Chart.js visualizations:
  - Spending over time (line chart)
  - Spending by category (doughnut chart)
  - Top vendors (horizontal bar chart)
  - Monthly spending (bar chart)

### CFO Command Center (CFO Only)
- **KPI Strip**: Revenue, expenses, profit margin, monthly burn rate, cash runway
- **Department Budgets**: Per-department budget utilization with color-coded status bars (under/warning/over)
- **Department Breakdown Table**: Spend, budget, variance, and headcount per department
- **Tax Categories**: Deductible vs. non-deductible with category rates and estimated deductions
- **Vendor Analysis**: Top vendors ranked by spend with risk scoring and contract status
- **Cash Flow Projection**: 6-month forward-looking cash flow chart
- **Year-over-Year Comparison**: Current vs. prior year revenue/expenses with growth metrics

### Upload & Scan (Accountant+)
- Drag-and-drop file upload zone
- Supports: PDF, PNG, JPG, JPEG
- Scan queue with simulated OCR extraction
- Extracted data: vendor, amount, date, category, tax status
- One-click import to receipt database

### Local Environment Scanner (Accountant+)
- Uses the [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API) (`showDirectoryPicker`)
- Scans local directories recursively for receipt/invoice files
- Configurable file patterns (PDF, images, spreadsheets)
- Preview scanned files before importing
- Batch import capability

### All Receipts & Invoices (Accountant+)
- Searchable, sortable tables
- Columns: vendor, amount, date, category, status, department
- Quick-view details

### Advanced Search (Accountant+)
- **8 filter fields**: text query, document type, date range (from/to), amount range (min/max), category, department, source
- Real-time results with type badges and relevance
- Search across receipts, invoices, and all metadata

### Email Scraper (Finance Manager+)
- Simulated inbox scan with 12 vendor email templates
- Detects receipt/invoice attachments from common vendors (Amazon, Uber, airlines, SaaS, etc.)
- Selective import: choose which emails to process
- Auto-extraction of amounts, dates, and vendor info

### Approval Workflows (Finance Manager+)
- Auto-triggered for expenses >= $500
- Approval stats: pending, approved, rejected counts
- Urgency indicators on approval cards
- Role-validated approve/reject actions (Finance Manager+ required)
- Approval badge counter in sidebar navigation

### Audit Trail (CFO Only)
- SOX-compliance banner
- Timestamped log of all user actions (login, upload, approve, reject, export, search, scan)
- Filterable by action type
- Capped at 500 entries with automatic rotation
- Records: action, user, role, timestamp, and details

### Export (Accountant+)
Four export formats:
- **CSV**: Comma-separated values for spreadsheet import
- **JSON**: Structured data for programmatic use
- **ZIP Archive**: Bundled export using JSZip (receipts + invoices + audit log)
- **CFO Summary Report**: Formatted text report with ASCII visualization bars, department breakdowns, top vendors, and category summaries

## Architecture

### File Structure
```
dashboard/
  index.html    # 957 lines - HTML structure, all pages, pwa-auth integration
  styles.css    # 1018 lines - Complete design system, responsive layout
  app.js        # 1548 lines - Application logic, state management, all features
  README.md     # This file
```

### Dependencies (CDN)
| Library    | Version | Purpose                          |
|------------|---------|----------------------------------|
| Chart.js   | 4.4.1   | Dashboard and CFO visualizations |
| JSZip      | 3.10.1  | ZIP archive export               |
| pwa-auth   | latest  | OAuth authentication component   |

No build step required. All dependencies loaded via CDN.

### State Management
All data persisted in `localStorage` under three keys:
- `receiptvault_data` - Receipts, invoices, and application state
- `receiptvault_auth` - Current user session (name, email, role, provider)
- `receiptvault_audit` - Audit trail entries (max 500)

### Page Routing
Single-page application with hash-based navigation. Sidebar links set `data-page` attributes; `showPage()` toggles visibility of `.page` sections.

### Sample Data
On first load (or when using demo login), the app generates:
- 60 sample receipts across 7 departments and 23 vendors
- 8 sample invoices
- Approval items for receipts >= $500
- Pre-populated audit trail entries

## Browser Support

| Feature              | Chrome | Edge | Firefox | Safari |
|----------------------|--------|------|---------|--------|
| pwa-auth OAuth       | Yes    | Yes  | Yes     | Yes    |
| File System Access   | Yes    | Yes  | No*     | No*    |
| Chart.js             | Yes    | Yes  | Yes     | Yes    |
| localStorage         | Yes    | Yes  | Yes     | Yes    |

*Local Scanner requires File System Access API (Chromium browsers). Other features work across all modern browsers.

## Customization

### OAuth Keys
Replace demo keys in `index.html`:
```html
<pwa-auth
    microsoftkey="YOUR_MICROSOFT_CLIENT_ID"
    googlekey="YOUR_GOOGLE_CLIENT_ID"
    facebookkey="YOUR_FACEBOOK_APP_ID"
    applekey="YOUR_APPLE_SERVICES_ID">
</pwa-auth>
```

See the pwa-auth documentation for key creation guides:
- [Microsoft key](https://aka.ms/pwaauthmskey)
- [Google key](https://aka.ms/pwaauthgooglekey)
- [Facebook key](https://aka.ms/pwaauthfbkey)
- [Apple key](https://aka.ms/pwaauthapplekey)

### Theme
CSS variables in `styles.css` control the color scheme. Key variables:
```css
:root {
    --claude-cream: #FAF6F1;
    --claude-tan: #E8DDD3;
    /* ... additional theme variables */
}
```

### Approval Threshold
The $500 approval threshold is defined in `app.js`. Search for `500` in the approval generation logic to adjust.

## API Integration (Future)

This dashboard is designed to be embeddable in larger applications. A REST API layer can be added to:
- Serve as a microservice within an N+ application architecture
- Expose receipt/invoice CRUD endpoints
- Provide approval workflow webhooks
- Stream audit trail events
- Integrate with existing ERP/accounting systems (QuickBooks, SAP, NetSuite)

## Security Notes

- OAuth tokens are handled by pwa-auth's built-in Credential Management API integration
- Demo mode uses localStorage only (no server communication)
- Audit trail provides SOX-compliance logging for all financial actions
- Role-based access prevents unauthorized feature access on the client side
- For production use, implement server-side role validation and token verification

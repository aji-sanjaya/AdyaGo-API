# FactoryHub-Go Rules & Knowledge Base

## CRITICAL RULES
1. **DATABASE IDEMPIERE (`100.103.195.31`): STRICTLY READ-ONLY**
   - **DILARANG KERAS** menambah, mengubah, atau menghapus tabel maupun kolom (NO DDL, NO `CREATE TABLE`, NO `ALTER TABLE`, NO `AutoMigrate`).
   - Sifat akses ke PostgreSQL iDempiere HANYA `SELECT`.
   - Jika membutuhkan tabel, kolom, atau view baru, **WAJIB informasikan kepada user**. User yang akan menambahkan secara manual di iDempiere.

2. **LANGUAGE PREFERENCE: ENGLISH ONLY**
   - All frontend pages, components, labels, placeholders, tooltips, toasts, and API error/success messages MUST be in **English only**, unless explicitly requested otherwise.

## ARCHITECTURE
- **Backend:** Go Lang (Gin) as REST API on `http://localhost:8080`
- **Database:** Direct PostgreSQL connection to iDempiere (`100.103.195.31:5432`)
- **API Engine:** iDempiere REST API (`https://adyago-idempiere-13.stampingadyawinsa.com/api/v1`)
- **Frontend:** React (Vite + Tailwind CSS) on `http://localhost:5173`

---

## REQUISITION APPROVAL CHAIN & AUTHORIZATION KNOWLEDGE BASE

### 1. Database Tables & Roles

#### A. Approval Matrix Definition (`ADW_DocumentAuthorizer`)
Master configuration table that determines which users must approve a Purchase Requisition based on its Cost Center (`c_costcenter_id`) and Document Type (`c_doctype_id`).
- **Key Columns**:
  - `adw_documentauthorizer_id` (PK)
  - `c_costcenter_id` (FK to `c_costcenter` - matched against `m_requisition.c_costcenter_id`)
  - `c_doctype_id` (FK to `c_doctype` - matched against `m_requisition.c_doctype_id`)
  - `ad_user_id` (FK to `ad_user` - assigned authorizer)
  - `sequence` (integer, e.g. 10, 20, 30 - determines approval order)
  - `name` (Function name e.g. `Checked By`, `Approved By`, `Legalized By`)
  - `isactive` (`'Y'` / `'N'`)

#### B. Requisition Approval Workflow (Standard iDempiere Workflow)
Requisition approval and signatures are now handled natively via standard iDempiere workflow execution (`Process_Requisition` in `AD_WF_Process`, `AD_WF_Activity`, `AD_WF_EventAudit`).
- Custom tables `ADW_DocumentAuthorizer` (for PR) and `ADW_RequisitionAuthorizerStatus` are **DISCONTINUED / DEPRECATED**.
- The Approval Tab on `/create-pr` has been removed.
- PDF preview signature columns are dynamically populated using the recursive iDempiere workflow query (`GetRequisitionAuthorizers` in `backend/internal/requisition/service.go`). Label titles are derived from `node_description` (fallback: Column 2 = `Checked By`, Column 3 = `Approved By`).

#### C. Order Approval Workflow (Standard iDempiere Workflow)
- Custom tables `ADW_DocumentAuthorizer` and `ADW_OrderAuthorizerStatus` are **DISCONTINUED / DEPRECATED** for Purchase Orders as well.
- The Approval Tab on `/create-po` and backend references to `ADW_DocumentAuthorizer` / `ADW_OrderAuthorizerStatus` have been removed.
- PO PDF preview signature columns are dynamically populated via standard iDempiere workflow (`Process_Order` via `GetOrderAuthorizers` in `backend/internal/order/service.go`), deriving titles from `node_description` (fallback: Column 2 = `Checked By`, Column 3 = `Approved By`), showing the actual approver + QR code when approved and `responsible_role` + `PENDING` when pending/empty, followed by the `Supplier` signature column.
- PO Header fields `adw_ad_user_checked_id` and `adw_ad_user_approved_id` on `/create-po` continue to read directly from `c_order`.

### 2. Synchronization & Population Logic
- Purchase Requisition approvals are driven directly by standard iDempiere workflow execution (`Process_Requisition`). No syncing to custom tables is required.
- Purchase Order approval tab and custom authorizer table syncing have been removed.

### 3. Print Preview & PDF Generation Specifications
- **Generator**: `frontend/src/utils/requisitionPdfGenerator.js`
- **Top Header Box**:
  - Contains Document Meta (Left: Document No, Date, Status; Right: Cost Center, Date Required, Warehouse).
  - Contains full-width **Description / Note** row at the bottom of the header box with dynamic height wrapping.
  - No redundant "Note :" section after the line items table.
- **Footer Signature Section**:
  - Positioned at `sigBoxY = 252mm` (height `32mm`) above running footer (`y = 290mm`).
  - Table bottom margin is `46mm` so line items paginate before touching the footer signature block.
  - **Dynamic Signature Columns**:
    - **Column 1 ("Prepared by")**: Creator (`createdby`), creation date, and QR code.
    - **Columns 2..N**: Dynamic columns populated from `ADW_RequisitionAuthorizerStatus` sorted by `sequence ASC`:
      - Function title (`name`)
      - Signer name (underlined)
      - Dynamic verification QR code generated when status is approved (`AP`/`CO`) with timestamp
      - Red `REJECTED` or gray `PENDING` text when awaiting sign-off
    - Width is calculated dynamically: `186mm / total_columns`.

### 5. Guidelines for Upcoming Approval Module
- **Target Workflow**:
  - Approver dashboard/queue listing requisitions pending the logged-in user's approval (`isapproved = 'IP'` where `ad_user_id == current_user.id`).
  - Sequential approval enforcement: An approver with `sequence = 20` cannot approve until all prior sequence authorizers (`sequence = 10`) have `isapproved = 'AP'`.
  - Action execution:
    - Approving updates `ADW_RequisitionAuthorizerStatus`: sets `isapproved = 'AP'`, `updated = NOW()`, `updatedby = user_id`.
    - Rejecting updates `ADW_RequisitionAuthorizerStatus`: sets `isapproved = 'RE'`, `updated = NOW()`, `updatedby = user_id`.
  - When the final sequence is approved, transition `m_requisition.docstatus` to Completed (`'CO'`).



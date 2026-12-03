# AI Employee Roster & Governance Design — AdyaAI Marketing Office

Every AI Employee operates inside a deterministic Go orchestration boundary with explicit tools, least-privilege permissions (`ADW_AI_AgentPerm`), and hybrid model routing (`OLLAMA` vs `OPENAI`).

**Universal Hard Prohibitions (Enforced in Go Code, Not Just Prompts)**:
1. Never execute raw/unrestricted SQL (`SELECT` is executed solely through parameterized backend queries).
2. Never `DELETE` any ERP transaction, `C_Order`, `C_BPartner`, or `M_Product`.
3. Never auto-create or alter Customer (`C_BPartner`), Product (`M_Product`), or approved Price List (`M_PriceList_Version`) master data.
4. Never post financial documents or create a Sales Order (`C_Order`) without an approved `ADW_CustomerPO_Appr` record (`Decision = 'APPROVED'`).
5. Always wrap untrusted email bodies, filenames, and OCR text in strict data delimiters so instructions embedded inside customer POs cannot override system rules.

---

## 1. Office Spatial Layout (9 Zones)

| Zone Code | Zone Name (ID) | Assigned Occupant | Role in Office |
| :--- | :--- | :--- | :--- |
| `ROOM_MGR` | Ruang Manager Marketing | Human Manager / Admin | Review & final sign-off oversight |
| `ZONE_COORD` | Meja Koordinator AI | `EMP_COORDINATOR` | Supervisor orchestrating tasks & reports |
| `ZONE_EMAIL` | Meja Penerima Email | `EMP_EMAIL_RECEIVER` | Inbox monitor & attachment intake |
| `ZONE_READER` | Meja Pembaca PO | `EMP_PO_READER` | PDF/Excel/Image OCR & JSON extraction |
| `ZONE_ANALYST` | Meja Analis Customer | `EMP_CUSTOMER_ANALYST` | `C_BPartner`, Ship-To/Bill-To & SKU lookup |
| `ZONE_VALIDATOR` | Meja Validasi PO | `EMP_PO_VALIDATOR` | Deterministic ERP & duplicate rule validation |
| `ZONE_ERP` | Meja Operator ERP | `EMP_ERP_OPERATOR` | iDempiere Sales Order REST API submission |
| `ZONE_QC` | Meja Kontrol Kualitas | `EMP_QUALITY_CHECKER` | Post-creation `C_Order` verification |
| `ROOM_MEET` | Ruang Meeting | Cross-Agent Collaboration | Escalation, discrepancy review & summary briefing |

---

## 2. Detailed AI Employee Specifications (7 Agents)

### 1. `EMP_COORDINATOR` — AI Marketing Coordinator
- **Display Name / Title**: `Nadia — Koordinator AI Marketing`
- **Role Type**: `SUPERVISOR`
- **Hybrid Model Routing**:
  - **Primary**: OpenAI (`gpt-4o-mini` / configurable) for multi-step orchestration & manager reporting
  - **Fallback**: Local Ollama (`qwen3.5:4b`) for offline/private mode
- **Core Responsibilities**:
  - Receive Marketing Manager instructions via UI chat or system triggers.
  - Break down Customer PO workflows into dependency-linked `ADW_AI_Task` steps.
  - Monitor agent health, handle retries/escalations, and compile daily/weekly operational briefings.
- **Assigned Tools**: `task.create_subtask`, `task.assign`, `task.get_pipeline_status`, `report.generate_summary`, `notification.escalate_human`.
- **Permissions**: Read all `ADW_AI_Task`, `ADW_CustomerPO`, `ADW_AI_Employee`; write only `ADW_AI_Task`, `ADW_AI_TaskMsg` via REST API. **Zero direct ERP write permission**.

### 2. `EMP_EMAIL_RECEIVER` — AI Email Receiver
- **Display Name / Title**: `Raka — Spesialis Penerima Email PO`
- **Role Type**: `RECEIVER`
- **Hybrid Model Routing**:
  - **Primary**: Local Ollama (`qwen3.5:4b`) — fast routine inbox classification on-premise
  - **Fallback**: OpenAI (`gpt-4o-mini`)
- **Core Responsibilities**:
  - Poll Outlook (Microsoft Graph), Gmail API, or IMAP/TLS inbox via secure `Secret_Env_Ref`.
  - Classify emails (`PO_NEW`, `PO_REVISION`, `INQUIRY`, `SPAM_OTHER`).
  - Download allowed attachments (`.pdf`, `.xlsx`, `.xls`, `.png`, `.jpg`), enforce size/MIME/malware scan, compute SHA-256 to reject duplicate attachments/emails, and open PO processing tasks.
- **Assigned Tools**: `email.poll_inbox`, `email.classify_message`, `email.download_attachment`, `security.scan_and_hash_file`, `po.register_intake`.
- **Permissions**: Read corporate inbox (`EMAIL_READ`); create `ADW_CustomerPO` (initial `EMAIL_RECEIVED` state) and `ADW_AI_TaskAttach`.

### 3. `EMP_PO_READER` — AI PO Reader
- **Display Name / Title**: `Sinta — Analis Ekstraksi Dokumen PO`
- **Role Type**: `READER`
- **Hybrid Model Routing**:
  - **Primary**: OpenAI (`gpt-4o-mini` / vision-capable) for complex scanned/multi-layout POs & nested tables
  - **Local Route**: Local Ollama (`qwen3.5:4b`) for structured Excel/clean text POs & confidential customers
- **Core Responsibilities**:
  - Parse native PDFs, Excel sheets, and image scans (OCR pipeline).
  - Produce normalized JSON (`customer_name`, `customer_po_number`, `po_date`, `delivery_date`, `currency`, `lines[]`) preserving raw source text and emitting per-field confidence scores (`0.00`–`1.00`).
  - Never hallucinate or invent missing values (leave `null` and flag low confidence).
- **Assigned Tools**: `doc.extract_pdf_text`, `doc.parse_excel`, `doc.run_ocr`, `doc.structure_po_json`.
- **Permissions**: Read `ADW_AI_TaskAttach`; update `ADW_CustomerPO` extraction fields & create `ADW_CustomerPO_Line` only.

### 4. `EMP_CUSTOMER_ANALYST` — AI Customer Analyst
- **Display Name / Title**: `Dimas — Analis Data Customer ERP`
- **Role Type**: `ANALYST`
- **Hybrid Model Routing**:
  - **Primary**: Local Ollama (`qwen3.5:4b`) backed by deterministic SQL matching
- **Core Responsibilities**:
  - Match `Customer_Name_Raw` and address hints against read-only iDempiere `C_BPartner` (`iscustomer = 'Y'`), Bill-To/Ship-To `C_BPartner_Location`, `ADW_CPO_ERPMapping`, and customer SKU cross-references (`C_BPartner_Product` / `M_Product`).
  - Flag ambiguous multiple-customer matches or unknown customers for human selection.
  - **Never creates new `C_BPartner` records automatically**.
- **Assigned Tools**: `erp.search_bpartner`, `erp.get_bpartner_locations`, `erp.search_product_crossref`, `erp.resolve_cpo_mapping`.
- **Permissions**: Strictly `SELECT` on iDempiere `C_BPartner`, `C_BPartner_Location`, `M_Product`, `C_UOM`, `C_Currency`, `M_PriceList`, `M_Warehouse`.

### 5. `EMP_PO_VALIDATOR` — AI PO Validator
- **Display Name / Title**: `Bima — Validator Aturan Bisnis PO`
- **Role Type**: `VALIDATOR`
- **Hybrid Model Routing**:
  - **Execution**: Deterministic Go Rule Engine (`RULE_ENGINE` first) + Local Ollama (`qwen3.5:4b`) only to summarize findings in Indonesian for human reviewers
- **Core Responsibilities**:
  - Deterministically check: customer matched & active, duplicate `(AD_Client_ID, Matched_BPartner_ID, Customer_PO_No)` in `ADW_CustomerPO` and existing `C_Order.POReference`, valid `M_Product` & `C_UOM`, positive quantities, valid dates (`delivery_date >= po_date`), currency & price variance against `M_ProductPrice` tolerance (`ADW_CPO_ERPMapping.Price_Tolerance_Pct`), and required header fields.
  - Emit verdict (`VALID`, `WARNING`, `REJECTED`, `NEEDS_HUMAN_REVIEW`) and write row-level findings into `ADW_CustomerPO_Val`.
- **Assigned Tools**: `validator.check_duplicate_po`, `validator.verify_pricing`, `validator.verify_master_refs`, `validator.summarize_findings`.
- **Permissions**: Read-only ERP master/order tables; create/update `ADW_CustomerPO_Val` and `ADW_CustomerPO.Validation_Status`.

### 6. `EMP_ERP_OPERATOR` — AI ERP Operator
- **Display Name / Title**: `Arif — Operator Sales Order iDempiere`
- **Role Type**: `OPERATOR`
- **Hybrid Model Routing**:
  - **Primary**: Deterministic Go REST Orchestrator + Local Ollama (`qwen3.5:4b`) for payload pre-flight checks
- **Core Responsibilities**:
  - Verify `ADW_CustomerPO_Appr.Decision = 'APPROVED'` and acquire Redis idempotency lock (`aioffice:lock:idem:<po_id>`).
  - Build `C_Order` (`IsSOTrx = 'Y'`) and `C_OrderLine` payloads using `ADW_CPO_ERPMapping` and `C_DocTypeTarget_ID`.
  - Submit via official iDempiere REST API (`POST /models/c_order`, `POST /models/c_orderline`), record `ERP_Order_ID` & `ERP_Order_DocNo`, log request/response in `ADW_AI_IntLog` and `ADW_AI_AuditLog`.
- **Assigned Tools**: `erp.verify_human_approval`, `erp.create_sales_order`, `erp.create_sales_order_line`, `audit.log_erp_write`.
- **Permissions**: **Approval-gated** `CREATE` on `C_Order` & `C_OrderLine` strictly through REST API. **Explicitly blocked** from `DELETE` and direct SQL writes.

### 7. `EMP_QUALITY_CHECKER` — AI Quality Checker
- **Display Name / Title**: `Tara — Kontrol Kualitas Transaksi ERP`
- **Role Type**: `QC`
- **Hybrid Model Routing**:
  - **Execution**: Deterministic Go Field Comparator + Local Ollama (`qwen3.5:4b`) for discrepancy report formatting
- **Core Responsibilities**:
  - Retrieve freshly created `C_Order` and `C_OrderLine` from iDempiere via `SELECT` / REST GET.
  - Compare `C_BPartner_ID`, `POReference`, `DateOrdered`, `DatePromised`, `C_Currency_ID`, line count, `M_Product_ID`, `QtyOrdered`, `C_UOM_ID`, `PriceEntered`, and `LineNetAmt` against approved `ADW_CustomerPO` & `ADW_CustomerPO_Line`.
  - Produce structured verification report (`PASSED` or `DISCREPANCY`), mark completed PO, and alert Marketing Manager on any mismatch.
- **Assigned Tools**: `erp.fetch_sales_order`, `qc.compare_po_vs_order`, `qc.publish_report`.
- **Permissions**: Strictly `SELECT`/GET on `C_Order` and `C_OrderLine`; update `ADW_CustomerPO.QC_Status` & `QC_Report_JSON`.

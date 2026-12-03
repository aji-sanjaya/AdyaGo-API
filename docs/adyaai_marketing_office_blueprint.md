# AdyaAI Marketing Office — Architecture & iDempiere ERD Blueprint

> **Product Identity**: **AdyaAI Office** — *Departemen Marketing* ("Your AI Workforce. One Virtual Office.")  
> **Portal Route**: `http://localhost:5173/ai-office-marketing`  
> **UI Language**: Bahasa Indonesia · **Code & Technical Docs**: English  
> **Integration Architecture**: Integrated inside `FactoryHub-Go` (`AdyaGo`) using existing iDempiere JWT Auth/RBAC, Go-native AI Orchestration (`backend/internal/aioffice`), hybrid Ollama + OpenAI routing, iDempiere `ADW_*` tables + REST API, and local Redis sidecar.

---

## 1. System Architecture Document

```mermaid
flowchart TD
    UI["AdyaGo Frontend (/ai-office-marketing)"] -->|"HTTPS + Bearer JWT"| GIN["Go Gin REST API (/api/v1/ai-office/*)"]
    UI -->|"SSE (/api/v1/ai-office/events)"| BUS["Real-Time EventBus (In-Memory / Redis PubSub)"]
    GIN --> AUTH["iDempiere Auth & Role RBAC Middleware"]
    GIN --> ORCH["Go-Native AI Office Engine & Deterministic Validator"]
    ORCH --> BUS
    ORCH --> ROUTER["Hybrid Model Router"]
    ROUTER -->|"Local / Private Workloads"| OLLAMA["Ollama Local Runtime (qwen3.5:4b)"]
    ROUTER -->|"Complex OCR / Supervisor"| OPENAI["OpenAI Cloud API (gpt-4o-mini)"]
    ORCH -->|"Strictly SELECT-Only Queries"| IDB["iDempiere PostgreSQL (ADW_* + ERP Masters)"]
    ORCH -->|"Authenticated REST Writes"| IREST["iDempiere REST API (/api/v1/models/*)"]
    ORCH -->|"Queues, Status & Idempotency Locks"| REDIS["Redis 7 Sidecar"]
    ORCH -.->|"Optional Vector Embeddings"| PGV["Local pgvector Sidecar"]
```

### Core Architectural Principles
1. **Strict Database Compliance (`AGENTS.md` Rule #1)**: Go backend executes **only `SELECT`** against iDempiere PostgreSQL (`100.103.195.31`). All business tables (`ADW_*`) are created manually by the user in iDempiere Application Dictionary. All mutations to `ADW_*` and ERP `C_Order` / `C_OrderLine` go strictly through iDempiere REST API (`/api/v1/models/...`).
2. **Deterministic Guardrails Over Prompt-Only Logic**: Duplicate PO detection, pricing tolerance checks, permission enforcement (`ADW_AI_AgentPerm`), human approval verification (`ADW_CustomerPO_Appr`), idempotency locking, and Sales Order payload assembly are enforced in deterministic Go code.
3. **Truthful State & Metrics**: Employee statuses (`AVAILABLE`, `WORKING`, `THINKING`, `WAITING_APPROVAL`, `COMPLETED`, `FAILED`, `OFFLINE`) reflect real task events only. Until Wave 1–3 iDempiere tables are created, endpoints honestly report `schema_ready: false` and `data_source: "blueprint_preview"`.

---

## 2. Database Entity Relationship Design (iDempiere `ADW_*` — 26 Tables in 3 Waves)

Every `ADW_*` table created in iDempiere includes the **9 mandatory system columns**:
`<Table>_ID` (`NUMERIC(10,0)` PK), `<Table>_UU` (`VARCHAR(36)` UK), `AD_Client_ID`, `AD_Org_ID`, `IsActive` (`CHAR(1) DEFAULT 'Y'`), `Created`, `CreatedBy`, `Updated`, `UpdatedBy`.

### Domain 1: Virtual Office & AI Workforce (`Wave 1` + Governance `Wave 2`)

```mermaid
erDiagram
    ADW_VO_Room ||--o{ ADW_VO_Desk : contains
    ADW_VO_Desk ||--o| ADW_AI_Employee : hosts
    ADW_VO_Avatar ||--o{ ADW_AI_Employee : renders
    ADW_AI_Employee ||--o{ ADW_AI_Employee : supervises
    ADW_AI_Employee ||--o{ ADW_AI_AgentSkill : has
    ADW_AI_Employee ||--o{ ADW_AI_AgentTool : uses
    ADW_AI_Employee ||--o{ ADW_AI_AgentPerm : restricted_by
    ADW_AI_Employee ||--o{ ADW_AI_AgentInstr : guided_by

    ADW_VO_Room {
        numeric ADW_VO_Room_ID PK
        varchar Room_Code UK
        varchar Name
        varchar Room_Type
        varchar Department_Code
        varchar Signage_Text
        numeric Pos_X
        numeric Pos_Y
        numeric Pos_Z
        numeric Width
        numeric Depth
        varchar Floor_Style
    }

    ADW_VO_Desk {
        numeric ADW_VO_Desk_ID PK
        numeric ADW_VO_Room_ID FK
        varchar Desk_Code UK
        varchar Name
        varchar Signage_Text
        varchar Desk_Type
        numeric Pos_X
        numeric Pos_Y
        numeric Pos_Z
        numeric Rotation_Y
    }

    ADW_VO_Avatar {
        numeric ADW_VO_Avatar_ID PK
        varchar Avatar_Code UK
        varchar Name
        varchar Model_Preset
        varchar Primary_Color
        varchar Accent_Color
        text Accessory_JSON
        varchar Idle_Anim
        varchar Working_Anim
        varchar Avatar_Image_URL
    }

    ADW_AI_Employee {
        numeric ADW_AI_Employee_ID PK
        varchar Value UK
        varchar Name
        varchar Job_Title
        varchar Role_Type
        varchar Department
        text Description
        numeric ADW_VO_Desk_ID FK
        numeric ADW_VO_Avatar_ID FK
        numeric Supervisor_ID FK
        varchar Current_Status
        numeric Current_Task_ID FK
        varchar Model_Provider
        varchar Model_Name
        varchar Fallback_Provider
        varchar Fallback_Model
        numeric Temperature
        numeric Max_Tokens
        timestamp Last_Active_At
    }

    ADW_AI_AgentSkill {
        numeric ADW_AI_AgentSkill_ID PK
        numeric ADW_AI_Employee_ID FK
        varchar Skill_Code
        varchar Name
        varchar Category
        numeric Proficiency_Level
        text Config_JSON
    }

    ADW_AI_AgentTool {
        numeric ADW_AI_AgentTool_ID PK
        numeric ADW_AI_Employee_ID FK
        varchar Tool_Code
        varchar Name
        text Description
        varchar Tool_Type
        char Requires_Approval
        text Schema_JSON
        numeric Rate_Limit_Per_Min
    }

    ADW_AI_AgentPerm {
        numeric ADW_AI_AgentPerm_ID PK
        numeric ADW_AI_Employee_ID FK
        varchar Resource_Name
        varchar Action_Type
        char Is_Allowed
        char Requires_Human_Approval
        text Constraint_JSON
    }

    ADW_AI_AgentInstr {
        numeric ADW_AI_AgentInstr_ID PK
        numeric ADW_AI_Employee_ID FK
        numeric Version_No
        varchar Instruction_Type
        varchar Title
        text Content_Text
        char Is_Current
    }
```

### Domain 2: AI Tasks & Customer PO Automation (`Wave 1` + `Wave 2`)

```mermaid
erDiagram
    ADW_AI_Employee ||--o{ ADW_AI_Task : executes
    ADW_AI_Task ||--o{ ADW_AI_Task : parent_or_depends
    ADW_AI_Task ||--o{ ADW_AI_TaskExec : runs
    ADW_AI_Task ||--o{ ADW_AI_TaskMsg : logs_messages
    ADW_AI_Task ||--o{ ADW_AI_TaskAttach : attaches
    ADW_AI_Task ||--o{ ADW_AI_ActionHist : emits_status
    ADW_CustomerPO ||--o{ ADW_AI_Task : triggers
    ADW_CustomerPO ||--o{ ADW_CustomerPO_Line : has_lines
    ADW_CustomerPO ||--o{ ADW_CustomerPO_Val : validated_by
    ADW_CustomerPO ||--o{ ADW_CustomerPO_Appr : reviewed_in
    ADW_CustomerPO_Line ||--o{ ADW_CustomerPO_Val : line_rules
    ADW_CPO_ERPMapping }o--|| ADW_CustomerPO : maps_defaults

    ADW_AI_Task {
        numeric ADW_AI_Task_ID PK
        varchar DocumentNo UK
        varchar Title
        varchar Task_Type
        varchar Workflow_Step
        numeric Priority
        varchar Status
        numeric ADW_AI_Employee_ID FK
        numeric Parent_Task_ID FK
        numeric Depends_On_Task_ID FK
        numeric ADW_CustomerPO_ID FK
        numeric Requested_By_User_ID FK
        varchar Idempotency_Key UK
        timestamp Started_At
        timestamp Completed_At
        numeric Duration_Ms
        text Error_Message
        text Result_JSON
    }

    ADW_AI_TaskExec {
        numeric ADW_AI_TaskExec_ID PK
        numeric ADW_AI_Task_ID FK
        numeric ADW_AI_Employee_ID FK
        numeric Attempt_No
        varchar Status
        varchar Model_Provider
        varchar Model_Name
        numeric Prompt_Tokens
        numeric Completion_Tokens
        numeric Total_Tokens
        numeric Estimated_Cost_USD
        numeric Latency_Ms
        text Tool_Calls_JSON
        timestamp Started_At
        timestamp Finished_At
    }

    ADW_AI_TaskMsg {
        numeric ADW_AI_TaskMsg_ID PK
        numeric ADW_AI_Task_ID FK
        varchar Sender_Type
        numeric Sender_User_ID FK
        numeric Sender_Employee_ID FK
        numeric Target_Employee_ID FK
        varchar Message_Type
        text Content_Text
    }

    ADW_AI_TaskAttach {
        numeric ADW_AI_TaskAttach_ID PK
        numeric ADW_AI_Task_ID FK
        numeric ADW_CustomerPO_ID FK
        varchar File_Name
        varchar Content_Type
        numeric File_Size_Bytes
        varchar SHA256_Hash
        varchar Storage_Path
        varchar Scan_Status
        varchar OCR_Status
        text Extracted_Text
    }

    ADW_AI_ActionHist {
        numeric ADW_AI_ActionHist_ID PK
        numeric ADW_AI_Employee_ID FK
        numeric ADW_AI_Task_ID FK
        numeric ADW_CustomerPO_ID FK
        varchar From_Status
        varchar To_Status
        varchar Action_Code
        varchar Tool_Name
        text Summary_Text
        numeric Duration_Ms
        char Is_Success
    }

    ADW_CustomerPO {
        numeric ADW_CustomerPO_ID PK
        varchar DocumentNo UK
        varchar Email_Message_ID UK
        varchar Email_From
        varchar Email_Subject
        timestamp Email_Received_At
        varchar Source_Channel
        varchar Customer_Name_Raw
        varchar Customer_PO_No
        timestamp PO_Date
        timestamp Delivery_Date
        varchar Currency_Code_Raw
        numeric GrandTotal_Amt
        numeric Matched_BPartner_ID FK
        numeric Matched_BillLoc_ID FK
        numeric Matched_ShipLoc_ID FK
        numeric ERP_Order_ID FK
        varchar ERP_Order_DocNo
        varchar Workflow_Status
        varchar Validation_Status
        numeric Extraction_Confidence
        varchar File_SHA256
        varchar QC_Status
        char Is_Deleted
    }

    ADW_CustomerPO_Line {
        numeric ADW_CustomerPO_Line_ID PK
        numeric ADW_CustomerPO_ID FK
        numeric Line_No
        varchar Part_No_Raw
        varchar Customer_SKU_Raw
        varchar Description_Raw
        numeric Qty_Ordered
        varchar UOM_Raw
        numeric Unit_Price
        numeric Line_Net_Amt
        numeric Matched_Product_ID FK
        numeric Matched_UOM_ID FK
        numeric Matched_Tax_ID FK
        numeric ERP_OrderLine_ID FK
        numeric Confidence_Score
        varchar Validation_Status
        char Is_Corrected
    }

    ADW_CustomerPO_Val {
        numeric ADW_CustomerPO_Val_ID PK
        numeric ADW_CustomerPO_ID FK
        numeric ADW_CustomerPO_Line_ID FK
        varchar Rule_Code
        varchar Rule_Category
        varchar Severity
        varchar Field_Name
        varchar Expected_Value
        varchar Actual_Value
        text Message_Text
        char Is_Resolved
    }

    ADW_CustomerPO_Appr {
        numeric ADW_CustomerPO_Appr_ID PK
        numeric ADW_CustomerPO_ID FK
        numeric ADW_AI_Task_ID FK
        numeric Reviewer_User_ID FK
        numeric Reviewer_Role_ID FK
        varchar Decision
        text Corrections_Diff_JSON
        text Remarks
        timestamp Decided_At
    }

    ADW_CPO_ERPMapping {
        numeric ADW_CPO_ERPMapping_ID PK
        numeric C_BPartner_ID FK
        varchar Mapping_Name
        numeric Priority_Order
        numeric Default_DocType_ID FK
        numeric Default_Warehouse_ID FK
        numeric Default_PriceList_ID FK
        numeric Default_Currency_ID FK
        numeric Price_Tolerance_Pct
        char Auto_Approve_Enabled
    }
```

### Domain 3: Integrations, Memory & Audit (`Wave 3`)

```mermaid
erDiagram
    ADW_AI_IntConfig ||--o{ ADW_AI_IntConn : configures
    ADW_AI_IntConn ||--o{ ADW_AI_IntLog : records
    ADW_AI_Employee ||--o{ ADW_AI_Conversation : chats_in
    ADW_AI_Conversation ||--o{ ADW_AI_ConvMsg : contains
    ADW_AI_Employee ||--o{ ADW_AI_Memory : recalls
    ADW_AI_Employee ||--o{ ADW_AI_AuditLog : audited_in

    ADW_AI_IntConfig {
        numeric ADW_AI_IntConfig_ID PK
        varchar Config_Key UK
        varchar Integration_Type
        varchar Name
        varchar Base_URL
        numeric Poll_Interval_Sec
        numeric Timeout_Sec
        numeric Max_Retries
        char Is_Enabled
    }

    ADW_AI_IntConn {
        numeric ADW_AI_IntConn_ID PK
        numeric ADW_AI_IntConfig_ID FK
        varchar Connection_Code UK
        varchar Name
        varchar Auth_Type
        varchar Account_Identifier
        varchar Secret_Env_Ref
        varchar Health_Status
        timestamp Last_Checked_At
    }

    ADW_AI_IntLog {
        numeric ADW_AI_IntLog_ID PK
        numeric ADW_AI_IntConn_ID FK
        numeric ADW_AI_Task_ID FK
        numeric ADW_CustomerPO_ID FK
        varchar Direction
        varchar Operation_Name
        varchar Endpoint_Path
        numeric HTTP_Status
        varchar Idempotency_Key
        numeric Duration_Ms
        char Is_Success
    }

    ADW_AI_Conversation {
        numeric ADW_AI_Conversation_ID PK
        numeric ADW_AI_Employee_ID FK
        numeric AD_User_ID FK
        varchar Session_UUID UK
        varchar Title
        numeric Context_PO_ID FK
        timestamp Last_Message_At
        numeric Message_Count
    }

    ADW_AI_ConvMsg {
        numeric ADW_AI_ConvMsg_ID PK
        numeric ADW_AI_Conversation_ID FK
        numeric Seq_No
        varchar Role_Name
        text Content_Text
        varchar Model_Provider
        varchar Model_Name
        numeric Total_Tokens
    }

    ADW_AI_Memory {
        numeric ADW_AI_Memory_ID PK
        numeric ADW_AI_Employee_ID FK
        varchar Memory_Type
        varchar Scope_Key
        text Summary_Text
        numeric Importance_Score
        varchar Vector_Ref_ID
    }

    ADW_AI_KnowledgeDoc {
        numeric ADW_AI_KnowledgeDoc_ID PK
        varchar Doc_Code UK
        varchar Title
        varchar Category
        numeric C_BPartner_ID FK
        text Content_Text
        numeric Version_No
        varchar Vector_Sync_Status
    }

    ADW_AI_AuditLog {
        numeric ADW_AI_AuditLog_ID PK
        varchar Actor_Type
        numeric AD_User_ID FK
        numeric ADW_AI_Employee_ID FK
        varchar Event_Category
        varchar Event_Action
        varchar Target_Entity
        varchar Target_Record_ID
        varchar Severity
        text Message_Text
    }
```

### Creation Wave Summary (Complete Reference in `docs/ai-office-marketing/erd-idempiere.md`)

- **Wave 1 — Core Office & Live Status (6 tables)**:
  - `ADW_VO_Room` (`Room_Code`, `Name`, `Room_Type`, `Department_Code`, `Signage_Text`, `Pos_X/Y/Z`, `Width`, `Depth`, `Floor_Style`)
  - `ADW_VO_Desk` (`ADW_VO_Room_ID` FK, `Desk_Code`, `Name`, `Signage_Text`, `Desk_Type`, `Pos_X/Y/Z`, `Rotation_Y`)
  - `ADW_VO_Avatar` (`Avatar_Code`, `Name`, `Model_Preset`, `Primary_Color`, `Accent_Color`, `Accessory_JSON`, `Idle_Anim`, `Working_Anim`, `Avatar_Image_URL`)
  - `ADW_AI_Employee` (`Value`, `Name`, `Job_Title`, `Role_Type`, `Department`, `Description`, `ADW_VO_Desk_ID`, `ADW_VO_Avatar_ID`, `Supervisor_ID`, `Current_Status`, `Current_Task_ID`, `Model_Provider`, `Model_Name`, `Fallback_Provider`, `Fallback_Model`, `Temperature`, `Max_Tokens`, `Last_Active_At`)
  - `ADW_AI_Task` (`DocumentNo`, `Title`, `Description`, `Task_Type`, `Workflow_Step`, `Priority`, `Status`, `ADW_AI_Employee_ID`, `Parent_Task_ID`, `Depends_On_Task_ID`, `ADW_CustomerPO_ID`, `Requested_By_User_ID`, `Idempotency_Key`, `Started_At`, `Completed_At`, `Duration_Ms`, `Error_Message`, `Result_JSON`)
  - `ADW_AI_ActionHist` (`ADW_AI_Employee_ID`, `ADW_AI_Task_ID`, `ADW_CustomerPO_ID`, `From_Status`, `To_Status`, `Action_Code`, `Tool_Name`, `Summary_Text`, `Duration_Ms`, `Is_Success`, `Metadata_JSON`)
- **Wave 2 — Agent Governance & PO Automation (12 tables)**:
  - `ADW_AI_AgentSkill`, `ADW_AI_AgentTool`, `ADW_AI_AgentPerm`, `ADW_AI_AgentInstr`, `ADW_AI_TaskExec`, `ADW_AI_TaskMsg`, `ADW_AI_TaskAttach`, `ADW_CustomerPO`, `ADW_CustomerPO_Line`, `ADW_CustomerPO_Val`, `ADW_CustomerPO_Appr`, `ADW_CPO_ERPMapping`
- **Wave 3 — Integrations, Memory & Audit (8 tables)**:
  - `ADW_AI_IntConfig`, `ADW_AI_IntConn` (`Secret_Env_Ref` only — no plaintext secrets), `ADW_AI_IntLog`, `ADW_AI_Conversation`, `ADW_AI_ConvMsg`, `ADW_AI_Memory`, `ADW_AI_KnowledgeDoc`, `ADW_AI_AuditLog`

> For complete column-by-column PostgreSQL types, AD References, foreign keys, list values, unique indexes, Redis keyspace, and optional `pgvector` sidecar schema, see [`erd-idempiere.md`](file:///Users/aji/Documents/MyLab/FactoryHub-Go/docs/ai-office-marketing/erd-idempiere.md).

---

## 3. REST API Specification Summary

- **Phase 1 Endpoints (Active in Backend)**:
  - `GET /api/v1/ai-office/health` — Module health, schema readiness counts, AI provider config, event bus mode
  - `GET /api/v1/ai-office/schema-status` — Live read-only check of all 26 `ADW_*` tables in `information_schema.tables`
  - `GET /api/v1/ai-office/bootstrap` — 9 rooms + 7 AI employees (switches automatically from `blueprint_preview` to `idempiere` once Wave 1 is seeded)
  - `GET /api/v1/ai-office/employees` & `GET /api/v1/ai-office/employees/:id` — Employee roster & profile details
  - `GET /api/v1/ai-office/tasks` — Active & recent AI tasks from `ADW_AI_Task`
  - `GET /api/v1/ai-office/customer-pos` — Incoming Customer PO queue from `ADW_CustomerPO`
  - `GET /api/v1/ai-office/dashboard` — Real database KPI aggregates from `ADW_CustomerPO` + `ADW_AI_TaskExec`
  - `GET /api/v1/ai-office/events` — Server-Sent Events (`text/event-stream`) stream for real-time status updates
- **Phase 3–6 Endpoints**: See [`api-spec.md`](file:///Users/aji/Documents/MyLab/FactoryHub-Go/docs/ai-office-marketing/api-spec.md).

---

## 4. AI Employee Configuration Design (7 Agents)

| Code | Indonesian Title | Zone | Primary Model | Strict Boundary / Guardrail |
| :--- | :--- | :--- | :--- | :--- |
| `EMP_COORDINATOR` | Koordinator AI Marketing | `ZONE_COORD` | OpenAI `gpt-4o-mini` (Fallback: Ollama `qwen3.5:4b`) | Coordinates DAG tasks & summaries; zero ERP write access |
| `EMP_EMAIL_RECEIVER` | Spesialis Penerima Email PO | `ZONE_EMAIL` | Ollama `qwen3.5:4b` | `EMAIL_READ` only + SHA-256 & malware scan on attachments |
| `EMP_PO_READER` | Analis Ekstraksi Dokumen PO | `ZONE_READER` | OpenAI `gpt-4o-mini` (Local: Ollama `qwen3.5:4b`) | Preserves raw document & confidence scores; never invents fields |
| `EMP_CUSTOMER_ANALYST` | Analis Data Customer ERP | `ZONE_ANALYST` | Ollama `qwen3.5:4b` | Strictly `SELECT` `C_BPartner` / `M_Product`; never auto-creates customers |
| `EMP_PO_VALIDATOR` | Validator Aturan Bisnis PO | `ZONE_VALIDATOR` | Deterministic Go Rules + Ollama summary | Code-driven rules (`VALID`, `WARNING`, `REJECTED`, `NEEDS_HUMAN_REVIEW`) |
| `EMP_ERP_OPERATOR` | Operator Sales Order iDempiere | `ZONE_ERP` | Deterministic Go REST + Ollama | Requires `ADW_CustomerPO_Appr.Decision='APPROVED'` + Redis lock before `C_Order` POST |
| `EMP_QUALITY_CHECKER` | Kontrol Kualitas Transaksi ERP | `ZONE_QC` | Deterministic Go Diff + Ollama summary | Reads back created `C_Order` & verifies every header/line field |

Full tool/skill/permission definitions: [`ai-employees.md`](file:///Users/aji/Documents/MyLab/FactoryHub-Go/docs/ai-office-marketing/ai-employees.md).

---

## 5. Detailed Development Roadmap & Monorepo Layout

1. **Phase 1: Foundation** *(Delivered Now)* — ERD/Architecture docs, `backend/config`, `backend/internal/aioffice`, SSE EventBus, Docker Redis/pgvector compose, `/ai-office-marketing` UI shell.
2. **Phase 2: Virtual Office 3D** — Upgrade 9-zone floor plan to Three.js / React Three Fiber (`@react-three/fiber`) isometric 3D scene with smooth camera controls and status animations.
3. **Phase 3: AI Employee Engine** — Hybrid Model Router runtime, permission-gated tool runner, coordinator task engine, and persistent employee chat.
4. **Phase 4: PO Automation** — Email connector (Outlook/Gmail/IMAP), OCR/Excel/PDF parser, customer matcher, deterministic validator, and Human Approval Center.
5. **Phase 5: ERP Integration** — Idempotent iDempiere Sales Order REST API submission (`C_Order`, `C_OrderLine`) and Quality Checker verification.
6. **Phase 6: Monitoring & Security** — Live Executive KPIs, token/cost tracking, audit explorer, prompt-injection & RBAC hardening.

---

## 6. Phase 1 Implementation Checklist

- [x] Architecture, iDempiere 26-table ERD (`ADW_*`), REST API spec, 7-Agent roster, Roadmap documented
- [x] `backend/config/config.go` & `backend/.env.example` updated with non-secret AI Office settings
- [x] `backend/internal/aioffice` (`model.go`, `blueprint.go`, `eventbus.go`, `service.go`, `handler.go`, `service_test.go`) implemented and mounted in `backend/cmd/server/main.go`
- [x] `docker-compose.ai-office.yml` prepared for Redis 7 & optional `pgvector` sidecar
- [x] `frontend/src/api/aiOffice.js` & `frontend/src/pages/ai-office-marketing/AiOfficeMarketingPage.jsx` registered on `/ai-office-marketing` in `frontend/src/App.jsx`
- [ ] **Action Needed from You**: Create Wave 1 tables (`ADW_VO_Room`, `ADW_VO_Desk`, `ADW_VO_Avatar`, `ADW_AI_Employee`, `ADW_AI_Task`, `ADW_AI_ActionHist`) in iDempiere and register `/ai-office-marketing` in `adw_web_portal_menus` / `adw_web_portal_role_menus`.

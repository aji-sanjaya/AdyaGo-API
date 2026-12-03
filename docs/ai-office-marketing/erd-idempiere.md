# iDempiere Application Dictionary (AD) ERD — AdyaAI Marketing Office

This document defines the complete Entity Relationship Design for **AdyaAI Marketing Office** (`AdyaAI Office`).

> **Database Ownership & Security Rule (AGENTS.md Compliance)**
> - All **26 custom tables (`ADW_*`)** live in the iDempiere `adempiere` PostgreSQL schema and are created manually by the administrator in iDempiere Application Dictionary (Window/Table & Column) + PostgreSQL.
> - The AdyaGo Go backend accesses iDempiere PostgreSQL in **strictly `SELECT`-only** mode.
> - All `INSERT` / `UPDATE` / `DocumentAction` operations for `ADW_*` tables and ERP `C_Order` / `C_OrderLine` are executed strictly through the official **iDempiere REST API** (`/api/v1/models/...`) using `backend/internal/idempiere/client.go`.
> - **Redis** (local Docker sidecar) handles real-time SSE pub/sub, task queue coordination, and idempotency locks.
> - **pgvector** (optional local Docker sidecar, separate from iDempiere) stores vector embeddings for semantic retrieval (`ai_embedding_chunk`) and is never placed inside the iDempiere database.

---

## 1. Standard iDempiere Mandatory Columns (Apply to All 26 `ADW_*` Tables)

Every custom table `<TableName>` created in iDempiere **MUST** include these 9 standard iDempiere system columns (omitted from individual table detail tables below for readability unless specifically referenced):

| Column Name | PostgreSQL Type | iDempiere AD Reference | Null / Default | Constraint / Target | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `<TableName>_ID` | `NUMERIC(10,0)` | `ID` | `NOT NULL` | `PRIMARY KEY` | Surrogate integer primary key (iDempiere sequence) |
| `<TableName>_UU` | `VARCHAR(36)` | `String` | `NULL` / auto UUID | `UNIQUE` | Universal UUID required by iDempiere REST API v1 |
| `AD_Client_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL` | FK -> `AD_Client(AD_Client_ID)` | Multi-tenant isolation identifier |
| `AD_Org_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL` | FK -> `AD_Org(AD_Org_ID)` | Organization identifier (`0` or plant org) |
| `IsActive` | `CHAR(1)` | `Yes-No` | `NOT NULL DEFAULT 'Y'` | `CHECK (IsActive IN ('Y','N'))` | Active record flag |
| `Created` | `TIMESTAMP` | `Date+Time` | `NOT NULL DEFAULT NOW()` | - | Creation timestamp |
| `CreatedBy` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NOT NULL` | FK -> `AD_User(AD_User_ID)` | Creator user ID |
| `Updated` | `TIMESTAMP` | `Date+Time` | `NOT NULL DEFAULT NOW()` | - | Last update timestamp |
| `UpdatedBy` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NOT NULL` | FK -> `AD_User(AD_User_ID)` | Last updater user ID |

**Convention Notes**:
- Physical PostgreSQL table/column names in iDempiere are lowercase (`adw_vo_room`, `adw_vo_room_id`); iDempiere REST API `/models/<TableName>` maps cleanly to TableName (`adw_vo_room` or PascalCase configured in `AD_Table.TableName`).
- Never store plaintext API keys, OAuth client secrets, or IMAP passwords in any database table (`Secret_Env_Ref` stores an environment variable / vault reference key only).

---

## 2. Visual Entity Relationship Diagrams

### Domain 1: Virtual Office (`ADW_VO_*`) & AI Workforce Governance (`ADW_AI_Employee`, `ADW_AI_Agent*`)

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
        numeric AD_Client_ID FK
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
        numeric AD_Client_ID FK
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

### Domain 2: AI Task Orchestration (`ADW_AI_Task*`) & Customer PO Automation (`ADW_CustomerPO*`, `ADW_CPO_*`)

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
    ADW_CPO_ERPMapping }o--|| ADW_CustomerPO : maps_customer_defaults

    ADW_AI_Task {
        numeric ADW_AI_Task_ID PK
        varchar DocumentNo UK
        varchar Title
        text Description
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
        text Input_Summary
        text Output_Summary
        text Error_Detail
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
        text Metadata_JSON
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
        timestamp Scanned_At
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
        text Metadata_JSON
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
        numeric Subtotal_Amt
        numeric Tax_Amt
        numeric GrandTotal_Amt
        numeric Matched_BPartner_ID FK
        numeric Matched_BillLoc_ID FK
        numeric Matched_ShipLoc_ID FK
        numeric Matched_Currency_ID FK
        numeric Matched_PriceList_ID FK
        numeric Matched_Warehouse_ID FK
        numeric Matched_DocType_ID FK
        numeric ERP_Order_ID FK
        varchar ERP_Order_DocNo
        varchar Workflow_Status
        varchar Validation_Status
        numeric Extraction_Confidence
        text Extracted_Raw_JSON
        text Confidence_JSON
        varchar File_SHA256
        numeric Processing_Duration_Ms
        varchar QC_Status
        text QC_Report_JSON
        text Remarks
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
        numeric Tax_Rate
        timestamp Delivery_Date
        numeric Matched_Product_ID FK
        numeric Matched_UOM_ID FK
        numeric Matched_Tax_ID FK
        numeric ERP_OrderLine_ID FK
        numeric Confidence_Score
        text Field_Confidence_JSON
        varchar Validation_Status
        text Validation_Notes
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
        numeric Resolved_By_User_ID FK
        timestamp Resolved_At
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
        varchar Default_PaymentRule
        numeric Default_PaymentTerm_ID FK
        numeric Default_Tax_ID FK
        text Field_Mapping_JSON
        text Product_CrossRef_JSON
        numeric Price_Tolerance_Pct
        char Auto_Approve_Enabled
        numeric Max_Auto_Approve_Amt
    }
```

### Domain 3: Integrations (`ADW_AI_Int*`), Memory & Knowledge (`ADW_AI_Conv*`, `ADW_AI_Memory`, `ADW_AI_KnowledgeDoc`), and Audit (`ADW_AI_AuditLog`)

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
        text Settings_JSON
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
        text Last_Error
    }

    ADW_AI_IntLog {
        numeric ADW_AI_IntLog_ID PK
        numeric ADW_AI_IntConn_ID FK
        numeric ADW_AI_Task_ID FK
        numeric ADW_CustomerPO_ID FK
        varchar Direction
        varchar Operation_Name
        varchar Endpoint_Path
        varchar HTTP_Method
        numeric HTTP_Status
        varchar Idempotency_Key
        text Request_Summary_JSON
        text Response_Summary_JSON
        numeric Duration_Ms
        char Is_Success
        text Error_Message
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
        numeric Latency_Ms
        text Metadata_JSON
    }

    ADW_AI_Memory {
        numeric ADW_AI_Memory_ID PK
        numeric ADW_AI_Employee_ID FK
        varchar Memory_Type
        varchar Scope_Key
        text Summary_Text
        text Payload_JSON
        numeric Importance_Score
        varchar Vector_Ref_ID
        timestamp Expires_At
    }

    ADW_AI_KnowledgeDoc {
        numeric ADW_AI_KnowledgeDoc_ID PK
        varchar Doc_Code UK
        varchar Title
        varchar Category
        numeric C_BPartner_ID FK
        text Content_Text
        varchar Source_File_Path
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
        varchar IP_Address
        varchar Severity
        text Before_JSON
        text After_JSON
        text Message_Text
    }
```

---

## 3. Complete Column Specifications by Creation Wave

### Wave 1 — Core Foundation & Virtual Office (6 Tables)

Create Wave 1 tables first so `/ai-office-marketing` switches from **Mode Pratinjau Blueprint** to **Live Database Mode**.

#### 1. `ADW_VO_Room` (Virtual Office Zones / Rooms)
Purpose: Stores the 9 spatial zones of AdyaAI Marketing Office (Marketing Manager Office, AI Coordinator Desk, 6 Specialist Desks, Meeting Room).

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `Room_Code` | `VARCHAR(40)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Room_Code)` | Unique zone key (`ROOM_MGR`, `ZONE_COORD`, `ROOM_MEET`, etc.) |
| `Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Display name (e.g., `Ruang Manager Marketing`) |
| `Room_Type` | `VARCHAR(30)` | `List` | `NOT NULL` | `[MANAGER_OFFICE, WORKSTATION_ZONE, MEETING_ROOM, LOUNGE]` |
| `Department_Code` | `VARCHAR(30)` | `String` | `DEFAULT 'MKT'` | Department badge code |
| `Signage_Text` | `VARCHAR(80)` | `String` | `NULL` | 3D overhead wall/desk sign label |
| `Pos_X` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | 3D X center coordinate |
| `Pos_Y` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | 3D Y elevation |
| `Pos_Z` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | 3D Z center coordinate |
| `Width` | `NUMERIC(8,2)` | `Number` | `DEFAULT 4 NOT NULL` | Room footprint width (meters) |
| `Depth` | `NUMERIC(8,2)` | `Number` | `DEFAULT 4 NOT NULL` | Room footprint depth (meters) |
| `Floor_Style` | `VARCHAR(40)` | `String` | `DEFAULT 'OAK_WOOD'` | Floor material preset (`OAK_WOOD`, `WALNUT_WOOD`, `GLASS_ACCENT`) |

Recommended Index: `UNIQUE INDEX uq_adw_vo_room_code ON adw_vo_room (ad_client_id, room_code)`.

#### 2. `ADW_VO_Desk` (Individual Workstations)
Purpose: Represents physical/virtual desks inside an `ADW_VO_Room`.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_VO_Room_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_VO_Room` | Parent room/zone |
| `Desk_Code` | `VARCHAR(40)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Desk_Code)` | Workstation identifier (`DESK_COORD`, `DESK_EMAIL`, etc.) |
| `Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Workstation label |
| `Signage_Text` | `VARCHAR(80)` | `String` | `NULL` | Desk nameplate label |
| `Desk_Type` | `VARCHAR(30)` | `List` | `DEFAULT 'SINGLE_AI'` | `[MANAGER, SUPERVISOR, SINGLE_AI, MEETING_TABLE]` |
| `Pos_X` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | 3D X coordinate |
| `Pos_Y` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | 3D Y coordinate |
| `Pos_Z` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | 3D Z coordinate |
| `Rotation_Y` | `NUMERIC(8,2)` | `Number` | `DEFAULT 0 NOT NULL` | Facing angle in radians/degrees |

Recommended Indexes: `INDEX idx_adw_vo_desk_room ON adw_vo_desk (adw_vo_room_id)`.

#### 3. `ADW_VO_Avatar` (3D Avatar Appearance Presets)
Purpose: Visual 3D mesh/material configuration and animation mapping per avatar.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `Avatar_Code` | `VARCHAR(40)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Avatar_Code)` | Preset key (`AV_COORD`, `AV_READER`, etc.) |
| `Name` | `VARCHAR(80)` | `String` | `NOT NULL` | Avatar preset name |
| `Model_Preset` | `VARCHAR(40)` | `String` | `DEFAULT 'STYLIZED_BOT'` | Three.js/GLTF preset identifier |
| `Primary_Color` | `VARCHAR(20)` | `String` | `DEFAULT '#4F46E5'` | Primary hex color |
| `Accent_Color` | `VARCHAR(20)` | `String` | `DEFAULT '#06B6D4'` | Secondary accent hex color |
| `Accessory_JSON` | `TEXT` | `Text` | `NULL` | JSON styling props (headset, visor, clipboard, glasses) |
| `Idle_Anim` | `VARCHAR(40)` | `String` | `DEFAULT 'IDLE_BREATHE'` | Animation state when `AVAILABLE` |
| `Working_Anim` | `VARCHAR(40)` | `String` | `DEFAULT 'TYPING_FAST'` | Animation state when `WORKING` / `THINKING` |
| `Avatar_Image_URL` | `VARCHAR(255)` | `URL` | `NULL` | Optional 2D portrait thumbnail URL |

#### 4. `ADW_AI_Employee` (AI Workforce Roster)
Purpose: Master profile, workstation binding, status tracker, and model routing config for all 7 AI employees.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `Value` | `VARCHAR(40)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Value)` | Immutable agent code (`EMP_COORDINATOR`, `EMP_EMAIL_RECEIVER`, etc.) |
| `Name` | `VARCHAR(100)` | `String` | `NOT NULL` | Agent display name (e.g., `Nadia — Koordinator AI Marketing`) |
| `Job_Title` | `VARCHAR(120)` | `String` | `NOT NULL` | Job title displayed in office & profile drawer |
| `Role_Type` | `VARCHAR(30)` | `List` | `NOT NULL` | `[SUPERVISOR, RECEIVER, READER, VALIDATOR, ANALYST, OPERATOR, QC]` |
| `Department` | `VARCHAR(60)` | `String` | `DEFAULT 'Marketing' NOT NULL` | Department name |
| `Description` | `TEXT` | `Text` | `NULL` | Full job description and responsibilities |
| `ADW_VO_Desk_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_VO_Desk` | Assigned workstation |
| `ADW_VO_Avatar_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_VO_Avatar` | Assigned avatar preset |
| `Supervisor_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Employee`) | `NULL`, FK -> `ADW_AI_Employee` | Supervisor AI employee (self-FK to Coordinator) |
| `Current_Status` | `VARCHAR(30)` | `List` | `DEFAULT 'OFFLINE' NOT NULL` | `[AVAILABLE, WORKING, THINKING, WAITING_APPROVAL, COMPLETED, FAILED, OFFLINE]` |
| `Current_Task_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Task`) | `NULL`, FK -> `ADW_AI_Task` | Active task currently executed (must stay `NULL` when idle/offline) |
| `Model_Provider` | `VARCHAR(20)` | `List` | `DEFAULT 'OLLAMA' NOT NULL` | Primary provider `[OLLAMA, OPENAI]` |
| `Model_Name` | `VARCHAR(80)` | `String` | `DEFAULT 'qwen3.5:4b' NOT NULL` | Primary model identifier |
| `Fallback_Provider` | `VARCHAR(20)` | `List` | `NULL` | Optional fallback `[OLLAMA, OPENAI]` |
| `Fallback_Model` | `VARCHAR(80)` | `String` | `NULL` | Optional fallback model name |
| `Temperature` | `NUMERIC(4,2)` | `Number` | `DEFAULT 0.10 NOT NULL` | Sampling temperature (`0.00` - `1.00`) |
| `Max_Tokens` | `NUMERIC(10,0)` | `Integer` | `DEFAULT 2048 NOT NULL` | Output token cap per turn |
| `Last_Active_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Last real heartbeat / execution timestamp |

Recommended Indexes: `INDEX idx_adw_ai_emp_status ON adw_ai_employee (ad_client_id, current_status)`.

#### 5. `ADW_AI_Task` (Orchestrated Unit of Work)
Purpose: Stores every user/email/system task assigned to an AI employee, tracking dependencies and workflow step progression.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DocumentNo` | `VARCHAR(40)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, DocumentNo)` | Sequential task code (e.g., `TSK-202612-0001`) |
| `Title` | `VARCHAR(200)` | `String` | `NOT NULL` | Short task title |
| `Description` | `TEXT` | `Text` | `NULL` | Detailed instructions / payload context |
| `Task_Type` | `VARCHAR(40)` | `List` | `NOT NULL` | `[EMAIL_POLL, PO_EXTRACT, CUSTOMER_MATCH, PO_VALIDATE, HUMAN_REVIEW, ERP_CREATE_SO, QC_VERIFY, AD_HOC_CHAT]` |
| `Workflow_Step` | `VARCHAR(30)` | `List` | `NULL` | `[EMAIL_RECEIVED, DOC_PROCESSING, CUSTOMER_MATCHING, DATA_VALIDATION, HUMAN_REVIEW, ERP_PROCESSING, QUALITY_CHECK, COMPLETION]` |
| `Priority` | `NUMERIC(3,0)` | `Integer` | `DEFAULT 50 NOT NULL` | Execution priority (`10` urgent, `50` normal, `90` low) |
| `Status` | `VARCHAR(30)` | `List` | `DEFAULT 'QUEUED' NOT NULL` | `[QUEUED, ASSIGNED, WORKING, THINKING, WAITING_APPROVAL, COMPLETED, FAILED, CANCELLED]` |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Assigned AI employee |
| `Parent_Task_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Task`) | `NULL`, FK -> `ADW_AI_Task` | Parent coordinator task |
| `Depends_On_Task_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Task`) | `NULL`, FK -> `ADW_AI_Task` | Upstream blocking dependency |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_CustomerPO` | Linked Customer PO record (added after Wave 2 table exists) |
| `Requested_By_User_ID` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NULL`, FK -> `AD_User` | Human requester if triggered manually |
| `Idempotency_Key` | `VARCHAR(120)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Idempotency_Key)` | Prevents duplicate task execution |
| `Started_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Real execution start time |
| `Completed_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Real completion/failure time |
| `Duration_Ms` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0` | Total elapsed milliseconds |
| `Error_Message` | `TEXT` | `Text` | `NULL` | Failure reason if `Status = 'FAILED'` |
| `Result_JSON` | `TEXT` | `Text` | `NULL` | Structured task output |

Recommended Indexes: `INDEX idx_adw_ai_task_emp_status ON adw_ai_task (adw_ai_employee_id, status, created DESC)`.

#### 6. `ADW_AI_ActionHist` (Real-Time Status & Action Timeline)
Purpose: Immutable log of every employee state transition (`AVAILABLE` -> `WORKING` -> `WAITING_APPROVAL` -> `COMPLETED`) and tool invocation.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | AI employee emitting the event |
| `ADW_AI_Task_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_AI_Task` | Associated task |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_CustomerPO` | Associated PO (nullable) |
| `From_Status` | `VARCHAR(30)` | `String` | `NULL` | Previous employee status |
| `To_Status` | `VARCHAR(30)` | `String` | `NOT NULL` | New employee status |
| `Action_Code` | `VARCHAR(60)` | `String` | `NOT NULL` | Event action (`TASK_STARTED`, `TOOL_CALLED`, `APPROVAL_REQUESTED`, `TASK_COMPLETED`) |
| `Tool_Name` | `VARCHAR(80)` | `String` | `NULL` | Executed tool code if applicable |
| `Summary_Text` | `TEXT` | `Text` | `NULL` | Concise summary displayed in Employee Profile timeline |
| `Duration_Ms` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0` | Duration of this action step |
| `Is_Success` | `CHAR(1)` | `Yes-No` | `DEFAULT 'Y' NOT NULL` | Outcome indicator (`Y`/`N`) |
| `Metadata_JSON` | `TEXT` | `Text` | `NULL` | Structured event attributes |

Recommended Indexes: `INDEX idx_adw_ai_acthist_emp ON adw_ai_actionhist (adw_ai_employee_id, created DESC)`.

---

### Wave 2 — AI Governance & Customer PO Automation (12 Tables)

#### 7. `ADW_AI_AgentSkill`
Purpose: Defines capabilities shown in each employee's profile and used by the Coordinator when routing tasks.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Owner agent |
| `Skill_Code` | `VARCHAR(50)` | `String` | `NOT NULL`, `UNIQUE(ADW_AI_Employee_ID, Skill_Code)` | Unique skill slug (`OCR_PDF_PO`, `MATCH_BPARTNER`) |
| `Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Skill display title |
| `Category` | `VARCHAR(40)` | `List` | `NOT NULL` | `[ORCHESTRATION, EMAIL, EXTRACTION, VALIDATION, ERP, QC]` |
| `Proficiency_Level` | `NUMERIC(3,0)` | `Integer` | `DEFAULT 100` | Relative routing weight (`1`-`100`) |
| `Config_JSON` | `TEXT` | `Text` | `NULL` | Skill-specific configuration parameters |

#### 8. `ADW_AI_AgentTool`
Purpose: Whitelisted callable functions/tools assigned to an AI employee.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Owner agent |
| `Tool_Code` | `VARCHAR(60)` | `String` | `NOT NULL`, `UNIQUE(ADW_AI_Employee_ID, Tool_Code)` | Internal Go tool name (`erp.create_sales_order`, `db.lookup_bpartner`) |
| `Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Human-readable tool title |
| `Description` | `TEXT` | `Text` | `NULL` | Tool description injected into LLM tool schema |
| `Tool_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[READ, WRITE, EXTERNAL, VALIDATION]` |
| `Requires_Approval` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | Whether human approval record must exist before execution |
| `Schema_JSON` | `TEXT` | `Text` | `NULL` | JSON Schema for tool arguments |
| `Rate_Limit_Per_Min` | `NUMERIC(6,0)` | `Integer` | `DEFAULT 30` | Maximum calls per minute |

#### 9. `ADW_AI_AgentPerm`
Purpose: Least-privilege resource permission policy enforced by deterministic Go middleware before any tool executes.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Target AI employee |
| `Resource_Name` | `VARCHAR(60)` | `String` | `NOT NULL` | Resource identifier (`C_Order`, `C_BPartner`, `M_Product`, `CORP_INBOX`, `ADW_CustomerPO`) |
| `Action_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[SELECT, CREATE, UPDATE, PROCESS, EMAIL_READ]` (Never `DELETE` on ERP!) |
| `Is_Allowed` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | Explicit allow/deny flag (`'Y'`/`'N'`) |
| `Requires_Human_Approval` | `CHAR(1)` | `Yes-No` | `DEFAULT 'Y' NOT NULL` | Forces approved `ADW_CustomerPO_Appr` before write |
| `Constraint_JSON` | `TEXT` | `Text` | `NULL` | Extra deterministic constraints (e.g., `{"issotrx":"Y"}`) |

Recommended Index: `UNIQUE INDEX uq_adw_ai_perm ON adw_ai_agentperm (adw_ai_employee_id, resource_name, action_type)`.

#### 10. `ADW_AI_AgentInstr`
Purpose: Versioned system prompts, SOP rules, and anti-prompt-injection guardrails per AI employee.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Target AI employee |
| `Version_No` | `NUMERIC(5,0)` | `Integer` | `DEFAULT 1 NOT NULL` | Version number |
| `Instruction_Type` | `VARCHAR(30)` | `List` | `NOT NULL` | `[SYSTEM, SOP, GUARDRAIL, OUTPUT_SCHEMA]` |
| `Title` | `VARCHAR(150)` | `String` | `NOT NULL` | Instruction title |
| `Content_Text` | `TEXT` | `Text` | `NOT NULL` | Prompt/instruction body |
| `Is_Current` | `CHAR(1)` | `Yes-No` | `DEFAULT 'Y' NOT NULL` | Active instruction version flag |

#### 11. `ADW_AI_TaskExec`
Purpose: Captures per-attempt LLM inference metrics, token usage, latency, and estimated USD cost for monitoring.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Task_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Task` | Parent task |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Executing employee |
| `Attempt_No` | `NUMERIC(3,0)` | `Integer` | `DEFAULT 1 NOT NULL` | Retry attempt index |
| `Status` | `VARCHAR(20)` | `List` | `NOT NULL` | `[RUNNING, SUCCEEDED, FAILED]` |
| `Model_Provider` | `VARCHAR(20)` | `List` | `NOT NULL` | `[OLLAMA, OPENAI, DETERMINISTIC]` |
| `Model_Name` | `VARCHAR(80)` | `String` | `NOT NULL` | Exact model invoked (`qwen3.5:4b`, `gpt-4o-mini`, `rule-engine`) |
| `Prompt_Tokens` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0 NOT NULL` | Input tokens |
| `Completion_Tokens` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0 NOT NULL` | Output tokens |
| `Total_Tokens` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0 NOT NULL` | Total tokens |
| `Estimated_Cost_USD` | `NUMERIC(12,6)` | `Cost+Price` | `DEFAULT 0 NOT NULL` | `$0` for local Ollama, computed pricing for OpenAI |
| `Latency_Ms` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0 NOT NULL` | Inference/step latency in ms |
| `Tool_Calls_JSON` | `TEXT` | `Text` | `NULL` | Sanitized tool calls list |
| `Input_Summary` | `TEXT` | `Text` | `NULL` | Truncated prompt summary (redacted) |
| `Output_Summary` | `TEXT` | `Text` | `NULL` | Truncated output summary |
| `Error_Detail` | `TEXT` | `Text` | `NULL` | Stack/error message on failure |
| `Started_At` | `TIMESTAMP` | `Date+Time` | `NOT NULL` | Attempt start |
| `Finished_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Attempt finish |

#### 12. `ADW_AI_TaskMsg`
Purpose: Inter-agent handoffs and task collaboration messages between AI employees and Marketing users.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Task_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Task` | Parent task |
| `Sender_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[USER, AGENT, SYSTEM]` |
| `Sender_User_ID` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NULL`, FK -> `AD_User` | Human sender if `USER` |
| `Sender_Employee_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Employee`) | `NULL`, FK -> `ADW_AI_Employee` | Agent sender if `AGENT` |
| `Target_Employee_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Employee`) | `NULL`, FK -> `ADW_AI_Employee` | Receiving agent |
| `Message_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[INSTRUCTION, HANDOFF, RESULT, QUESTION, ERROR]` |
| `Content_Text` | `TEXT` | `Text` | `NOT NULL` | Collaboration message |
| `Metadata_JSON` | `TEXT` | `Text` | `NULL` | Structured metadata |

#### 13. `ADW_AI_TaskAttach`
Purpose: Stores downloaded PO attachments metadata, SHA-256 deduplication hash, malware scan outcome, and raw OCR text.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Task_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Task` | Linked ingestion/reading task |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_CustomerPO` | Linked Customer PO |
| `File_Name` | `VARCHAR(255)` | `String` | `NOT NULL` | Sanitized original file name |
| `Content_Type` | `VARCHAR(100)` | `String` | `NOT NULL` | MIME type (`application/pdf`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `image/png`, `image/jpeg`) |
| `File_Size_Bytes` | `NUMERIC(12,0)` | `Integer` | `NOT NULL` | Verified file byte size |
| `SHA256_Hash` | `VARCHAR(64)` | `String` | `NOT NULL` | Hex SHA-256 digest for duplicate detection |
| `Storage_Path` | `VARCHAR(500)` | `String` | `NOT NULL` | Controlled server storage path (never user-supplied path) |
| `Scan_Status` | `VARCHAR(20)` | `List` | `DEFAULT 'PENDING' NOT NULL` | `[PENDING, CLEAN, INFECTED, BLOCKED]` |
| `Scanned_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Timestamp of magic-byte & malware scan |
| `OCR_Status` | `VARCHAR(20)` | `List` | `DEFAULT 'PENDING'` | `[PENDING, NOT_NEEDED, COMPLETED, FAILED]` |
| `Extracted_Text` | `TEXT` | `Text` | `NULL` | Extracted raw document text before JSON structuring |

Recommended Index: `INDEX idx_adw_ai_attach_sha ON adw_ai_taskattach (ad_client_id, sha256_hash)`.

#### 14. `ADW_CustomerPO` (Core Business Entity)
Purpose: Master Customer Purchase Order staging header bridging incoming emails/attachments to iDempiere `C_Order`.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DocumentNo` | `VARCHAR(40)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, DocumentNo)` | Internal tracking number (`CPO-202612-0001`) |
| `Email_Message_ID` | `VARCHAR(255)` | `String` | `NULL`, `UNIQUE(AD_Client_ID, Email_Message_ID)` | RFC-5322 Message-ID for email deduplication |
| `Email_From` | `VARCHAR(255)` | `String` | `NULL` | Sender email address |
| `Email_Subject` | `VARCHAR(500)` | `String` | `NULL` | Email subject |
| `Email_Received_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Incoming email timestamp |
| `Source_Channel` | `VARCHAR(30)` | `List` | `NOT NULL` | `[OUTLOOK, GMAIL, IMAP, MANUAL_UPLOAD]` |
| `Customer_Name_Raw` | `VARCHAR(255)` | `String` | `NULL` | Raw customer name extracted from PO |
| `Customer_PO_No` | `VARCHAR(100)` | `String` | `NULL` | Extracted customer PO reference (`POReference` in `C_Order`) |
| `PO_Date` | `TIMESTAMP` | `Date` | `NULL` | Extracted customer PO date (`DateOrdered`) |
| `Delivery_Date` | `TIMESTAMP` | `Date` | `NULL` | Requested delivery date (`DatePromised`) |
| `Currency_Code_Raw` | `VARCHAR(15)` | `String` | `NULL` | Extracted ISO currency code (`IDR`, `USD`, `JPY`) |
| `Subtotal_Amt` | `NUMERIC(18,2)` | `Amount` | `DEFAULT 0` | Extracted subtotal |
| `Tax_Amt` | `NUMERIC(18,2)` | `Amount` | `DEFAULT 0` | Extracted tax total |
| `GrandTotal_Amt` | `NUMERIC(18,2)` | `Amount` | `DEFAULT 0` | Extracted grand total |
| `Matched_BPartner_ID` | `NUMERIC(10,0)` | `Search` (`C_BPartner`) | `NULL`, FK -> `C_BPartner` | Matched ERP Customer (read-only master lookup; never auto-created) |
| `Matched_BillLoc_ID` | `NUMERIC(10,0)` | `Table` (`C_BPartner_Location`) | `NULL`, FK -> `C_BPartner_Location` | Matched Bill-To location |
| `Matched_ShipLoc_ID` | `NUMERIC(10,0)` | `Table` (`C_BPartner_Location`) | `NULL`, FK -> `C_BPartner_Location` | Matched Ship-To location |
| `Matched_Currency_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_Currency` | Matched `C_Currency_ID` |
| `Matched_PriceList_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `M_PriceList` | Matched Sales Price List |
| `Matched_Warehouse_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `M_Warehouse` | Matched shipping warehouse |
| `Matched_DocType_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_DocType` | Target Sales Order Document Type |
| `ERP_Order_ID` | `NUMERIC(10,0)` | `Search` (`C_Order`) | `NULL`, FK -> `C_Order` | Created iDempiere Sales Order ID |
| `ERP_Order_DocNo` | `VARCHAR(40)` | `String` | `NULL` | Created iDempiere Sales Order `DocumentNo` |
| `Workflow_Status` | `VARCHAR(30)` | `List` | `DEFAULT 'EMAIL_RECEIVED' NOT NULL` | `[EMAIL_RECEIVED, EXTRACTING, MATCHING, VALIDATING, PENDING_REVIEW, APPROVED, REJECTED, ERP_PROCESSING, QC_CHECKING, COMPLETED, FAILED]` |
| `Validation_Status` | `VARCHAR(30)` | `List` | `DEFAULT 'NEEDS_HUMAN_REVIEW' NOT NULL` | `[VALID, WARNING, REJECTED, NEEDS_HUMAN_REVIEW]` |
| `Extraction_Confidence` | `NUMERIC(5,4)` | `Number` | `DEFAULT 0` | Overall confidence (`0.0000` - `1.0000`) |
| `Extracted_Raw_JSON` | `TEXT` | `Text` | `NULL` | Full structured extraction JSON preserving source fields |
| `Confidence_JSON` | `TEXT` | `Text` | `NULL` | Header field-level confidence scores JSON |
| `File_SHA256` | `VARCHAR(64)` | `String` | `NULL` | Primary PO document hash |
| `Processing_Duration_Ms` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0` | End-to-end processing time |
| `QC_Status` | `VARCHAR(20)` | `List` | `NULL` | `[PENDING, PASSED, DISCREPANCY]` |
| `QC_Report_JSON` | `TEXT` | `Text` | `NULL` | Quality Checker comparison report JSON |
| `Remarks` | `TEXT` | `Text` | `NULL` | Reviewer / system notes |
| `Is_Deleted` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | Soft delete flag (`'Y'`/`'N'`) |

Recommended Unique Index (Duplicate PO Guard):
`CREATE UNIQUE INDEX uq_adw_cpo_bpartner_pono ON adw_customerpo (ad_client_id, matched_bpartner_id, LOWER(customer_po_no)) WHERE matched_bpartner_id IS NOT NULL AND customer_po_no IS NOT NULL AND is_deleted = 'N';`

#### 15. `ADW_CustomerPO_Line`
Purpose: Line items extracted from a Customer PO and matched to `M_Product`, `C_UOM`, and `C_Tax`.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_CustomerPO` | Parent PO header |
| `Line_No` | `NUMERIC(10,0)` | `Integer` | `DEFAULT 10 NOT NULL` | Line sequence (`10, 20, 30...`) |
| `Part_No_Raw` | `VARCHAR(100)` | `String` | `NULL` | Extracted part number |
| `Customer_SKU_Raw` | `VARCHAR(100)` | `String` | `NULL` | Customer-specific SKU if listed separately |
| `Description_Raw` | `VARCHAR(500)` | `String` | `NULL` | Extracted item description |
| `Qty_Ordered` | `NUMERIC(18,4)` | `Quantity` | `DEFAULT 0 NOT NULL` | Extracted / corrected quantity |
| `UOM_Raw` | `VARCHAR(30)` | `String` | `NULL` | Raw unit of measure (`Pcs`, `Box`, `Kg`) |
| `Unit_Price` | `NUMERIC(18,6)` | `Cost+Price` | `DEFAULT 0 NOT NULL` | Extracted / corrected unit price |
| `Line_Net_Amt` | `NUMERIC(18,2)` | `Amount` | `DEFAULT 0 NOT NULL` | Computed `Qty * Unit_Price` |
| `Tax_Rate` | `NUMERIC(6,2)` | `Number` | `DEFAULT 0` | Extracted tax rate percentage |
| `Delivery_Date` | `TIMESTAMP` | `Date` | `NULL` | Line-level delivery schedule if specified |
| `Matched_Product_ID` | `NUMERIC(10,0)` | `Search` (`M_Product`) | `NULL`, FK -> `M_Product` | Matched ERP Product |
| `Matched_UOM_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_UOM` | Matched ERP UOM |
| `Matched_Tax_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_Tax` | Matched ERP Tax |
| `ERP_OrderLine_ID` | `NUMERIC(10,0)` | `Search` (`C_OrderLine`) | `NULL`, FK -> `C_OrderLine` | Created Sales Order Line ID |
| `Confidence_Score` | `NUMERIC(5,4)` | `Number` | `DEFAULT 0` | Line overall confidence |
| `Field_Confidence_JSON` | `TEXT` | `Text` | `NULL` | Per-field confidence scores JSON |
| `Validation_Status` | `VARCHAR(30)` | `List` | `DEFAULT 'NEEDS_HUMAN_REVIEW' NOT NULL` | `[VALID, WARNING, REJECTED, NEEDS_HUMAN_REVIEW]` |
| `Validation_Notes` | `TEXT` | `Text` | `NULL` | Concise validation findings on this line |
| `Is_Corrected` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | `'Y'` if manually adjusted by human reviewer |

#### 16. `ADW_CustomerPO_Val`
Purpose: Deterministic business rule findings recorded by the Validation Engine (`AI PO Validator`).

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_CustomerPO` | Target PO header |
| `ADW_CustomerPO_Line_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_CustomerPO_Line` | Optional target PO line |
| `Rule_Code` | `VARCHAR(50)` | `String` | `NOT NULL` | Deterministic rule ID (`VAL_DUP_PO`, `VAL_PRICE_DIFF`, `VAL_UNKNOWN_CUST`) |
| `Rule_Category` | `VARCHAR(30)` | `List` | `NOT NULL` | `[CUSTOMER, DUPLICATE, PRODUCT, QTY, UOM, PRICE, DATE, CURRENCY, COMPLETENESS]` |
| `Severity` | `VARCHAR(15)` | `List` | `NOT NULL` | `[INFO, WARNING, ERROR]` |
| `Field_Name` | `VARCHAR(60)` | `String` | `NULL` | Affected field name |
| `Expected_Value` | `VARCHAR(255)` | `String` | `NULL` | Expected ERP/rule value |
| `Actual_Value` | `VARCHAR(255)` | `String` | `NULL` | Extracted value |
| `Message_Text` | `TEXT` | `Text` | `NOT NULL` | Human-readable finding |
| `Is_Resolved` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | Resolved by human correction/override |
| `Resolved_By_User_ID` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NULL`, FK -> `AD_User` | User resolving finding |
| `Resolved_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Resolution timestamp |

#### 17. `ADW_CustomerPO_Appr`
Purpose: Human-in-the-loop review record storing field corrections diff, remarks, and explicit sign-off required before ERP write.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_CustomerPO` | PO under review |
| `ADW_AI_Task_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_AI_Task` | Review/ERP gate task |
| `Reviewer_User_ID` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NULL`, FK -> `AD_User` | Authorized approver |
| `Reviewer_Role_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `AD_Role` | Active role used during approval |
| `Decision` | `VARCHAR(25)` | `List` | `DEFAULT 'PENDING' NOT NULL` | `[PENDING, APPROVED, REJECTED, REVISION_REQUESTED]` |
| `Corrections_Diff_JSON` | `TEXT` | `Text` | `NULL` | JSON before/after diff of human edits |
| `Remarks` | `TEXT` | `Text` | `NULL` | Approver notes / rejection reason |
| `Decided_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Approval/rejection timestamp |

#### 18. `ADW_CPO_ERPMapping`
Purpose: Customer-specific field mappings, SKU cross-references, default ERP Sales Order attributes, and price tolerances.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `C_BPartner_ID` | `NUMERIC(10,0)` | `Search` (`C_BPartner`) | `NULL`, FK -> `C_BPartner` | Specific customer (`NULL` = company-wide fallback template) |
| `Mapping_Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Mapping profile name |
| `Priority_Order` | `NUMERIC(5,0)` | `Integer` | `DEFAULT 100 NOT NULL` | Lower value evaluated first |
| `Default_DocType_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_DocType` | Sales Order `C_DocTypeTarget_ID` |
| `Default_Warehouse_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `M_Warehouse` | Default `M_Warehouse_ID` |
| `Default_PriceList_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `M_PriceList` | Default Sales `M_PriceList_ID` |
| `Default_Currency_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_Currency` | Default `C_Currency_ID` |
| `Default_PaymentRule` | `VARCHAR(5)` | `String` | `NULL` | iDempiere `PaymentRule` code |
| `Default_PaymentTerm_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_PaymentTerm` | Default `C_PaymentTerm_ID` |
| `Default_Tax_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `C_Tax` | Default `C_Tax_ID` |
| `Field_Mapping_JSON` | `TEXT` | `Text` | `NULL` | Configurable customer PO column/header mapping JSON |
| `Product_CrossRef_JSON` | `TEXT` | `Text` | `NULL` | Optional extra customer-part-to-`M_Product` hints JSON |
| `Price_Tolerance_Pct` | `NUMERIC(6,2)` | `Number` | `DEFAULT 0.00 NOT NULL` | Allowed price variance % before WARNING/ERROR |
| `Auto_Approve_Enabled` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | Must stay `'N'` unless explicitly authorized by Marketing policy |
| `Max_Auto_Approve_Amt` | `NUMERIC(18,2)` | `Amount` | `DEFAULT 0` | Cap if STP auto-approve is ever enabled |

---

### Wave 3 — Integrations, Memory & Enterprise Audit (8 Tables)

#### 19. `ADW_AI_IntConfig`
Purpose: Non-secret endpoint/polling/retry configuration for Outlook, Gmail, IMAP, iDempiere REST, Ollama, OpenAI, and Redis.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `Config_Key` | `VARCHAR(60)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Config_Key)` | Config identifier |
| `Integration_Type` | `VARCHAR(30)` | `List` | `NOT NULL` | `[EMAIL_IMAP, EMAIL_OUTLOOK, EMAIL_GMAIL, IDEMPIERE_REST, OLLAMA, OPENAI, REDIS]` |
| `Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Integration config name |
| `Base_URL` | `VARCHAR(255)` | `URL` | `NULL` | Non-secret endpoint/host URL |
| `Settings_JSON` | `TEXT` | `Text` | `NULL` | Non-secret JSON settings (folder name, filter query, model options) |
| `Poll_Interval_Sec` | `NUMERIC(6,0)` | `Integer` | `DEFAULT 60` | Inbox polling interval |
| `Timeout_Sec` | `NUMERIC(6,0)` | `Integer` | `DEFAULT 30` | Request timeout |
| `Max_Retries` | `NUMERIC(3,0)` | `Integer` | `DEFAULT 3` | Transient retry count |
| `Is_Enabled` | `CHAR(1)` | `Yes-No` | `DEFAULT 'Y' NOT NULL` | Integration toggle |

#### 20. `ADW_AI_IntConn`
Purpose: Connection health status and environment/vault secret reference (**never stores plaintext passwords or tokens**).

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_IntConfig_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_IntConfig` | Parent config |
| `Connection_Code` | `VARCHAR(60)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Connection_Code)` | Unique connection code |
| `Name` | `VARCHAR(120)` | `String` | `NOT NULL` | Connection display label |
| `Auth_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[OAUTH2, API_KEY, IMAP_TLS, BEARER]` |
| `Account_Identifier` | `VARCHAR(150)` | `String` | `NULL` | Non-secret mailbox address or account name (`po-intake@company.com`) |
| `Secret_Env_Ref` | `VARCHAR(120)` | `String` | `NULL` | Name of env var or Vault secret key (e.g., `AI_OFFICE_EMAIL_PASS_REF`) |
| `Health_Status` | `VARCHAR(20)` | `List` | `DEFAULT 'DISCONNECTED' NOT NULL` | `[HEALTHY, DEGRADED, DISCONNECTED]` |
| `Last_Checked_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Last health probe time |
| `Last_Error` | `TEXT` | `Text` | `NULL` | Last connection diagnostic |

#### 21. `ADW_AI_IntLog`
Purpose: Outbound/inbound ERP & email integration transaction log with idempotency keys.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_IntConn_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_AI_IntConn` | Connection used |
| `ADW_AI_Task_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_AI_Task` | Originating task |
| `ADW_CustomerPO_ID` | `NUMERIC(10,0)` | `Table Direct` | `NULL`, FK -> `ADW_CustomerPO` | Linked Customer PO |
| `Direction` | `VARCHAR(15)` | `List` | `NOT NULL` | `[INBOUND, OUTBOUND]` |
| `Operation_Name` | `VARCHAR(80)` | `String` | `NOT NULL` | Operation (`CREATE_SALES_ORDER`, `FETCH_EMAIL`, `VERIFY_ORDER`) |
| `Endpoint_Path` | `VARCHAR(255)` | `String` | `NULL` | API path |
| `HTTP_Method` | `VARCHAR(10)` | `String` | `NULL` | `GET` / `POST` / `PUT` |
| `HTTP_Status` | `NUMERIC(5,0)` | `Integer` | `NULL` | HTTP response status |
| `Idempotency_Key` | `VARCHAR(120)` | `String` | `NULL` | Deduplication token |
| `Request_Summary_JSON` | `TEXT` | `Text` | `NULL` | Redacted request payload |
| `Response_Summary_JSON` | `TEXT` | `Text` | `NULL` | Redacted response payload |
| `Duration_Ms` | `NUMERIC(12,0)` | `Integer` | `DEFAULT 0` | Latency in ms |
| `Is_Success` | `CHAR(1)` | `Yes-No` | `DEFAULT 'N' NOT NULL` | Outcome (`Y`/`N`) |
| `Error_Message` | `TEXT` | `Text` | `NULL` | Error details |

#### 22. `ADW_AI_Conversation`
Purpose: 1-on-1 chat sessions between a Marketing user and a specific AI Employee.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Conversing AI employee |
| `AD_User_ID` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NOT NULL`, FK -> `AD_User` | Human participant |
| `Session_UUID` | `VARCHAR(36)` | `String` | `NOT NULL`, `UNIQUE` | Session token UUID |
| `Title` | `VARCHAR(200)` | `String` | `NULL` | Session title |
| `Context_PO_ID` | `NUMERIC(10,0)` | `Table` (`ADW_CustomerPO`) | `NULL`, FK -> `ADW_CustomerPO` | Optional focused PO |
| `Last_Message_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Most recent turn timestamp |
| `Message_Count` | `NUMERIC(10,0)` | `Integer` | `DEFAULT 0` | Stored message count |

#### 23. `ADW_AI_ConvMsg`
Purpose: Individual messages inside an `ADW_AI_Conversation`.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Conversation_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Conversation` | Parent session |
| `Seq_No` | `NUMERIC(10,0)` | `Integer` | `NOT NULL` | Ordering index |
| `Role_Name` | `VARCHAR(20)` | `List` | `NOT NULL` | `[USER, ASSISTANT, TOOL, SYSTEM]` |
| `Content_Text` | `TEXT` | `Text` | `NOT NULL` | Message text |
| `Model_Provider` | `VARCHAR(20)` | `String` | `NULL` | Provider used |
| `Model_Name` | `VARCHAR(80)` | `String` | `NULL` | Model used |
| `Total_Tokens` | `NUMERIC(10,0)` | `Integer` | `DEFAULT 0` | Tokens consumed |
| `Latency_Ms` | `NUMERIC(10,0)` | `Integer` | `DEFAULT 0` | Response latency |
| `Metadata_JSON` | `TEXT` | `Text` | `NULL` | Citations / tool references |

#### 24. `ADW_AI_Memory`
Purpose: Structured agent memory metadata in iDempiere (with optional pointer `Vector_Ref_ID` to the local `pgvector` sidecar).

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table Direct` | `NOT NULL`, FK -> `ADW_AI_Employee` | Owner agent |
| `Memory_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[EPISODIC, SEMANTIC, PROCEDURAL, PREFERENCE]` |
| `Scope_Key` | `VARCHAR(100)` | `String` | `NULL` | Customer/domain scope (`BP:1000450`, `GLOBAL`) |
| `Summary_Text` | `TEXT` | `Text` | `NOT NULL` | Concise natural-language memory |
| `Payload_JSON` | `TEXT` | `Text` | `NULL` | Structured fact payload |
| `Importance_Score` | `NUMERIC(4,2)` | `Number` | `DEFAULT 0.50` | Retention weight (`0.00`-`1.00`) |
| `Vector_Ref_ID` | `VARCHAR(64)` | `String` | `NULL` | UUID in local `pgvector.ai_embedding_chunk` |
| `Expires_At` | `TIMESTAMP` | `Date+Time` | `NULL` | Optional TTL |

#### 25. `ADW_AI_KnowledgeDoc`
Purpose: Marketing SOPs, customer PO format guides, and ERP mapping documentation indexed for AI reference.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `Doc_Code` | `VARCHAR(60)` | `String` | `NOT NULL`, `UNIQUE(AD_Client_ID, Doc_Code)` | Document identifier |
| `Title` | `VARCHAR(200)` | `String` | `NOT NULL` | Document title |
| `Category` | `VARCHAR(30)` | `List` | `NOT NULL` | `[SOP, CUSTOMER_GUIDE, ERP_RULE, TEMPLATE]` |
| `C_BPartner_ID` | `NUMERIC(10,0)` | `Search` (`C_BPartner`) | `NULL`, FK -> `C_BPartner` | Customer scope if customer-specific |
| `Content_Text` | `TEXT` | `Text` | `NOT NULL` | Reference content |
| `Source_File_Path` | `VARCHAR(300)` | `String` | `NULL` | Source document path |
| `Version_No` | `NUMERIC(5,0)` | `Integer` | `DEFAULT 1 NOT NULL` | Revision number |
| `Vector_Sync_Status` | `VARCHAR(20)` | `List` | `DEFAULT 'PENDING'` | `[PENDING, SYNCED, NOT_INDEXED]` |

#### 26. `ADW_AI_AuditLog`
Purpose: Immutable enterprise security, human approval, ERP write, and permission enforcement audit log.

| Column | Type | AD Reference | Constraints / Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `Actor_Type` | `VARCHAR(20)` | `List` | `NOT NULL` | `[USER, AI_EMPLOYEE, SYSTEM]` |
| `AD_User_ID` | `NUMERIC(10,0)` | `Table` (`AD_User`) | `NULL`, FK -> `AD_User` | Human actor |
| `ADW_AI_Employee_ID` | `NUMERIC(10,0)` | `Table` (`ADW_AI_Employee`) | `NULL`, FK -> `ADW_AI_Employee` | AI actor |
| `Event_Category` | `VARCHAR(30)` | `List` | `NOT NULL` | `[AUTH, PERMISSION, APPROVAL, ERP_WRITE, CONFIG, SECURITY]` |
| `Event_Action` | `VARCHAR(80)` | `String` | `NOT NULL` | Specific audited action (`SO_CREATED`, `PROMPT_INJECTION_BLOCKED`, `PO_APPROVED`) |
| `Target_Entity` | `VARCHAR(60)` | `String` | `NULL` | Target entity/table (`C_Order`, `ADW_CustomerPO`) |
| `Target_Record_ID` | `VARCHAR(64)` | `String` | `NULL` | Target ID or DocumentNo |
| `IP_Address` | `VARCHAR(45)` | `String` | `NULL` | Client IP for human actions |
| `Severity` | `VARCHAR(15)` | `List` | `DEFAULT 'INFO' NOT NULL` | `[INFO, WARN, CRITICAL]` |
| `Before_JSON` | `TEXT` | `Text` | `NULL` | Previous state snapshot |
| `After_JSON` | `TEXT` | `Text` | `NULL` | New state snapshot |
| `Message_Text` | `TEXT` | `Text` | `NULL` | Audit event description |

Recommended Index: `INDEX idx_adw_ai_audit_cat ON adw_ai_auditlog (ad_client_id, event_category, created DESC)`.

---

## 4. Local Docker Sidecar Stores (Outside iDempiere)

Because `AGENTS.md` prohibits storing vector extensions or ephemeral worker locks inside iDempiere PostgreSQL:

### A. Redis 7 Keyspace (`docker-compose.ai-office.yml`)
| Key Pattern | Type | TTL | Purpose |
| :--- | :--- | :--- | :--- |
| `aioffice:events:<client_id>` | Pub/Sub Channel | Ephemeral | Fan-out real-time `StatusEvent` payloads to Go SSE handlers |
| `aioffice:emp:status:<client_id>` | Hash (`emp_code -> JSON`) | 24h | Fast read cache for current agent status |
| `aioffice:queue:tasks` | Stream / List | Persistent AOF | Async worker task queue for email polling / OCR / ERP retries |
| `aioffice:lock:idem:<key>` | String (`SET NX EX`) | 10m | Distributed lock preventing duplicate PO / Sales Order submission |
| `aioffice:ratelimit:<emp_code>:<tool>` | Counter | 60s | Per-agent per-tool rate limit counter |

### B. Local pgvector Sidecar (`docker-compose.ai-office.yml`, optional `pgvector` profile)
Only enabled when semantic RAG over historical POs/SOPs is activated in Phase 3:
- Table `ai_embedding_chunk (id UUID PK, ad_client_id INT, source_table VARCHAR(60), source_record_id BIGINT, chunk_index INT, content_text TEXT, embedding VECTOR(768), metadata JSONB, created_at TIMESTAMPTZ)`.

---

## 5. AdyaGo Portal Menu Registration (`adw_web_portal_menus`)

To make `http://localhost:5173/ai-office-marketing` appear in the Home Launcher & Sidebar for authorized roles:
1. Insert/create a menu item in `adw_web_portal_menus`:
   - `name`: `AdyaAI Office Marketing` (or `Virtual Office AI`)
   - `path`: `/ai-office-marketing`
   - `icon`: `building-2` or `bot-message-square` (any icon from `https://lucide.dev/icons/` is automatically supported)
   - `isactive`: `'Y'`
2. Link the menu ID in `adw_web_portal_role_menus` to System Admin / Marketing Manager roles.
3.Note: System Administrator (`role_id = 0`) can access `/ai-office-marketing` immediately via `ProtectedRoute` without waiting for `adw_web_portal_role_menus`.

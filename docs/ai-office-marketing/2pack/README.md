# iDempiere 13 2Pack Import Guide — AdyaAI Marketing Office (Waves 1–3)

This folder contains the official iDempiere **2Pack** archives generated for all **26 custom tables (`ADW_*`)** of **AdyaAI Marketing Office**:

| Import Order | Wave | Tables | Custom List References | 2Pack Archive | Status |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **1st** | **Wave 1** — Core Virtual Office & AI Workforce | 6 | 8 | [`AdyaAI_Marketing_Office_Wave1_1.0.0.zip`](./AdyaAI_Marketing_Office_Wave1_1.0.0.zip) | Prerequisite (imported) |
| **2nd** | **Wave 2** — Agent Governance & Customer PO Automation | 12 | 17 | [`AdyaAI_Marketing_Office_Wave2_1.0.0.zip`](./AdyaAI_Marketing_Office_Wave2_1.0.0.zip) | Ready to import |
| **3rd** | **Wave 3** — Integrations, Memory, Knowledge & Enterprise Audit | 8 | 11 | [`AdyaAI_Marketing_Office_Wave3_1.0.0.zip`](./AdyaAI_Marketing_Office_Wave3_1.0.0.zip) | Ready to import (after Wave 2) |

Generator scripts & manifests:
- Wave 1: [`generate_wave1_2pack.py`](./generate_wave1_2pack.py) -> [`AdyaAI_Marketing_Office_Wave1/dict/PackOut.xml`](./AdyaAI_Marketing_Office_Wave1/dict/PackOut.xml)
- Wave 2: [`generate_wave2_2pack.py`](./generate_wave2_2pack.py) -> [`AdyaAI_Marketing_Office_Wave2/dict/PackOut.xml`](./AdyaAI_Marketing_Office_Wave2/dict/PackOut.xml)
- Wave 3: [`generate_wave3_2pack.py`](./generate_wave3_2pack.py) -> [`AdyaAI_Marketing_Office_Wave3/dict/PackOut.xml`](./AdyaAI_Marketing_Office_Wave3/dict/PackOut.xml)

---

## Included Objects by Wave

### Wave 1 — Core Foundation & Virtual Office (6 Tables, 8 List References)
- **8 `AD_Reference` (`List`)**: `ADW_VO_RoomType`, `ADW_VO_DeskType`, `ADW_AI_RoleType`, `ADW_AI_EmployeeStatus`, `ADW_AI_ModelProvider`, `ADW_AI_TaskType`, `ADW_AI_WorkflowStep`, `ADW_AI_TaskStatus`.
- **6 `AD_Table` (`EntityType = U`, `AccessLevel = 3`)**: `ADW_VO_Room`, `ADW_VO_Desk`, `ADW_VO_Avatar`, `ADW_AI_Employee`, `ADW_AI_Task`, `ADW_AI_ActionHist`.

### Wave 2 — Agent Governance & Customer PO Automation (12 Tables, 17 List References)
*Must be imported **after Wave 1**.*
- **17 `AD_Reference` (`List`)**: `ADW_AI_SkillCategory`, `ADW_AI_ToolType`, `ADW_AI_ActionType`, `ADW_AI_InstrType`, `ADW_AI_ExecStatus`, `ADW_AI_ExecProvider`, `ADW_AI_SenderType`, `ADW_AI_MsgType`, `ADW_AI_ScanStatus`, `ADW_AI_OCRStatus`, `ADW_CPO_SourceChannel`, `ADW_CPO_WorkflowStatus`, `ADW_CPO_ValStatus`, `ADW_CPO_QCStatus`, `ADW_CPO_ValCategory`, `ADW_CPO_ValSeverity`, `ADW_CPO_ApprDecision`.
- **12 `AD_Table` (`EntityType = U`, `AccessLevel = 3`)** in topological FK order:
  1. `ADW_AI_AgentSkill` (FK -> `ADW_AI_Employee`)
  2. `ADW_AI_AgentTool` (FK -> `ADW_AI_Employee`)
  3. `ADW_AI_AgentPerm` (FK -> `ADW_AI_Employee`)
  4. `ADW_AI_AgentInstr` (FK -> `ADW_AI_Employee`)
  5. `ADW_AI_TaskExec` (FK -> `ADW_AI_Task`, `ADW_AI_Employee`)
  6. `ADW_AI_TaskMsg` (FK -> `ADW_AI_Task`, `AD_User`)
  7. `ADW_CustomerPO` (FK -> `C_BPartner`, `C_BPartner_Location`, `C_Currency`, `M_PriceList`, `M_Warehouse`, `C_DocType`, `C_Order`)
  8. `ADW_AI_TaskAttach` (FK -> `ADW_AI_Task`, `ADW_CustomerPO`)
  9. `ADW_CustomerPO_Line` (FK -> `ADW_CustomerPO`, `M_Product`, `C_UOM`, `C_Tax`, `C_OrderLine`)
  10. `ADW_CustomerPO_Val` (FK -> `ADW_CustomerPO`, `ADW_CustomerPO_Line`, `AD_User`)
  11. `ADW_CustomerPO_Appr` (FK -> `ADW_CustomerPO`, `ADW_AI_Task`, `AD_User`, `AD_Role`)
  12. `ADW_CPO_ERPMapping` (FK -> `C_BPartner`, `C_DocType`, `M_Warehouse`, `M_PriceList`, `C_Currency`, `C_PaymentTerm`, `C_Tax`)

### Wave 3 — Integrations, Memory, Knowledge & Enterprise Audit (8 Tables, 11 List References)
*Must be imported **after Wave 1 and Wave 2** (references `ADW_AI_Employee`, `ADW_AI_Task`, and `ADW_CustomerPO`).*
- **11 `AD_Reference` (`List`)**: `ADW_AI_IntType`, `ADW_AI_AuthType`, `ADW_AI_HealthStatus`, `ADW_AI_IntDirection`, `ADW_AI_ConvRole`, `ADW_AI_MemoryType`, `ADW_AI_DocCategory`, `ADW_AI_VectorSync`, `ADW_AI_ActorType`, `ADW_AI_AuditCategory`, `ADW_AI_AuditSeverity`.
- **8 `AD_Table` (`EntityType = U`, `AccessLevel = 3`)** in topological FK order:
  1. `ADW_AI_IntConfig`
  2. `ADW_AI_IntConn` (FK -> `ADW_AI_IntConfig`)
  3. `ADW_AI_IntLog` (FK -> `ADW_AI_IntConn`, `ADW_AI_Task`, `ADW_CustomerPO`)
  4. `ADW_AI_Conversation` (FK -> `ADW_AI_Employee`, `AD_User`)
  5. `ADW_AI_ConvMsg` (FK -> `ADW_AI_Conversation`)
  6. `ADW_AI_Memory` (FK -> `ADW_AI_Employee`)
  7. `ADW_AI_KnowledgeDoc` (FK -> `C_BPartner`)
  8. `ADW_AI_AuditLog` (FK -> `AD_User`, `ADW_AI_Employee`)

---

## Step-by-Step Import Instructions in iDempiere

1. **Login as System Administrator**
   - Client: `System` (`AD_Client_ID = 0`)
   - Role: `System Administrator` (`AD_Role_ID = 0`)
2. **Import Wave 2 via Window `Pack In`**
   - Create a new `Pack In` record (`Name`: `AdyaAI Marketing Office Wave 2`, `PK_Version`: `1.0.0`).
   - Attach **`AdyaAI_Marketing_Office_Wave2_1.0.0.zip`** in the Attachment field / process dialog.
   - Click **`PackIn`** and confirm **`PK_Status = Completed successfully`**.
3. **Import Wave 3 via Window `Pack In`**
   - After Wave 2 finishes cleanly, create another `Pack In` record (`Name`: `AdyaAI Marketing Office Wave 3`, `PK_Version`: `1.0.0`).
   - Attach **`AdyaAI_Marketing_Office_Wave3_1.0.0.zip`**.
   - Click **`PackIn`** and confirm **`PK_Status = Completed successfully`**.
4. **Run `Role Access Update` & `Sequence Check`**
   - While logged in as System (or Tenant Admin for `PT. Adyawinsa Plastics Industry`, `AD_Client_ID = 1000000`), run **`Role Access Update`** so your operational roles have read/write access to all 26 `/api/v1/models/adw_*` tables via iDempiere REST API v1.
   - Run **`Sequence Check`** so `AD_Sequence` records for all 26 tables are initialized cleanly.
5. **Verify in AdyaGo Portal**
   - Open `http://localhost:5173/ai-office-marketing` -> tab **Kesiapan Tabel iDempiere** -> click **Segarkan Data**.
   - Confirm **`26/26 Tabel`** appear with status **`Tersedia`** across Wave 1, Wave 2, and Wave 3.

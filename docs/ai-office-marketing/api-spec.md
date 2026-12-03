# REST API & SSE Specification — AdyaAI Marketing Office

Base path: `/api/v1/ai-office` (protected by existing `security.AuthMiddleware` JWT validation and multi-tenant isolation from iDempiere).

All API JSON field names and error messages are in English; UI copy and AI employee descriptions returned from iDempiere metadata support Indonesian.

---

## 1. Phase 1 Endpoints (Implemented in Foundation)

### `GET /api/v1/ai-office/health`
Returns runtime health, read-only iDempiere schema readiness summary, configured AI runtimes, and pub/sub bus mode.

**Response `200 OK`**:
```json
{
  "status": "ok",
  "module": "AdyaAI Marketing Office",
  "version": "1.0.0-phase1",
  "schema_ready": false,
  "existing_tables": 0,
  "total_tables": 26,
  "wave1_ready": false,
  "wave2_ready": false,
  "wave3_ready": false,
  "ai_providers": {
    "ollama_url": "http://localhost:11434",
    "ollama_model": "qwen3.5:4b",
    "openai_configured": false
  },
  "redis_configured": false,
  "event_bus_mode": "in-memory",
  "timestamp": "2026-12-02T08:40:00+07:00"
}
```

### `GET /api/v1/ai-office/schema-status`
Runs a strictly read-only query against `information_schema.tables` for all 26 required `ADW_*` tables across Waves 1–3.

**Response `200 OK`**:
```json
{
  "all_ready": false,
  "wave1_ready": false,
  "wave2_ready": false,
  "wave3_ready": false,
  "existing_count": 0,
  "total_count": 26,
  "missing_tables": ["ADW_VO_Room", "ADW_VO_Desk", "..."],
  "tables": [
    {
      "wave": 1,
      "domain": "office",
      "table_name": "ADW_VO_Room",
      "db_name": "adw_vo_room",
      "exists": false,
      "description": "9 Virtual Office zones and 3D room bounds"
    }
  ]
}
```

### `GET /api/v1/ai-office/bootstrap`
Loads the 9 rooms, desks, avatars, and 7 AI employees scoped to the authenticated `AD_Client_ID`.
- When Wave 1 tables exist and contain seeded records, `data_source` is `"idempiere"` and `schema_ready` is `true`.
- When Wave 1 tables are not yet created or empty, `data_source` is `"blueprint_preview"`, `schema_ready` reflects actual DB state, and employees report `OFFLINE`.

**Response `200 OK`**:
```json
{
  "schema_ready": false,
  "seeded": false,
  "data_source": "blueprint_preview",
  "client_id": 1000000,
  "missing_tables": ["ADW_VO_Room", "..."],
  "rooms": [],
  "employees": []
}
```

### `GET /api/v1/ai-office/employees`
Returns the list of 7 AI employees with workstation coordinates, role type, model routing, tools, permissions, and real-time `current_status`.

### `GET /api/v1/ai-office/employees/:id`
Accepts either numeric `ADW_AI_Employee_ID` or agent `Value` code (e.g., `EMP_COORDINATOR`). Returns full profile, skills, tools, permissions, and recent `action_history` when Wave 1 `ADW_AI_ActionHist` is available.

### `GET /api/v1/ai-office/tasks?limit=25`
Queries `ADW_AI_Task` via `SELECT` when available; returns `{ "schema_ready": false, "data_source": "not_initialized", "tasks": [] }` when missing.

### `GET /api/v1/ai-office/customer-pos?status=&limit=25`
Queries `ADW_CustomerPO` via `SELECT` when available; returns `{ "schema_ready": false, "data_source": "not_initialized", "items": [] }` when missing.

### `GET /api/v1/ai-office/dashboard?period=daily|weekly|monthly`
Computes KPI totals strictly from `ADW_CustomerPO` and `ADW_AI_TaskExec` (`SELECT`-only). Returns zeroed metrics with `schema_ready: false` when Wave 2 tables do not exist yet — never fabricates KPI numbers.

### `GET /api/v1/ai-office/events?token=<jwt>`
Server-Sent Events (`text/event-stream`) stream emitting:
- `connected`: initial connection confirmation with active subscriber state
- `heartbeat`: keepalive every 25 seconds
- `employee_status`: real backend status changes (`AVAILABLE`, `WORKING`, `THINKING`, `WAITING_APPROVAL`, `COMPLETED`, `FAILED`, `OFFLINE`)

---

## 2. Planned Phase 3–6 Endpoints (Designed Contract)

All endpoints below operate strictly via iDempiere REST API writes + deterministic Go validation rules and require appropriate role permissions.

| Method | Path | Phase | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/ai-office/employees/:id/chat` | Phase 3 | Interactive chat with a specific AI employee scoped to its tools/permissions |
| `POST` | `/api/v1/ai-office/tasks` | Phase 3 | Submit an instruction to `EMP_COORDINATOR` to decompose and assign tasks |
| `POST` | `/api/v1/ai-office/tasks/:id/cancel` | Phase 3 | Cancel a queued/waiting AI task and emit audit event |
| `POST` | `/api/v1/ai-office/emails/poll` | Phase 4 | Trigger inbox check (Outlook Graph / Gmail API / IMAP TLS) via `EMP_EMAIL_RECEIVER` |
| `GET` | `/api/v1/ai-office/emails` | Phase 4 | List classified incoming PO emails and attachment scan statuses |
| `POST` | `/api/v1/ai-office/customer-pos/upload` | Phase 4 | Manual PO upload (PDF/Excel/Image) with magic-byte, size, and SHA-256 checks |
| `POST` | `/api/v1/ai-office/customer-pos/:id/extract` | Phase 4 | Run OCR / structured JSON extraction with confidence scores (`EMP_PO_READER`) |
| `POST` | `/api/v1/ai-office/customer-pos/:id/match-customer` | Phase 4 | Match customer, locations, currency, and SKUs against iDempiere master data |
| `POST` | `/api/v1/ai-office/customer-pos/:id/validate` | Phase 4 | Execute deterministic Go validation engine (`EMP_PO_VALIDATOR`) |
| `PATCH` | `/api/v1/ai-office/customer-pos/:id` | Phase 4 | Human correction of extracted header/lines during review |
| `POST` | `/api/v1/ai-office/customer-pos/:id/approve` | Phase 4 | Record human approval (`APPROVED`) and remarks in `ADW_CustomerPO_Appr` |
| `POST` | `/api/v1/ai-office/customer-pos/:id/reject` | Phase 4 | Reject Customer PO (`REJECTED`) with mandatory remarks |
| `POST` | `/api/v1/ai-office/customer-pos/:id/create-sales-order` | Phase 5 | Idempotent iDempiere `C_Order` + `C_OrderLine` creation via REST API (`EMP_ERP_OPERATOR`) |
| `POST` | `/api/v1/ai-office/customer-pos/:id/qc-verify` | Phase 5 | Retrieve created `C_Order` and run deterministic PO-vs-ERP comparison (`EMP_QUALITY_CHECKER`) |
| `GET` | `/api/v1/ai-office/customer-pos/:id/attachment` | Phase 4 | Stream original source PO PDF/image/Excel for side-by-side viewer |
| `GET` | `/api/v1/ai-office/mappings` | Phase 5 | List/manage customer-specific `ADW_CPO_ERPMapping` profiles |
| `GET` | `/api/v1/ai-office/integrations` | Phase 4 | Inspect configured email, AI, and ERP connections (`Secret_Env_Ref` masked) |
| `POST` | `/api/v1/ai-office/integrations/:code/test` | Phase 4 | Test connectivity without exposing secrets |
| `GET` | `/api/v1/ai-office/audit-logs` | Phase 6 | Filterable security, permission, approval, and ERP transaction audit logs |

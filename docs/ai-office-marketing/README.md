# AdyaAI Marketing Office — Architecture, Roadmap & Phase 1 Checklist

- **Application Name**: AdyaAI Office (Marketing Department Module in AdyaGo)
- **URL Route**: `/ai-office-marketing`
- **Tagline**: *Your AI Workforce. One Virtual Office.*
- **UI Language**: Indonesian (`id`) | **Code & Technical Docs**: English (`en`)

---

## 1. System Architecture

AdyaAI Marketing Office is integrated directly into the **FactoryHub-Go / AdyaGo** monorepo using a **Go-native orchestration core**, existing **iDempiere JWT/RBAC authentication**, **iDempiere `ADW_*` custom tables**, and **Redis** for real-time agent telemetry.

```mermaid
flowchart TD
    UI["AdyaGo React Frontend (/ai-office-marketing)"] -->|"HTTPS + Bearer JWT"| GIN["Go Gin API (/api/v1/ai-office/*)"]
    UI -->|"SSE Stream (/api/v1/ai-office/events)"| BUS["Real-Time EventBus (In-Memory / Redis PubSub)"]
    GIN --> AUTH["iDempiere Auth & Role RBAC Middleware"]
    GIN --> ORCH["Go-Native AI Office Service & Rule Engine"]
    ORCH --> BUS
    ORCH --> ROUTER["Hybrid Model Router"]
    ROUTER -->|"Local / Private Tasks"| OLLAMA["Local Ollama Runtime (qwen3.5:4b)"]
    ROUTER -->|"Complex OCR / Supervisor"| OPENAI["OpenAI Cloud API (gpt-4o-mini)"]
    ORCH -->|"Read-Only SELECT Queries"| IDB["iDempiere PostgreSQL (ADW_* + ERP Masters)"]
    ORCH -->|"Authenticated REST Writes"| IREST["iDempiere REST API (/api/v1/models/*)"]
    ORCH -->|"Queues, Locks & Pub/Sub"| REDIS["Redis 7 Sidecar"]
    ORCH -.->|"Optional Semantic Embeddings"| PGV["Local pgvector Sidecar"]
```

### Key Architectural Guarantees
- **Single-Binary Go Orchestration**: `backend/internal/aioffice` shares `database.DBInstance`, `idempiere.Client`, `config.Config`, and `security.AuthMiddleware` with the rest of AdyaGo — zero duplicate auth or extra Python runtime deployment required.
- **Strictly Read-Only iDempiere SQL**: Following `AGENTS.md` Rule #1, Go never runs DDL (`CREATE`/`ALTER`) or write SQL (`INSERT`/`UPDATE`/`DELETE`) against iDempiere PostgreSQL. All state changes go through `idempiere.Client` REST API calls (`POST/PUT /api/v1/models/...`) once tables are created by the administrator.
- **Truthful Runtime Status**: Agent statuses (`AVAILABLE`, `WORKING`, `THINKING`, `WAITING_APPROVAL`, `COMPLETED`, `FAILED`, `OFFLINE`) are driven strictly by actual backend task events. Before Wave 1–3 `ADW_*` tables exist, `/api/v1/ai-office/bootstrap` and `/dashboard` transparently report `schema_ready: false`.

---

## 2. Integrated Repository Module Structure

```text
FactoryHub-Go/
├── backend/
│   ├── config/config.go                      # Extended with AIOfficeConfig (Ollama, OpenAI, Redis, Storage, SO defaults)
│   ├── cmd/server/main.go                    # Mounts aioffice routes under /api/v1/ai-office
│   ├── .env.example                          # Non-secret environment template including AI Office keys
│   └── internal/
│       └── aioffice/
│           ├── model.go                      # Domain DTOs, 7-status enum, schema readiness types, SSE events
│           ├── blueprint.go                  # 26-table Wave 1-3 manifest, 9 office zones, 7 AI employee blueprints
│           ├── eventbus.go                   # Thread-safe real-time SSE pub/sub broker
│           ├── service.go                    # Read-only schema check, bootstrap, employees, tasks, POs, dashboard
│           ├── handler.go                    # REST & SSE handlers (/health, /schema-status, /bootstrap, /events, etc.)
│           └── service_test.go               # Unit & HTTP tests runnable offline in sandbox
├── frontend/
│   └── src/
│       ├── api/aiOffice.js                   # Typed API & SSE client for /api/v1/ai-office
│       └── pages/ai-office-marketing/
│           └── AiOfficeMarketingPage.jsx     # Phase 1 Indonesian UI (9-Zone Office, 7 Agents, 8-Step PO Flow, ERD Readiness)
├── docs/
│   └── ai-office-marketing/
│       ├── README.md                         # This architecture, roadmap & Phase 1 checklist
│       ├── erd-idempiere.md                  # Full 26-table ADW_* ERD, column specs, Redis & pgvector sidecars
│       ├── api-spec.md                       # REST & SSE API specification
│       └── ai-employees.md                   # 7 AI Employee configs, tools, permissions & routing
└── docker-compose.ai-office.yml              # Redis 7 + optional pgvector sidecar
```

---

## 3. Detailed 6-Phase Development Roadmap

| Phase | Scope | Exit Criteria |
| :--- | :--- | :--- |
| **Phase 1: Foundation** *(Current)* | Architecture & iDempiere ERD (`ADW_*`), config/env placeholders, `internal/aioffice` backend module, SSE event bus, schema readiness probe, `/ai-office-marketing` workspace shell, Redis sidecar compose | `go test ./internal/aioffice/...` passes, `go build` succeeds, `npm run build` succeeds, `/api/v1/ai-office/schema-status` accurately reports missing vs existing `ADW_*` tables |
| **Phase 2: Virtual Office 3D** | `three`, `@react-three/fiber`, `@react-three/drei` isometric 3D office scene with wooden floors, 9 zones, interactive desks/signage, animated AI avatars driven strictly by live SSE + `ADW_AI_Employee` status | Smooth orbit/zoom/pan, clicking any 3D avatar opens live profile drawer with real DB stats and action history |
| **Phase 3: AI Employee Engine** | Go-native Hybrid Model Router (`Ollama` + `OpenAI`), per-employee tool runner enforced by `ADW_AI_AgentPerm`, `EMP_COORDINATOR` task DAG decomposition, persistent 1-on-1 employee chat, token/cost logging in `ADW_AI_TaskExec` | Live coordinator assignment, multi-step tool calling, blocked unauthorized tool actions logged in `ADW_AI_AuditLog` |
| **Phase 4: PO Automation Pipeline** | Email connector (Microsoft 365 Graph / Gmail / IMAP TLS), attachment security scanner + SHA-256 deduplication, PDF/Excel/OCR extraction (`EMP_PO_READER`), customer/SKU matching (`EMP_CUSTOMER_ANALYST`), deterministic validation engine (`EMP_PO_VALIDATOR`), Human Approval Center with side-by-side PO viewer & inline corrections | Real PO file uploaded or received via email progresses Steps 1–5 and pauses at `PENDING_REVIEW` until authorized human approval |
| **Phase 5: ERP Integration & QC** | iDempiere Sales Order REST API adapter (`C_Order` + `C_OrderLine`), Redis idempotency locking, customer mapping templates (`ADW_CPO_ERPMapping`), retry/error handling (`ADW_AI_IntLog`), automated post-creation comparison (`EMP_QUALITY_CHECKER`) | Approved Customer PO creates real `C_Order` via REST API, prevents duplicate submission on retry, and produces `PASSED`/`DISCREPANCY` QC report |
| **Phase 6: Monitoring, Security & Production** | Live Marketing KPIs (STP rate, extraction/ERP accuracy, API cost, productivity) with daily/weekly/monthly filters, AI cost budget alerts, audit log explorer, prompt-injection & RBAC penetration tests, Docker/Nginx deployment | Zero hardcoded metrics, all security checks pass, production Docker stack operational |

---

## 4. Risks & Dependencies

1. **Manual iDempiere Table Creation Dependency**: Because `AGENTS.md` forbids automated DDL against `100.103.195.31`, the iDempiere administrator must create the `ADW_*` tables in Wave 1 -> Wave 2 -> Wave 3 order and grant REST API Table access (`WS_WebService` / Role Window permissions) before persistence activates.
2. **Three.js Bundle & WebGL Dependencies**: `three`, `@react-three/fiber`, and `@react-three/drei` are scheduled for Phase 2 once React Three Fiber compatibility with React 18 (`^18.3.1` -> `@react-three/fiber@8`) is pinned cleanly.
3. **External Secrets**: Corporate email OAuth/IMAP credentials, OpenAI API keys, and optional malware scanner (ClamAV) require production values injected via environment variables / secret manager referenced by `Secret_Env_Ref`.
4. **OCR Engine Dependency**: Scanned image-based PDFs in Phase 4 will require Tesseract OCR or a vision-capable model endpoint configured on the host/container.

---

## 5. Phase 1 Implementation Checklist

- [x] Produce System Architecture, Repo Module Structure, 6-Phase Roadmap & Risks documentation
- [x] Produce complete 26-table `ADW_*` iDempiere ERD across 3 Creation Waves ([erd-idempiere.md](./erd-idempiere.md))
- [x] Produce REST API & SSE specification ([api-spec.md](./api-spec.md))
- [x] Produce 7 AI Employee configurations & least-privilege matrix ([ai-employees.md](./ai-employees.md))
- [x] Add Docker sidecar definition for Redis & optional pgvector ([docker-compose.ai-office.yml](../../docker-compose.ai-office.yml))
- [x] Add environment template ([backend/.env.example](../../backend/.env.example)) and extend `backend/config/config.go`
- [x] Implement Go backend module `backend/internal/aioffice/` (`model.go`, `blueprint.go`, `eventbus.go`, `service.go`, `handler.go`)
- [x] Register `/api/v1/ai-office/*` protected routes in `backend/cmd/server/main.go`
- [x] Implement frontend API client (`frontend/src/api/aiOffice.js`) and `/ai-office-marketing` page (`AiOfficeMarketingPage.jsx`)
- [x] Register `/ai-office-marketing` route in `frontend/src/App.jsx`
- [x] Verify Go unit tests (`go test`), Go build (`go build`), Frontend build (`npm run build`), and live backend startup
- [ ] **Next Admin Action**: Create Wave 1 tables (`ADW_VO_Room`, `ADW_VO_Desk`, `ADW_VO_Avatar`, `ADW_AI_Employee`, `ADW_AI_Task`, `ADW_AI_ActionHist`) in iDempiere and register `/ai-office-marketing` in `adw_web_portal_menus`

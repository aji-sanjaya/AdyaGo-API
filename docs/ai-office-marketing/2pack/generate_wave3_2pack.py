#!/usr/bin/env python3
"""
Generate an official iDempiere 13 2Pack archive (`AdyaAI_Marketing_Office_Wave3_1.0.0.zip`)
containing Wave 3 (8 Integration, Conversation, Memory, Knowledge, and Enterprise Audit
tables, 11 custom List references, elements, columns, and table indexes).

All UUIDs are deterministically generated with uuid5 using the shared AdyaAI namespace so
AD_Element references match Wave 1 & Wave 2 and re-imports via Pack In are idempotent.
"""

from __future__ import annotations

import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from generate_wave1_2pack import (  # noqa: E402
    REF_DATE_TIME,
    REF_INTEGER,
    REF_LIST,
    REF_NUMBER,
    REF_SEARCH,
    REF_STRING,
    REF_TABLE_DIRECT,
    REF_TEXT_LONG,
    REF_URL,
    REF_YES_NO,
    ColumnSpec,
    IndexSpec,
    RefDef,
    RefListItem,
    TableSpec,
    make_uuid,
    standard_columns,
)
from generate_wave2_2pack import (  # noqa: E402
    EXISTING_ELEMENTS,
    REF_TBL_C_BPARTNER,
    WAVE1_PREEXISTING_ELEMENT_UUIDS,
    build_packout_xml_generic,
    write_2pack_archive,
)

PACKAGE_NAME = "AdyaAI_Marketing_Office_Wave3"
PACKAGE_VERSION = "1.0.0"

# Elements created in Wave 2 and reused in Wave 3 (must not re-emit <AD_Element>)
WAVE2_CREATED_REUSED_COLS = (
    "content_text",
    "version_no",
    "total_tokens",
    "latency_ms",
    "severity",
    "message_text",
)

PREEXISTING_ELEMENT_UUIDS: dict[str, str] = {
    **WAVE1_PREEXISTING_ELEMENT_UUIDS,
    **{col: make_uuid(f"AD_Element:{col}") for col in WAVE2_CREATED_REUSED_COLS},
}


def build_wave3_references() -> list[RefDef]:
    return [
        RefDef(
            name="ADW_AI_IntType",
            description="External/internal runtime integration type",
            items=[
                RefListItem("EMAIL_IMAP", "Corporate IMAP", "IMAP over TLS corporate inbox connector"),
                RefListItem("EMAIL_OUTLOOK", "Microsoft 365 Outlook", "Microsoft Graph Outlook email API"),
                RefListItem("EMAIL_GMAIL", "Google Gmail", "Google Workspace Gmail API"),
                RefListItem("IDEMPIERE_REST", "iDempiere REST API", "Official iDempiere REST v1 endpoint"),
                RefListItem("OLLAMA", "Local Ollama", "Local LLM server via Ollama API"),
                RefListItem("OPENAI", "OpenAI API", "OpenAI cloud LLM/vision API"),
                RefListItem("REDIS", "Redis Sidecar", "Redis pub/sub and queue broker"),
            ],
        ),
        RefDef(
            name="ADW_AI_AuthType",
            description="Authentication mechanism for integration connection",
            items=[
                RefListItem("OAUTH2", "OAuth 2.0", "OAuth2 client/token authentication"),
                RefListItem("API_KEY", "API Key", "Static or rotated API key header"),
                RefListItem("IMAP_TLS", "IMAP TLS Credentials", "Username/app-password via TLS"),
                RefListItem("BEARER", "Bearer Token", "Bearer JWT authentication"),
            ],
        ),
        RefDef(
            name="ADW_AI_HealthStatus",
            description="Operational health state of configured integration connection",
            items=[
                RefListItem("HEALTHY", "Healthy", "Connection verified and responsive"),
                RefListItem("DEGRADED", "Degraded", "Intermittent latency or partial errors"),
                RefListItem("DISCONNECTED", "Disconnected", "Not configured or unreachable"),
            ],
        ),
        RefDef(
            name="ADW_AI_IntDirection",
            description="Direction of integration API or email transaction",
            items=[
                RefListItem("INBOUND", "Inbound", "Incoming poll, webhook, or fetched response"),
                RefListItem("OUTBOUND", "Outbound", "Outbound request sent by AdyaAI Office"),
            ],
        ),
        RefDef(
            name="ADW_AI_ConvRole",
            description="Turn speaker role inside AI employee conversation",
            items=[
                RefListItem("USER", "Human User", "Authenticated Marketing user"),
                RefListItem("ASSISTANT", "AI Employee", "AI employee assistant response"),
                RefListItem("TOOL", "Tool Output", "Deterministic tool invocation output"),
                RefListItem("SYSTEM", "System Context", "System prompt or context event"),
            ],
        ),
        RefDef(
            name="ADW_AI_MemoryType",
            description="Classification of AI employee memory record",
            items=[
                RefListItem("EPISODIC", "Episodic Memory", "Specific past PO/task experience"),
                RefListItem("SEMANTIC", "Semantic Knowledge", "Factual domain knowledge"),
                RefListItem("PROCEDURAL", "Procedural Rule", "Learned processing procedure"),
                RefListItem("PREFERENCE", "Customer Preference", "Customer-specific convention or preference"),
            ],
        ),
        RefDef(
            name="ADW_AI_DocCategory",
            description="Knowledge document category for Marketing SOPs and PO templates",
            items=[
                RefListItem("SOP", "Standard Operating Procedure", "Department SOP document"),
                RefListItem("CUSTOMER_GUIDE", "Customer PO Guide", "Customer-specific PO layout reference"),
                RefListItem("ERP_RULE", "ERP Validation Rule", "iDempiere business rule documentation"),
                RefListItem("TEMPLATE", "Mapping Template", "Reusable extraction or mapping template"),
            ],
        ),
        RefDef(
            name="ADW_AI_VectorSync",
            description="Synchronization status to optional local pgvector sidecar",
            items=[
                RefListItem("PENDING", "Pending Sync", "Queued for vector embedding generation"),
                RefListItem("SYNCED", "Synced", "Embeddings stored in local pgvector"),
                RefListItem("NOT_INDEXED", "Not Indexed", "Text only, excluded from vector index"),
            ],
        ),
        RefDef(
            name="ADW_AI_ActorType",
            description="Originating actor type recorded in ADW_AI_AuditLog",
            items=[
                RefListItem("USER", "Human User", "Authenticated portal user"),
                RefListItem("AI_EMPLOYEE", "AI Employee", "Autonomous or supervised AI agent"),
                RefListItem("SYSTEM", "System Runtime", "Scheduled or internal backend job"),
            ],
        ),
        RefDef(
            name="ADW_AI_AuditCategory",
            description="Security and compliance category for enterprise audit log",
            items=[
                RefListItem("AUTH", "Authentication", "Login, token, or connector auth event"),
                RefListItem("PERMISSION", "Permission Guardrail", "Agent RBAC allow/deny evaluation"),
                RefListItem("APPROVAL", "Human Approval", "PO approval or rejection decision"),
                RefListItem("ERP_WRITE", "ERP Write Transaction", "iDempiere REST Sales Order submission"),
                RefListItem("CONFIG", "Configuration Change", "Agent, mapping, or connector setup change"),
                RefListItem("SECURITY", "Security Incident", "Prompt injection or file quarantine alert"),
            ],
        ),
        RefDef(
            name="ADW_AI_AuditSeverity",
            description="Enterprise audit event severity level",
            items=[
                RefListItem("INFO", "Info", "Normal audited business event"),
                RefListItem("WARN", "Warning", "Anomalous event requiring review"),
                RefListItem("CRITICAL", "Critical", "Security block or critical failure"),
            ],
        ),
    ]


def build_wave3_tables() -> list[TableSpec]:
    return [
        # 1. ADW_AI_IntConfig
        TableSpec(
            table_name="ADW_AI_IntConfig",
            name="AdyaAI Integration Config",
            description="Non-secret endpoint, polling, and retry config for Email, iDempiere REST, Ollama, OpenAI, and Redis",
            columns=standard_columns("ADW_AI_IntConfig", "Primary key for ADW_AI_IntConfig")
            + [
                ColumnSpec("Config_Key", "Config Key", REF_STRING, 60, "Unique configuration key per tenant", is_mandatory=True, is_selection=True),
                ColumnSpec("Integration_Type", "Integration Type", REF_LIST, 30, "Target integration runtime type", is_mandatory=True, ref_list_name="ADW_AI_IntType", is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 120, "Integration configuration display name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Base_URL", "Base URL", REF_URL, 255, "Non-secret endpoint or host URL"),
                ColumnSpec("Settings_JSON", "Settings JSON", REF_TEXT_LONG, 0, "Non-secret connector JSON settings"),
                ColumnSpec("Poll_Interval_Sec", "Poll Interval (Sec)", REF_INTEGER, 10, "Polling frequency in seconds", default_value="60"),
                ColumnSpec("Timeout_Sec", "Timeout (Sec)", REF_INTEGER, 10, "HTTP/socket timeout in seconds", default_value="30"),
                ColumnSpec("Max_Retries", "Max Retries", REF_INTEGER, 10, "Maximum transient retry count", default_value="3"),
                ColumnSpec("Is_Enabled", "Enabled", REF_YES_NO, 1, "Whether this integration config is enabled", default_value="Y", is_mandatory=True),
            ],
            indexes=[
                IndexSpec("ADW_AI_IntConfig_UU_idx", ["ADW_AI_IntConfig_UU"]),
                IndexSpec("ADW_AI_IntConfig_Key_idx", ["AD_Client_ID", "Config_Key"]),
            ],
        ),
        # 2. ADW_AI_IntConn
        TableSpec(
            table_name="ADW_AI_IntConn",
            name="AdyaAI Integration Connection",
            description="Connection health state and non-secret env/vault reference keys (no plaintext credentials)",
            columns=standard_columns("ADW_AI_IntConn", "Primary key for ADW_AI_IntConn")
            + [
                ColumnSpec("ADW_AI_IntConfig_ID", "Integration Config", REF_TABLE_DIRECT, 10, "Parent integration config", is_mandatory=True, fk_name="ADWIntCfg_ADWIntConn", fk_type="N"),
                ColumnSpec("Connection_Code", "Connection Code", REF_STRING, 60, "Unique connection identifier per tenant", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 120, "Connection display label", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Auth_Type", "Auth Type", REF_LIST, 20, "Authentication method used by connector", is_mandatory=True, ref_list_name="ADW_AI_AuthType"),
                ColumnSpec("Account_Identifier", "Account Identifier", REF_STRING, 150, "Non-secret mailbox or service account label"),
                ColumnSpec("Secret_Env_Ref", "Secret Env Ref", REF_STRING, 120, "Environment variable or vault key reference (never plaintext secret)"),
                ColumnSpec("Health_Status", "Health Status", REF_LIST, 20, "Last probed connection health state", default_value="DISCONNECTED", is_mandatory=True, ref_list_name="ADW_AI_HealthStatus", is_selection=True),
                ColumnSpec("Last_Checked_At", "Last Checked At", REF_DATE_TIME, 7, "Timestamp of last health probe"),
                ColumnSpec("Last_Error", "Last Error", REF_TEXT_LONG, 0, "Diagnostic error message from last failed check"),
            ],
            indexes=[
                IndexSpec("ADW_AI_IntConn_UU_idx", ["ADW_AI_IntConn_UU"]),
                IndexSpec("ADW_AI_IntConn_Code_idx", ["AD_Client_ID", "Connection_Code"]),
            ],
        ),
        # 3. ADW_AI_IntLog
        TableSpec(
            table_name="ADW_AI_IntLog",
            name="AdyaAI Integration Log",
            description="Redacted inbound and outbound API integration request/response transaction log",
            columns=standard_columns("ADW_AI_IntLog", "Primary key for ADW_AI_IntLog")
            + [
                ColumnSpec("ADW_AI_IntConn_ID", "Integration Connection", REF_TABLE_DIRECT, 10, "Integration connection used", fk_name="ADWIntConn_ADWIntLog", fk_type="N"),
                ColumnSpec("ADW_AI_Task_ID", "AI Task", REF_TABLE_DIRECT, 10, "Originating orchestration task", fk_name="ADWAITask_ADWIntLog", fk_type="N"),
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO", REF_TABLE_DIRECT, 10, "Linked Customer PO header", fk_name="ADWCPO_ADWIntLog", fk_type="N"),
                ColumnSpec("Direction", "Direction", REF_LIST, 15, "Inbound or outbound integration direction", is_mandatory=True, ref_list_name="ADW_AI_IntDirection"),
                ColumnSpec("Operation_Name", "Operation Name", REF_STRING, 80, "Integration operation name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Endpoint_Path", "Endpoint Path", REF_STRING, 255, "API endpoint path invoked"),
                ColumnSpec("HTTP_Method", "HTTP Method", REF_STRING, 10, "HTTP verb (GET, POST, PUT)"),
                ColumnSpec("HTTP_Status", "HTTP Status", REF_INTEGER, 10, "HTTP response status code"),
                ColumnSpec("Idempotency_Key", "Idempotency Key", REF_STRING, 120, "Deduplication idempotency key"),
                ColumnSpec("Request_Summary_JSON", "Request Summary JSON", REF_TEXT_LONG, 0, "Redacted outbound/inbound request summary"),
                ColumnSpec("Response_Summary_JSON", "Response Summary JSON", REF_TEXT_LONG, 0, "Redacted API response summary"),
                ColumnSpec("Duration_Ms", "Duration (ms)", REF_INTEGER, 10, "Round-trip call duration in milliseconds", default_value="0"),
                ColumnSpec("Is_Success", "Success", REF_YES_NO, 1, "Whether integration call succeeded", default_value="N", is_mandatory=True),
                ColumnSpec("Error_Message", "Error Message", REF_TEXT_LONG, 0, "Redacted failure diagnostic message"),
            ],
            indexes=[
                IndexSpec("ADW_AI_IntLog_UU_idx", ["ADW_AI_IntLog_UU"]),
            ],
        ),
        # 4. ADW_AI_Conversation
        TableSpec(
            table_name="ADW_AI_Conversation",
            name="AdyaAI Conversation",
            description="Persistent 1-on-1 chat sessions between Marketing users and AI employees",
            columns=standard_columns("ADW_AI_Conversation", "Primary key for ADW_AI_Conversation")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Conversing AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWConv", fk_type="N"),
                ColumnSpec("AD_User_ID", "User/Contact", REF_TABLE_DIRECT, 10, "Authenticated human participant", is_mandatory=True, fk_name="ADUser_ADWConv", fk_type="N"),
                ColumnSpec("Session_UUID", "Session UUID", REF_STRING, 36, "Unique chat session UUID", is_mandatory=True, is_selection=True),
                ColumnSpec("Title", "Title", REF_STRING, 200, "Conversation session title", is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Context_PO_ID", "Context PO ID", REF_INTEGER, 10, "Optional ADW_CustomerPO_ID referenced in session"),
                ColumnSpec("Last_Message_At", "Last Message At", REF_DATE_TIME, 7, "Timestamp of most recent message turn"),
                ColumnSpec("Message_Count", "Message Count", REF_INTEGER, 10, "Total stored turns in this session", default_value="0"),
            ],
            indexes=[
                IndexSpec("ADW_AI_Conversation_UU_idx", ["ADW_AI_Conversation_UU"]),
                IndexSpec("ADW_AI_Conv_Session_idx", ["Session_UUID"]),
            ],
        ),
        # 5. ADW_AI_ConvMsg
        TableSpec(
            table_name="ADW_AI_ConvMsg",
            name="AdyaAI Conversation Message",
            description="Ordered chat transcript turns with model provider and token telemetry",
            columns=standard_columns("ADW_AI_ConvMsg", "Primary key for ADW_AI_ConvMsg")
            + [
                ColumnSpec("ADW_AI_Conversation_ID", "Conversation", REF_TABLE_DIRECT, 10, "Parent chat conversation", is_mandatory=True, fk_name="ADWConv_ADWConvMsg", fk_type="N"),
                ColumnSpec("Seq_No", "Sequence No", REF_INTEGER, 10, "Ordered message sequence within conversation", is_mandatory=True, is_identifier=True, seq_no="1"),
                ColumnSpec("Role_Name", "Role Name", REF_LIST, 20, "Message speaker role", is_mandatory=True, ref_list_name="ADW_AI_ConvRole"),
                ColumnSpec("Content_Text", "Content Text", REF_TEXT_LONG, 0, "Message text content", is_mandatory=True),
                ColumnSpec("Model_Provider", "Model Provider", REF_STRING, 20, "Provider used to generate turn"),
                ColumnSpec("Model_Name", "Model Name", REF_STRING, 80, "Model name used for response"),
                ColumnSpec("Total_Tokens", "Total Tokens", REF_INTEGER, 10, "Total tokens consumed by turn", default_value="0"),
                ColumnSpec("Latency_Ms", "Latency (ms)", REF_INTEGER, 10, "Turn response latency in milliseconds", default_value="0"),
                ColumnSpec("Metadata_JSON", "Metadata JSON", REF_TEXT_LONG, 0, "Structured citations or tool references JSON"),
            ],
            indexes=[
                IndexSpec("ADW_AI_ConvMsg_UU_idx", ["ADW_AI_ConvMsg_UU"]),
                IndexSpec("ADW_AI_ConvMsg_Seq_idx", ["ADW_AI_Conversation_ID", "Seq_No"]),
            ],
        ),
        # 6. ADW_AI_Memory
        TableSpec(
            table_name="ADW_AI_Memory",
            name="AdyaAI Employee Memory",
            description="Agent episodic and semantic memory records optionally linked to local pgvector",
            columns=standard_columns("ADW_AI_Memory", "Primary key for ADW_AI_Memory")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Owner AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWMemory", fk_type="N"),
                ColumnSpec("Memory_Type", "Memory Type", REF_LIST, 20, "Memory classification", is_mandatory=True, ref_list_name="ADW_AI_MemoryType", is_selection=True),
                ColumnSpec("Scope_Key", "Scope Key", REF_STRING, 100, "Customer or domain scope key", is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Summary_Text", "Summary Text", REF_TEXT_LONG, 0, "Concise natural-language memory summary", is_mandatory=True),
                ColumnSpec("Payload_JSON", "Payload JSON", REF_TEXT_LONG, 0, "Structured memory fact payload"),
                ColumnSpec("Importance_Score", "Importance Score", REF_NUMBER, 22, "Retention priority weight (0.00 - 1.00)", default_value="0.50"),
                ColumnSpec("Vector_Ref_ID", "Vector Ref ID", REF_STRING, 64, "Embedding UUID in local pgvector sidecar"),
                ColumnSpec("Expires_At", "Expires At", REF_DATE_TIME, 7, "Optional expiration timestamp"),
            ],
            indexes=[
                IndexSpec("ADW_AI_Memory_UU_idx", ["ADW_AI_Memory_UU"]),
            ],
        ),
        # 7. ADW_AI_KnowledgeDoc
        TableSpec(
            table_name="ADW_AI_KnowledgeDoc",
            name="AdyaAI Knowledge Document",
            description="Marketing SOPs, customer PO templates, and ERP validation guides",
            columns=standard_columns("ADW_AI_KnowledgeDoc", "Primary key for ADW_AI_KnowledgeDoc")
            + [
                ColumnSpec("Doc_Code", "Document Code", REF_STRING, 60, "Unique knowledge document code per tenant", is_mandatory=True, is_selection=True),
                ColumnSpec("Title", "Title", REF_STRING, 200, "Knowledge document title", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Category", "Category", REF_LIST, 30, "Knowledge document category", is_mandatory=True, ref_list_name="ADW_AI_DocCategory", is_selection=True),
                ColumnSpec("C_BPartner_ID", "Business Partner", REF_SEARCH, 10, "Specific customer if document is customer-specific", ref_value_official_id=REF_TBL_C_BPARTNER, fk_name="CBPartner_ADWKnowDoc", fk_type="N"),
                ColumnSpec("Content_Text", "Content Text", REF_TEXT_LONG, 0, "Full SOP or guide content text", is_mandatory=True),
                ColumnSpec("Source_File_Path", "Source File Path", REF_STRING, 300, "Controlled source document path"),
                ColumnSpec("Version_No", "Version No", REF_INTEGER, 10, "Document revision number", default_value="1", is_mandatory=True),
                ColumnSpec("Vector_Sync_Status", "Vector Sync Status", REF_LIST, 20, "Local pgvector indexing status", default_value="PENDING", ref_list_name="ADW_AI_VectorSync"),
            ],
            indexes=[
                IndexSpec("ADW_AI_KnowledgeDoc_UU_idx", ["ADW_AI_KnowledgeDoc_UU"]),
                IndexSpec("ADW_AI_KnowDoc_Code_idx", ["AD_Client_ID", "Doc_Code"]),
            ],
        ),
        # 8. ADW_AI_AuditLog
        TableSpec(
            table_name="ADW_AI_AuditLog",
            name="AdyaAI Enterprise Audit Log",
            description="Immutable security, human approval, permission, and ERP write audit trail",
            columns=standard_columns("ADW_AI_AuditLog", "Primary key for ADW_AI_AuditLog")
            + [
                ColumnSpec("Actor_Type", "Actor Type", REF_LIST, 20, "Actor category emitting audited event", is_mandatory=True, ref_list_name="ADW_AI_ActorType"),
                ColumnSpec("AD_User_ID", "User/Contact", REF_TABLE_DIRECT, 10, "Human actor AD_User_ID if applicable", fk_name="ADUser_ADWAuditLog", fk_type="N"),
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "AI employee actor if applicable", fk_name="ADWAIEmpl_ADWAuditLog", fk_type="N"),
                ColumnSpec("Event_Category", "Event Category", REF_LIST, 30, "Audit event compliance domain", is_mandatory=True, ref_list_name="ADW_AI_AuditCategory", is_selection=True),
                ColumnSpec("Event_Action", "Event Action", REF_STRING, 80, "Specific audited action code", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Target_Entity", "Target Entity", REF_STRING, 60, "Target table or resource name"),
                ColumnSpec("Target_Record_ID", "Target Record ID", REF_STRING, 64, "Affected record ID or DocumentNo"),
                ColumnSpec("IP_Address", "IP Address", REF_STRING, 45, "Client IP address for human actions"),
                ColumnSpec("Severity", "Severity", REF_LIST, 15, "Audit event severity", default_value="INFO", is_mandatory=True, ref_list_name="ADW_AI_AuditSeverity", is_selection=True),
                ColumnSpec("Before_JSON", "Before JSON", REF_TEXT_LONG, 0, "Previous state snapshot JSON"),
                ColumnSpec("After_JSON", "After JSON", REF_TEXT_LONG, 0, "Updated state snapshot JSON"),
                ColumnSpec("Message_Text", "Message Text", REF_TEXT_LONG, 0, "Detailed audit event description"),
            ],
            indexes=[
                IndexSpec("ADW_AI_AuditLog_UU_idx", ["ADW_AI_AuditLog_UU"]),
                IndexSpec("ADW_AI_AuditLog_Cat_idx", ["AD_Client_ID", "Event_Category", "Created"], is_unique=False, is_create_constraint=False),
            ],
        ),
    ]


def build_packout_xml() -> str:
    return build_packout_xml_generic(
        package_name=PACKAGE_NAME,
        package_version=PACKAGE_VERSION,
        description="AdyaAI Marketing Office Wave 3 Integrations, Memory, Knowledge, and Enterprise Audit Tables",
        table_help_text="Generated 2Pack definition for AdyaAI Marketing Office Wave 3",
        refs=build_wave3_references(),
        tables=build_wave3_tables(),
        existing_elements=EXISTING_ELEMENTS,
        preexisting_element_uuids=PREEXISTING_ELEMENT_UUIDS,
    )


def main() -> None:
    xml_content = build_packout_xml()
    packout_path, zip_path = write_2pack_archive(SCRIPT_DIR, PACKAGE_NAME, PACKAGE_VERSION, xml_content)
    print(f"Generated PackOut.xml: {packout_path}")
    print(f"Generated 2Pack ZIP : {zip_path} ({zip_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()

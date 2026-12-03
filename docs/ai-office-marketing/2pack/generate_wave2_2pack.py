#!/usr/bin/env python3
"""
Generate an official iDempiere 13 2Pack archive (`AdyaAI_Marketing_Office_Wave2_1.0.0.zip`)
containing Wave 2 (12 Agent Governance & Customer PO Automation tables, 17 custom List
references, elements, columns, and table indexes).

All UUIDs are deterministically generated with uuid5 using the shared AdyaAI namespace so
AD_Element references and re-imports via iDempiere's Pack In window are idempotent.
"""

from __future__ import annotations

import sys
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET
from xml.dom import minidom

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from generate_wave1_2pack import (  # noqa: E402
    EXISTING_ELEMENTS as WAVE1_EXISTING_ELEMENTS,
    IDEMPIERE_SYSTEM_CLIENT_UU,
    REF_DATE_TIME,
    REF_INTEGER,
    REF_LIST,
    REF_NUMBER,
    REF_SEARCH,
    REF_STRING,
    REF_TABLE,
    REF_TABLE_AD_USER,
    REF_TABLE_DIRECT,
    REF_TEXT_LONG,
    REF_YES_NO,
    ColumnSpec,
    IndexSpec,
    RefDef,
    RefListItem,
    TableSpec,
    append_element_xml,
    append_reference_xml,
    make_uuid,
    set_ref_id,
    set_ref_uuid,
    standard_columns,
    sub,
)

PACKAGE_NAME = "AdyaAI_Marketing_Office_Wave2"
PACKAGE_VERSION = "1.0.0"

# Additional verified DisplayType AD_Reference IDs used in Wave 2 / Wave 3
REF_AMOUNT = 12
REF_DATE = 15
REF_QUANTITY = 29
REF_COST_PRICE = 37

# Additional verified Official Table / Search AD_Reference_Value_IDs
REF_TBL_C_CURRENCY = 112
REF_TBL_C_UOM = 114
REF_TBL_C_TAX = 158
REF_TBL_C_BP_LOC = 159
REF_TBL_M_PRICELIST = 166
REF_TBL_C_DOCTYPE = 170
REF_TBL_M_WAREHOUSE = 197
REF_TBL_C_PAYTERM = 227
REF_TBL_C_ORDERLINE = 271
REF_TBL_C_ORDER = 290
REF_TBL_AD_ROLE = 53317
REF_TBL_C_BPARTNER = 200175
REF_TBL_M_PRODUCT = 200176

# Verified official AD_Element_IDs on target iDempiere 13 instance (superset of Wave 1)
EXISTING_ELEMENTS: dict[str, tuple[int, str]] = {
    **WAVE1_EXISTING_ELEMENTS,
    "ad_user_id": (138, "User/Contact"),
    "c_bpartner_id": (187, "Business Partner"),
    "category": (52017, "Category"),
    "email_from": (1265, "From EMail"),
    "ip_address": (3011, "IP Address"),
}

# Verified custom EntityType='U' AD_Element_UUs already in target DB / created in Wave 1
WAVE1_PREEXISTING_ELEMENT_UUIDS: dict[str, str] = {
    "is_deleted": "01a07a08-2ffe-7cfa-869e-f31a703e0d78",
    "adw_ai_employee_id": "8a5810df-8c47-5704-8707-761b4889ea25",
    "adw_ai_task_id": "af6d76fd-479b-545e-9a21-8d1ef51bec18",
    "adw_customerpo_id": "87de49b5-b02e-54c5-9de4-ca5de041f1d1",
    "duration_ms": "699b4270-dee8-5a46-90a6-acfb6f11feff",
    "error_message": "8dccb42f-6e74-5c4b-b92d-8a8cc6a9aee3",
    "idempotency_key": "cc595e65-b81e-5fd4-a6bf-7611b4622b2a",
    "is_success": "2b176c3f-3a24-5c95-af3f-cf0bc73f0b22",
    "metadata_json": "73f67998-9649-5995-a33a-949981ed83d7",
    "model_name": "70d28d6f-76b8-5056-9fcd-bc98d15c6c16",
    "model_provider": "c384a5ee-73fa-5cbe-9ccc-767dfc63c78d",
    "started_at": "aee70c4a-a922-5b2d-b6c0-230d25aa2a83",
    "summary_text": "28b84a05-2f52-5dcb-8f3a-3c93e89d1a1b",
}


def append_column_xml_generic(
    table_el: ET.Element,
    tbl: TableSpec,
    col: ColumnSpec,
    ref_map: dict[str, RefDef],
    created_elements: dict[str, str],
    existing_elements: dict[str, tuple[int, str]],
    preexisting_element_uuids: dict[str, str],
) -> str:
    """Serialize an AD_Column record resolving AD_Element by existing ID, pre-existing UUID, or newly emitted UUID."""
    col_uu = make_uuid(f"AD_Column:{tbl.table_name}:{col.column_name}")
    c = sub(table_el, "AD_Column", type="table")
    sub(c, "IsSyncDatabase", "Y")
    set_ref_uuid(c, "AD_Table_ID", "AD_Table", tbl.uu)

    if col.ref_list_name:
        set_ref_uuid(c, "AD_Reference_Value_ID", "AD_Reference", ref_map[col.ref_list_name].uu)
    elif col.ref_value_official_id:
        set_ref_id(c, "AD_Reference_Value_ID", "AD_Reference", col.ref_value_official_id)
    else:
        set_ref_id(c, "AD_Reference_Value_ID", None, None)

    sub(c, "AD_Client_ID", "0")
    sub(c, "AD_Org_ID", "0")
    sub(c, "Version", "0.0")
    sub(c, "Name", col.name)
    sub(c, "Description", col.description)
    sub(c, "Help", "")
    set_ref_id(c, "AD_Val_Rule_ID", "AD_Val_Rule" if col.val_rule_id else None, col.val_rule_id)
    sub(c, "ColumnName", col.column_name)
    sub(c, "DefaultValue", col.default_value)
    sub(c, "FieldLength", str(col.field_length))
    sub(c, "IsKey", "Y" if col.is_key else "N")
    sub(c, "IsParent", "N")
    sub(c, "IsMandatory", "Y" if col.is_mandatory else "N")
    sub(c, "IsTranslated", "N")
    sub(c, "IsIdentifier", "Y" if col.is_identifier else "N")
    sub(c, "SeqNo", col.seq_no)
    sub(c, "IsEncrypted", "N")
    set_ref_id(c, "AD_Reference_ID", "AD_Reference", col.ad_reference_id)
    sub(c, "IsActive", "Y")
    sub(c, "VFormat", "")
    sub(c, "Callout", "")

    lower_col = col.column_name.lower()
    if lower_col in existing_elements:
        set_ref_id(c, "AD_Element_ID", "AD_Element", existing_elements[lower_col][0])
    elif lower_col in preexisting_element_uuids:
        set_ref_uuid(c, "AD_Element_ID", "AD_Element", preexisting_element_uuids[lower_col])
    else:
        set_ref_uuid(c, "AD_Element_ID", "AD_Element", created_elements[lower_col])

    sub(c, "IsUpdateable", "Y" if col.is_updateable else "N")
    set_ref_id(c, "AD_Process_ID", None, None)
    sub(c, "ValueMin", "")
    sub(c, "ValueMax", "")
    sub(c, "IsSelectionColumn", "Y" if col.is_selection else "N")
    sub(c, "ReadOnlyLogic", col.read_only_logic)
    sub(c, "EntityType", "U")
    sub(c, "IsAlwaysUpdateable", "N")
    sub(c, "ColumnSQL", "")
    sub(c, "MandatoryLogic", "")
    sub(c, "IsAutocomplete", "N")
    sub(c, "IsAllowLogging", "Y")
    sub(c, "FormatPattern", "")
    set_ref_id(c, "AD_Chart_ID", None, None)
    sub(c, "AD_Column_UU", col_uu)
    sub(c, "IsAllowCopy", "Y" if col.is_allow_copy else "N")
    sub(c, "SeqNoSelection", "10" if col.is_selection else "0")
    sub(c, "IsToolbarButton", "N")
    sub(c, "IsSecure", "N")
    sub(c, "FKConstraintName", col.fk_name)
    sub(c, "FKConstraintType", col.fk_type)
    set_ref_id(c, "PA_DashboardContent_ID", None, None)
    sub(c, "Placeholder", "")
    sub(c, "IsHtml", "N")
    set_ref_id(c, "AD_Val_Rule_Lookup_ID", None, None)
    sub(c, "AlwaysUpdatableLogic", "")
    set_ref_id(c, "AD_InfoWindow_ID", None, None)
    set_ref_id(c, "FKConstraintMsg_ID", None, None)
    sub(c, "PartitioningMethod", "")
    sub(c, "IsPartitionKey", "N")
    sub(c, "SeqNoPartition", "")
    sub(c, "RangePartitionInterval", "")
    return col_uu


def append_index_xml_generic(
    table_el: ET.Element,
    tbl: TableSpec,
    idx: IndexSpec,
    col_uuid_map: dict[str, str],
) -> None:
    """Serialize an AD_TableIndex and its AD_IndexColumn children."""
    idx_uu = make_uuid(f"AD_TableIndex:{tbl.table_name}:{idx.name}")
    ti = sub(table_el, "AD_TableIndex", type="table")
    sub(ti, "AD_Client_ID", "0")
    sub(ti, "AD_Org_ID", "0")
    sub(ti, "AD_TableIndex_UU", idx_uu)
    idx_desc = (
        f"Unique constraint index for {tbl.table_name}"
        if idx.is_unique
        else f"Non-unique lookup index for {tbl.table_name}"
    )
    sub(ti, "Description", idx_desc)
    sub(ti, "EntityType", "U")
    sub(ti, "IsActive", "Y")
    sub(ti, "Name", idx.name)
    set_ref_uuid(ti, "AD_Table_ID", "AD_Table", tbl.uu)
    sub(ti, "Help", "")
    sub(ti, "IsCreateConstraint", "Y" if idx.is_create_constraint else "N")
    sub(ti, "IsUnique", "Y" if idx.is_unique else "N")
    sub(ti, "Processing", "N")
    set_ref_id(ti, "AD_Message_ID", None, None)
    sub(ti, "TableIndexDrop", "")
    sub(ti, "IsKey", "N")

    for pos, col_name in enumerate(idx.columns, start=1):
        seq = pos * 10
        ic = sub(ti, "AD_IndexColumn", type="table")
        sub(ic, "AD_Client_ID", "0")
        sub(ic, "AD_Org_ID", "0")
        sub(ic, "AD_IndexColumn_UU", make_uuid(f"AD_IndexColumn:{tbl.table_name}:{idx.name}:{col_name}"))
        sub(ic, "EntityType", "U")
        sub(ic, "IsActive", "Y")
        set_ref_uuid(ic, "AD_Column_ID", "AD_Column", col_uuid_map[col_name])
        set_ref_uuid(ic, "AD_TableIndex_ID", "AD_TableIndex", idx_uu)
        sub(ic, "ColumnSQL", "")
        sub(ic, "SeqNo", str(seq))


def build_packout_xml_generic(
    package_name: str,
    package_version: str,
    description: str,
    table_help_text: str,
    refs: list[RefDef],
    tables: list[TableSpec],
    existing_elements: dict[str, tuple[int, str]],
    preexisting_element_uuids: dict[str, str],
) -> str:
    """Build pretty-printed iDempiere 13 PIPO2 PackOut.xml content."""
    ref_map = {r.name: r for r in refs}

    root = ET.Element(
        "idempiere",
        {
            "Name": package_name,
            "Version": package_version,
            "CompVer": "13",
            "DataBase": "PostgreSQL",
            "idempiereVersion": "13",
            "DataBaseVersion": "",
            "Description": description,
            "Creator": "AdyaGo IT",
            "CreatorContact": "",
            "Author": "AdyaGo IT",
            "AuthorEmail": "",
            "CreatedDate": "2026-12-02 09:00:00.0",
            "UpdatedDate": "2026-12-02 09:00:00.0",
            "PackOutVersion": "100",
            "UpdateDictionary": "true",
            "Client": "0-SYSTEM-System",
            "AD_Client_UU": IDEMPIERE_SYSTEM_CLIENT_UU,
        },
    )

    for ref in refs:
        append_reference_xml(root, ref)

    created_elements: dict[str, str] = {}

    for tbl in tables:
        t_el = sub(root, "AD_Table", type="table")
        sub(t_el, "AD_Client_ID", "0")
        sub(t_el, "AD_Org_ID", "0")
        sub(t_el, "Name", tbl.name)
        sub(t_el, "Description", tbl.description)
        sub(t_el, "Help", table_help_text)
        set_ref_id(t_el, "AD_Window_ID", None, None)
        set_ref_id(t_el, "AD_Val_Rule_ID", None, None)
        sub(t_el, "TableName", tbl.table_name)
        sub(t_el, "LoadSeq", "0")
        sub(t_el, "AccessLevel", "3")
        sub(t_el, "IsActive", "Y")
        sub(t_el, "IsSecurityEnabled", "N")
        sub(t_el, "IsDeleteable", "Y")
        sub(t_el, "IsHighVolume", "N")
        sub(t_el, "IsView", "N")
        sub(t_el, "EntityType", "U")
        sub(t_el, "ImportTable", "N")
        sub(t_el, "IsChangeLog", "Y")
        sub(t_el, "ReplicationType", "L")
        set_ref_id(t_el, "PO_Window_ID", None, None)
        sub(t_el, "CopyColumnsFromTable", "N")
        sub(t_el, "IsCentrallyMaintained", "Y")
        sub(t_el, "AD_Table_UU", tbl.uu)
        sub(t_el, "Processing", "N")
        sub(t_el, "DatabaseViewDrop", "N")
        sub(t_el, "CopyComponentsFromView", "N")
        sub(t_el, "CreateWindowFromTable", "N")
        sub(t_el, "IsShowInDrillOptions", "N")
        sub(t_el, "IsPartition", "N")
        sub(t_el, "CreatePartition", "N")

        for col in tbl.columns:
            lower_col = col.column_name.lower()
            if (
                lower_col not in existing_elements
                and lower_col not in preexisting_element_uuids
                and lower_col not in created_elements
            ):
                created_elements[lower_col] = append_element_xml(t_el, col)

        col_uuid_map: dict[str, str] = {}
        for col in tbl.columns:
            col_uuid_map[col.column_name] = append_column_xml_generic(
                t_el,
                tbl,
                col,
                ref_map,
                created_elements,
                existing_elements,
                preexisting_element_uuids,
            )

        for idx in tbl.indexes:
            append_index_xml_generic(t_el, tbl, idx, col_uuid_map)

    raw_bytes = ET.tostring(root, encoding="utf-8")
    pretty = minidom.parseString(raw_bytes).toprettyxml(indent="    ", encoding="UTF-8")
    return pretty.decode("utf-8")


def write_2pack_archive(base_dir: Path, package_name: str, package_version: str, xml_content: str) -> tuple[Path, Path]:
    """Write PackOut.xml and bundle the official iDempiere 2Pack ZIP archive."""
    dict_dir = base_dir / package_name / "dict"
    dict_dir.mkdir(parents=True, exist_ok=True)

    packout_path = dict_dir / "PackOut.xml"
    packout_path.write_text(xml_content, encoding="utf-8")

    zip_path = base_dir / f"{package_name}_{package_version}.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(packout_path, arcname=f"{package_name}/dict/PackOut.xml")

    return packout_path, zip_path


def build_wave2_references() -> list[RefDef]:
    return [
        RefDef(
            name="ADW_AI_SkillCategory",
            description="Functional skill category for AI employee capabilities",
            items=[
                RefListItem("ORCHESTRATION", "Orchestration", "Workflow coordination and supervision"),
                RefListItem("EMAIL", "Email Processing", "Corporate inbox monitoring and attachment handling"),
                RefListItem("EXTRACTION", "Document Extraction", "OCR, PDF, and Excel PO parsing"),
                RefListItem("VALIDATION", "Rule Validation", "Deterministic business rule checking"),
                RefListItem("ERP", "ERP Operations", "iDempiere master lookup and Sales Order creation"),
                RefListItem("QC", "Quality Control", "Post-posting ERP transaction verification"),
            ],
        ),
        RefDef(
            name="ADW_AI_ToolType",
            description="Classification of whitelisted AI employee tools",
            items=[
                RefListItem("READ", "Read Only", "Read-only query or lookup tool"),
                RefListItem("WRITE", "Write / Mutate", "State-changing write operation"),
                RefListItem("EXTERNAL", "External Integration", "External API or email server call"),
                RefListItem("VALIDATION", "Validation Rule", "Deterministic validation evaluation"),
            ],
        ),
        RefDef(
            name="ADW_AI_ActionType",
            description="Least-privilege action permission type for AI employees",
            items=[
                RefListItem("SELECT", "Select / Read", "Allow reading records via SELECT or GET"),
                RefListItem("CREATE", "Create Record", "Allow creating records via authorized API"),
                RefListItem("UPDATE", "Update Record", "Allow updating records via authorized API"),
                RefListItem("PROCESS", "Process / DocAction", "Allow triggering workflow document action"),
                RefListItem("EMAIL_READ", "Email Inbox Read", "Allow reading authorized corporate mailbox"),
            ],
        ),
        RefDef(
            name="ADW_AI_InstrType",
            description="Versioned AI instruction or guardrail category",
            items=[
                RefListItem("SYSTEM", "System Prompt", "Core identity and role system prompt"),
                RefListItem("SOP", "Standard Operating Procedure", "Marketing business process SOP"),
                RefListItem("GUARDRAIL", "Security Guardrail", "Anti-injection and compliance constraint"),
                RefListItem("OUTPUT_SCHEMA", "Output JSON Schema", "Strict structured output format specification"),
            ],
        ),
        RefDef(
            name="ADW_AI_ExecStatus",
            description="Execution attempt status for ADW_AI_TaskExec",
            items=[
                RefListItem("RUNNING", "Running", "Execution currently running"),
                RefListItem("SUCCEEDED", "Succeeded", "Execution finished successfully"),
                RefListItem("FAILED", "Failed", "Execution failed with diagnostic error"),
            ],
        ),
        RefDef(
            name="ADW_AI_ExecProvider",
            description="Runtime provider executing an AI task attempt",
            items=[
                RefListItem("OLLAMA", "Local Ollama", "On-premise Ollama runtime"),
                RefListItem("OPENAI", "OpenAI Cloud", "OpenAI API cloud model"),
                RefListItem("DETERMINISTIC", "Deterministic Go Engine", "Rule-based Go backend logic without LLM"),
            ],
        ),
        RefDef(
            name="ADW_AI_SenderType",
            description="Sender classification in task collaboration log",
            items=[
                RefListItem("USER", "Human User", "Authenticated Marketing user"),
                RefListItem("AGENT", "AI Employee", "AI employee agent"),
                RefListItem("SYSTEM", "System Orchestrator", "Automated orchestrator runtime"),
            ],
        ),
        RefDef(
            name="ADW_AI_MsgType",
            description="Task message classification",
            items=[
                RefListItem("INSTRUCTION", "Instruction", "Direct instruction to employee"),
                RefListItem("HANDOFF", "Agent Handoff", "Work handoff between agents"),
                RefListItem("RESULT", "Step Result", "Structured step completion report"),
                RefListItem("QUESTION", "Clarification Question", "Question awaiting clarification"),
                RefListItem("ERROR", "Error Report", "Diagnostic error notification"),
            ],
        ),
        RefDef(
            name="ADW_AI_ScanStatus",
            description="Security scan status of downloaded PO attachments",
            items=[
                RefListItem("PENDING", "Pending Scan", "Awaiting file type and malware scan"),
                RefListItem("CLEAN", "Clean / Verified", "Passed magic-byte and security validation"),
                RefListItem("INFECTED", "Infected", "Flagged by malware scanner and quarantined"),
                RefListItem("BLOCKED", "Blocked", "Rejected due to disallowed file type or policy"),
            ],
        ),
        RefDef(
            name="ADW_AI_OCRStatus",
            description="Text extraction and OCR processing status",
            items=[
                RefListItem("PENDING", "Pending Extraction", "Queued for document parsing/OCR"),
                RefListItem("NOT_NEEDED", "Not Needed", "Structured text directly available (e.g., XLSX)"),
                RefListItem("COMPLETED", "Completed", "Text extraction and OCR completed"),
                RefListItem("FAILED", "Failed", "Document parsing or OCR failed"),
            ],
        ),
        RefDef(
            name="ADW_CPO_SourceChannel",
            description="Intake channel through which Customer PO arrived",
            items=[
                RefListItem("OUTLOOK", "Microsoft 365 / Outlook", "Ingested from Outlook Graph mailbox"),
                RefListItem("GMAIL", "Google Gmail", "Ingested from Gmail API mailbox"),
                RefListItem("IMAP", "Corporate IMAP", "Ingested via secure IMAP TLS connector"),
                RefListItem("MANUAL_UPLOAD", "Manual Portal Upload", "Uploaded manually in AdyaAI Office portal"),
            ],
        ),
        RefDef(
            name="ADW_CPO_WorkflowStatus",
            description="End-to-end Customer PO automation lifecycle state",
            items=[
                RefListItem("EMAIL_RECEIVED", "Email Received", "Detected email and stored PO attachment"),
                RefListItem("EXTRACTING", "Extracting PO", "AI PO Reader parsing document fields"),
                RefListItem("MATCHING", "Matching ERP Master", "AI Customer Analyst resolving master IDs"),
                RefListItem("VALIDATING", "Validating Rules", "Deterministic rule engine checking PO"),
                RefListItem("PENDING_REVIEW", "Pending Human Review", "Queued for Marketing approval center"),
                RefListItem("APPROVED", "Approved for ERP", "Approved by Marketing reviewer"),
                RefListItem("REJECTED", "Rejected", "Rejected by Marketing or rule gate"),
                RefListItem("ERP_PROCESSING", "Creating Sales Order", "Submitting C_Order via iDempiere REST API"),
                RefListItem("QC_CHECKING", "Quality Checking", "AI Quality Checker verifying C_Order"),
                RefListItem("COMPLETED", "Completed", "Verified end-to-end transaction completed"),
                RefListItem("FAILED", "Failed", "Pipeline halted due to technical or ERP error"),
            ],
        ),
        RefDef(
            name="ADW_CPO_ValStatus",
            description="Deterministic Customer PO validation outcome",
            items=[
                RefListItem("VALID", "Valid", "All deterministic ERP and business rules passed"),
                RefListItem("WARNING", "Warning", "Non-blocking warnings detected"),
                RefListItem("REJECTED", "Rejected", "Blocking violation failed validation"),
                RefListItem("NEEDS_HUMAN_REVIEW", "Needs Human Review", "Ambiguity or low confidence requires review"),
            ],
        ),
        RefDef(
            name="ADW_CPO_QCStatus",
            description="Post-creation ERP Sales Order verification status",
            items=[
                RefListItem("PENDING", "Pending QC", "Awaiting Quality Checker verification"),
                RefListItem("PASSED", "Passed", "ERP Sales Order matches Customer PO 100%"),
                RefListItem("DISCREPANCY", "Discrepancy Found", "Mismatch detected between PO and ERP C_Order"),
            ],
        ),
        RefDef(
            name="ADW_CPO_ValCategory",
            description="Business rule domain for Customer PO validation findings",
            items=[
                RefListItem("CUSTOMER", "Customer Mapping", "Business Partner or location validation"),
                RefListItem("DUPLICATE", "Duplicate PO Check", "Duplicate Customer PO or message check"),
                RefListItem("PRODUCT", "Product / Part No", "Product or SKU mapping validation"),
                RefListItem("QTY", "Quantity Rule", "Order quantity positivity/MOQ check"),
                RefListItem("UOM", "Unit of Measure", "ERP UOM matching validation"),
                RefListItem("PRICE", "Price Tolerance", "Unit price vs M_PriceList check"),
                RefListItem("DATE", "Date Consistency", "PO date vs delivery schedule check"),
                RefListItem("CURRENCY", "Currency Check", "ISO currency and price list match check"),
                RefListItem("COMPLETENESS", "Field Completeness", "Mandatory header/line completeness check"),
            ],
        ),
        RefDef(
            name="ADW_CPO_ValSeverity",
            description="Severity level of Customer PO validation finding",
            items=[
                RefListItem("INFO", "Info", "Informational finding"),
                RefListItem("WARNING", "Warning", "Requires attention before approval"),
                RefListItem("ERROR", "Blocking Error", "Must be resolved or rejected before ERP submit"),
            ],
        ),
        RefDef(
            name="ADW_CPO_ApprDecision",
            description="Human-in-the-loop review decision on Customer PO",
            items=[
                RefListItem("PENDING", "Pending Review", "Awaiting reviewer decision"),
                RefListItem("APPROVED", "Approved", "Approved for Sales Order creation"),
                RefListItem("REJECTED", "Rejected", "Rejected by reviewer"),
                RefListItem("REVISION_REQUESTED", "Revision Requested", "Sent back for correction/re-extraction"),
            ],
        ),
    ]


def build_wave2_tables() -> list[TableSpec]:
    return [
        # 1. ADW_AI_AgentSkill
        TableSpec(
            table_name="ADW_AI_AgentSkill",
            name="AdyaAI Agent Skill",
            description="Specialized capabilities and routing weights per AI employee",
            columns=standard_columns("ADW_AI_AgentSkill", "Primary key for ADW_AI_AgentSkill")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Owner AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWAgentSkill", fk_type="N"),
                ColumnSpec("Skill_Code", "Skill Code", REF_STRING, 50, "Unique skill code per AI employee", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 120, "Skill display title", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Category", "Category", REF_LIST, 40, "Skill category", is_mandatory=True, ref_list_name="ADW_AI_SkillCategory"),
                ColumnSpec("Proficiency_Level", "Proficiency Level", REF_INTEGER, 10, "Relative routing weight (1-100)", default_value="100", is_mandatory=True),
                ColumnSpec("Config_JSON", "Config JSON", REF_TEXT_LONG, 0, "Skill-specific configuration parameters"),
            ],
            indexes=[
                IndexSpec("ADW_AI_AgentSkill_UU_idx", ["ADW_AI_AgentSkill_UU"]),
                IndexSpec("ADW_AI_AgentSkill_Code_idx", ["ADW_AI_Employee_ID", "Skill_Code"]),
            ],
        ),
        # 2. ADW_AI_AgentTool
        TableSpec(
            table_name="ADW_AI_AgentTool",
            name="AdyaAI Agent Tool",
            description="Whitelisted callable tools and rate limits per AI employee",
            columns=standard_columns("ADW_AI_AgentTool", "Primary key for ADW_AI_AgentTool")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Owner AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWAgentTool", fk_type="N"),
                ColumnSpec("Tool_Code", "Tool Code", REF_STRING, 60, "Unique callable tool identifier", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 120, "Tool display name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Description", "Description", REF_TEXT_LONG, 0, "Tool description exposed to runtime"),
                ColumnSpec("Tool_Type", "Tool Type", REF_LIST, 20, "Tool execution category", is_mandatory=True, ref_list_name="ADW_AI_ToolType"),
                ColumnSpec("Requires_Approval", "Requires Approval", REF_YES_NO, 1, "Whether human approval must exist before execution", default_value="N", is_mandatory=True),
                ColumnSpec("Schema_JSON", "Schema JSON", REF_TEXT_LONG, 0, "JSON schema for tool arguments"),
                ColumnSpec("Rate_Limit_Per_Min", "Rate Limit Per Min", REF_INTEGER, 10, "Maximum tool calls per minute", default_value="30", is_mandatory=True),
            ],
            indexes=[
                IndexSpec("ADW_AI_AgentTool_UU_idx", ["ADW_AI_AgentTool_UU"]),
                IndexSpec("ADW_AI_AgentTool_Code_idx", ["ADW_AI_Employee_ID", "Tool_Code"]),
            ],
        ),
        # 3. ADW_AI_AgentPerm
        TableSpec(
            table_name="ADW_AI_AgentPerm",
            name="AdyaAI Agent Permission",
            description="Least-privilege resource permission policies enforced deterministically",
            columns=standard_columns("ADW_AI_AgentPerm", "Primary key for ADW_AI_AgentPerm")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Target AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWAgentPerm", fk_type="N"),
                ColumnSpec("Resource_Name", "Resource Name", REF_STRING, 60, "Target resource name (C_Order, M_Product, CORP_INBOX, etc.)", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Action_Type", "Action Type", REF_LIST, 20, "Permitted or denied action type", is_mandatory=True, is_identifier=True, seq_no="2", ref_list_name="ADW_AI_ActionType"),
                ColumnSpec("Is_Allowed", "Allowed", REF_YES_NO, 1, "Explicit allow/deny flag", default_value="N", is_mandatory=True),
                ColumnSpec("Requires_Human_Approval", "Requires Human Approval", REF_YES_NO, 1, "Requires approved ADW_CustomerPO_Appr record before execution", default_value="Y", is_mandatory=True),
                ColumnSpec("Constraint_JSON", "Constraint JSON", REF_TEXT_LONG, 0, "Additional deterministic filter constraints JSON"),
            ],
            indexes=[
                IndexSpec("ADW_AI_AgentPerm_UU_idx", ["ADW_AI_AgentPerm_UU"]),
                IndexSpec("ADW_AI_AgentPerm_Res_idx", ["ADW_AI_Employee_ID", "Resource_Name", "Action_Type"]),
            ],
        ),
        # 4. ADW_AI_AgentInstr
        TableSpec(
            table_name="ADW_AI_AgentInstr",
            name="AdyaAI Agent Instruction",
            description="Versioned system prompts, SOPs, and prompt-injection guardrails",
            columns=standard_columns("ADW_AI_AgentInstr", "Primary key for ADW_AI_AgentInstr")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Target AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWAgentInstr", fk_type="N"),
                ColumnSpec("Version_No", "Version No", REF_INTEGER, 10, "Instruction version number", default_value="1", is_mandatory=True),
                ColumnSpec("Instruction_Type", "Instruction Type", REF_LIST, 30, "Instruction classification", is_mandatory=True, ref_list_name="ADW_AI_InstrType"),
                ColumnSpec("Title", "Title", REF_STRING, 150, "Instruction title", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Content_Text", "Content Text", REF_TEXT_LONG, 0, "Prompt, SOP, or guardrail body", is_mandatory=True),
                ColumnSpec("Is_Current", "Current Version", REF_YES_NO, 1, "Active instruction version flag", default_value="Y", is_mandatory=True),
            ],
            indexes=[
                IndexSpec("ADW_AI_AgentInstr_UU_idx", ["ADW_AI_AgentInstr_UU"]),
            ],
        ),
        # 5. ADW_AI_TaskExec
        TableSpec(
            table_name="ADW_AI_TaskExec",
            name="AdyaAI Task Execution",
            description="Per-attempt execution telemetry, token usage, latency, and AI API cost",
            columns=standard_columns("ADW_AI_TaskExec", "Primary key for ADW_AI_TaskExec")
            + [
                ColumnSpec("ADW_AI_Task_ID", "AI Task", REF_TABLE_DIRECT, 10, "Parent orchestration task", is_mandatory=True, fk_name="ADWAITask_ADWTaskExec", fk_type="N"),
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Executing AI employee", is_mandatory=True, fk_name="ADWAIEmpl_ADWTaskExec", fk_type="N"),
                ColumnSpec("Attempt_No", "Attempt No", REF_INTEGER, 10, "Retry attempt sequence number", default_value="1", is_mandatory=True, is_identifier=True, seq_no="1"),
                ColumnSpec("Status", "Status", REF_LIST, 20, "Execution attempt outcome status", is_mandatory=True, ref_list_name="ADW_AI_ExecStatus", is_selection=True),
                ColumnSpec("Model_Provider", "Model Provider", REF_LIST, 20, "Runtime provider used for execution", is_mandatory=True, ref_list_name="ADW_AI_ExecProvider"),
                ColumnSpec("Model_Name", "Model Name", REF_STRING, 80, "Exact model or engine name invoked", is_mandatory=True),
                ColumnSpec("Prompt_Tokens", "Prompt Tokens", REF_INTEGER, 10, "Input prompt token count", default_value="0", is_mandatory=True),
                ColumnSpec("Completion_Tokens", "Completion Tokens", REF_INTEGER, 10, "Output completion token count", default_value="0", is_mandatory=True),
                ColumnSpec("Total_Tokens", "Total Tokens", REF_INTEGER, 10, "Total tokens consumed", default_value="0", is_mandatory=True),
                ColumnSpec("Estimated_Cost_USD", "Estimated Cost (USD)", REF_COST_PRICE, 22, "Estimated API cost in USD", default_value="0", is_mandatory=True),
                ColumnSpec("Latency_Ms", "Latency (ms)", REF_INTEGER, 10, "Execution latency in milliseconds", default_value="0", is_mandatory=True),
                ColumnSpec("Tool_Calls_JSON", "Tool Calls JSON", REF_TEXT_LONG, 0, "Sanitized invoked tools payload"),
                ColumnSpec("Input_Summary", "Input Summary", REF_TEXT_LONG, 0, "Truncated redacted input summary"),
                ColumnSpec("Output_Summary", "Output Summary", REF_TEXT_LONG, 0, "Truncated output summary"),
                ColumnSpec("Error_Detail", "Error Detail", REF_TEXT_LONG, 0, "Diagnostic error stack or message"),
                ColumnSpec("Started_At", "Started At", REF_DATE_TIME, 7, "Attempt start timestamp", is_mandatory=True),
                ColumnSpec("Finished_At", "Finished At", REF_DATE_TIME, 7, "Attempt finish timestamp"),
            ],
            indexes=[
                IndexSpec("ADW_AI_TaskExec_UU_idx", ["ADW_AI_TaskExec_UU"]),
            ],
        ),
        # 6. ADW_AI_TaskMsg
        TableSpec(
            table_name="ADW_AI_TaskMsg",
            name="AdyaAI Task Message",
            description="Inter-agent handoffs and human-agent task collaboration messages",
            columns=standard_columns("ADW_AI_TaskMsg", "Primary key for ADW_AI_TaskMsg")
            + [
                ColumnSpec("ADW_AI_Task_ID", "AI Task", REF_TABLE_DIRECT, 10, "Parent orchestration task", is_mandatory=True, fk_name="ADWAITask_ADWTaskMsg", fk_type="N"),
                ColumnSpec("Sender_Type", "Sender Type", REF_LIST, 20, "Type of message sender", is_mandatory=True, ref_list_name="ADW_AI_SenderType"),
                ColumnSpec("Sender_User_ID", "Sender User", REF_TABLE, 10, "Human sender AD_User_ID if Sender_Type=USER", ref_value_official_id=REF_TABLE_AD_USER, fk_name="SendUser_ADWTaskMsg", fk_type="N"),
                ColumnSpec("Sender_Employee_ID", "Sender Employee ID", REF_INTEGER, 10, "Sending ADW_AI_Employee_ID if Sender_Type=AGENT"),
                ColumnSpec("Target_Employee_ID", "Target Employee ID", REF_INTEGER, 10, "Receiving ADW_AI_Employee_ID"),
                ColumnSpec("Message_Type", "Message Type", REF_LIST, 20, "Collaboration message classification", is_mandatory=True, is_identifier=True, seq_no="1", ref_list_name="ADW_AI_MsgType"),
                ColumnSpec("Content_Text", "Content Text", REF_TEXT_LONG, 0, "Collaboration message body", is_mandatory=True),
                ColumnSpec("Metadata_JSON", "Metadata JSON", REF_TEXT_LONG, 0, "Structured metadata JSON"),
            ],
            indexes=[
                IndexSpec("ADW_AI_TaskMsg_UU_idx", ["ADW_AI_TaskMsg_UU"]),
            ],
        ),
        # 7. ADW_CustomerPO (MUST precede TaskAttach, CustomerPO_Line, CustomerPO_Val, CustomerPO_Appr)
        TableSpec(
            table_name="ADW_CustomerPO",
            name="AdyaAI Customer PO",
            description="Customer PO intake staging header, ERP matching, and C_Order link",
            columns=standard_columns("ADW_CustomerPO", "Primary key for ADW_CustomerPO")
            + [
                ColumnSpec("DocumentNo", "Document No", REF_STRING, 40, "Internal Customer PO tracking document number", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Email_Message_ID", "Email Message ID", REF_STRING, 255, "RFC-5322 Message-ID for email deduplication"),
                ColumnSpec("EMail_From", "From EMail", REF_STRING, 255, "Sender email address"),
                ColumnSpec("Email_Subject", "Email Subject", REF_STRING, 500, "Original email subject line"),
                ColumnSpec("Email_Received_At", "Email Received At", REF_DATE_TIME, 7, "Timestamp when PO email arrived"),
                ColumnSpec("Source_Channel", "Source Channel", REF_LIST, 30, "Intake channel for Customer PO", is_mandatory=True, ref_list_name="ADW_CPO_SourceChannel", is_selection=True),
                ColumnSpec("Customer_Name_Raw", "Customer Name (Raw)", REF_STRING, 255, "Extracted customer name before ERP matching", is_selection=True),
                ColumnSpec("Customer_PO_No", "Customer PO No", REF_STRING, 100, "Extracted customer Purchase Order reference", is_identifier=True, seq_no="2", is_selection=True),
                ColumnSpec("PO_Date", "PO Date", REF_DATE, 7, "Extracted Customer PO date"),
                ColumnSpec("Delivery_Date", "Delivery Date", REF_DATE, 7, "Requested delivery schedule date"),
                ColumnSpec("Currency_Code_Raw", "Currency Code (Raw)", REF_STRING, 15, "Extracted ISO currency code"),
                ColumnSpec("Subtotal_Amt", "Subtotal Amount", REF_AMOUNT, 22, "Extracted PO subtotal amount", default_value="0"),
                ColumnSpec("Tax_Amt", "Tax Amount", REF_AMOUNT, 22, "Extracted PO tax amount", default_value="0"),
                ColumnSpec("GrandTotal_Amt", "Grand Total Amount", REF_AMOUNT, 22, "Extracted PO grand total amount", default_value="0"),
                ColumnSpec("Matched_BPartner_ID", "Matched Business Partner", REF_SEARCH, 10, "Matched ERP Customer (read-only master lookup)", ref_value_official_id=REF_TBL_C_BPARTNER, fk_name="MatchBP_ADWCustomerPO", fk_type="N"),
                ColumnSpec("Matched_BillLoc_ID", "Matched Bill-To Location", REF_TABLE, 10, "Matched customer Bill-To location", ref_value_official_id=REF_TBL_C_BP_LOC, fk_name="MatchBill_ADWCustomerPO", fk_type="N"),
                ColumnSpec("Matched_ShipLoc_ID", "Matched Ship-To Location", REF_TABLE, 10, "Matched customer Ship-To location", ref_value_official_id=REF_TBL_C_BP_LOC, fk_name="MatchShip_ADWCustomerPO", fk_type="N"),
                ColumnSpec("Matched_Currency_ID", "Matched Currency", REF_TABLE, 10, "Matched iDempiere C_Currency_ID", ref_value_official_id=REF_TBL_C_CURRENCY, fk_name="MatchCurr_ADWCustomerPO", fk_type="N"),
                ColumnSpec("Matched_PriceList_ID", "Matched Price List", REF_TABLE, 10, "Matched iDempiere Sales M_PriceList_ID", ref_value_official_id=REF_TBL_M_PRICELIST, fk_name="MatchPL_ADWCustomerPO", fk_type="N"),
                ColumnSpec("Matched_Warehouse_ID", "Matched Warehouse", REF_TABLE, 10, "Matched shipping M_Warehouse_ID", ref_value_official_id=REF_TBL_M_WAREHOUSE, fk_name="MatchWh_ADWCustomerPO", fk_type="N"),
                ColumnSpec("Matched_DocType_ID", "Matched Document Type", REF_TABLE, 10, "Matched Sales Order C_DocType_ID", ref_value_official_id=REF_TBL_C_DOCTYPE, fk_name="MatchDoc_ADWCustomerPO", fk_type="N"),
                ColumnSpec("ERP_Order_ID", "ERP Sales Order", REF_SEARCH, 10, "Created iDempiere Sales Order C_Order_ID", ref_value_official_id=REF_TBL_C_ORDER, fk_name="ERPOrd_ADWCustomerPO", fk_type="N"),
                ColumnSpec("ERP_Order_DocNo", "ERP Sales Order No", REF_STRING, 40, "Created iDempiere Sales Order DocumentNo"),
                ColumnSpec("Workflow_Status", "Workflow Status", REF_LIST, 30, "Current 8-stage workflow status", default_value="EMAIL_RECEIVED", is_mandatory=True, ref_list_name="ADW_CPO_WorkflowStatus", is_selection=True),
                ColumnSpec("Validation_Status", "Validation Status", REF_LIST, 30, "Deterministic validation outcome", default_value="NEEDS_HUMAN_REVIEW", is_mandatory=True, ref_list_name="ADW_CPO_ValStatus", is_selection=True),
                ColumnSpec("Extraction_Confidence", "Extraction Confidence", REF_NUMBER, 22, "Overall extraction confidence (0.0000 - 1.0000)", default_value="0"),
                ColumnSpec("Extracted_Raw_JSON", "Extracted Raw JSON", REF_TEXT_LONG, 0, "Structured extraction JSON preserving original document values"),
                ColumnSpec("Confidence_JSON", "Confidence JSON", REF_TEXT_LONG, 0, "Field-level extraction confidence scores JSON"),
                ColumnSpec("File_SHA256", "File SHA-256", REF_STRING, 64, "SHA-256 hash of primary PO document"),
                ColumnSpec("Processing_Duration_Ms", "Processing Duration (ms)", REF_INTEGER, 10, "Total end-to-end processing time in milliseconds", default_value="0"),
                ColumnSpec("QC_Status", "QC Status", REF_LIST, 20, "Post-ERP creation quality control outcome", ref_list_name="ADW_CPO_QCStatus"),
                ColumnSpec("QC_Report_JSON", "QC Report JSON", REF_TEXT_LONG, 0, "Quality Checker comparison report JSON"),
                ColumnSpec("Remarks", "Remarks", REF_TEXT_LONG, 0, "Reviewer or system processing remarks"),
                ColumnSpec("is_deleted", "Deleted", REF_YES_NO, 1, "Soft delete indicator", default_value="N", is_mandatory=True),
            ],
            indexes=[
                IndexSpec("ADW_CustomerPO_UU_idx", ["ADW_CustomerPO_UU"]),
                IndexSpec("ADW_CustomerPO_DocNo_idx", ["AD_Client_ID", "DocumentNo"]),
                IndexSpec("ADW_CustomerPO_EmailMsg_idx", ["AD_Client_ID", "Email_Message_ID"]),
            ],
        ),
        # 8. ADW_AI_TaskAttach
        TableSpec(
            table_name="ADW_AI_TaskAttach",
            name="AdyaAI Task Attachment",
            description="Downloaded Customer PO files, SHA-256 hashes, malware scan, and OCR status",
            columns=standard_columns("ADW_AI_TaskAttach", "Primary key for ADW_AI_TaskAttach")
            + [
                ColumnSpec("ADW_AI_Task_ID", "AI Task", REF_TABLE_DIRECT, 10, "Linked ingestion or extraction task", is_mandatory=True, fk_name="ADWAITask_ADWTaskAttach", fk_type="N"),
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO", REF_TABLE_DIRECT, 10, "Linked Customer PO header", fk_name="ADWCPO_ADWTaskAttach", fk_type="N"),
                ColumnSpec("File_Name", "File Name", REF_STRING, 255, "Sanitized original attachment file name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Content_Type", "Content Type", REF_STRING, 100, "Verified MIME type", is_mandatory=True),
                ColumnSpec("File_Size_Bytes", "File Size (Bytes)", REF_INTEGER, 10, "Verified byte size", is_mandatory=True),
                ColumnSpec("SHA256_Hash", "SHA-256 Hash", REF_STRING, 64, "Hex SHA-256 digest for duplicate detection", is_mandatory=True),
                ColumnSpec("Storage_Path", "Storage Path", REF_STRING, 500, "Server controlled storage path", is_mandatory=True),
                ColumnSpec("Scan_Status", "Scan Status", REF_LIST, 20, "File security scan status", default_value="PENDING", is_mandatory=True, ref_list_name="ADW_AI_ScanStatus"),
                ColumnSpec("Scanned_At", "Scanned At", REF_DATE_TIME, 7, "Timestamp of security scan"),
                ColumnSpec("OCR_Status", "OCR Status", REF_LIST, 20, "Text extraction / OCR status", default_value="PENDING", ref_list_name="ADW_AI_OCRStatus"),
                ColumnSpec("Extracted_Text", "Extracted Text", REF_TEXT_LONG, 0, "Raw extracted text before structured JSON parsing"),
            ],
            indexes=[
                IndexSpec("ADW_AI_TaskAttach_UU_idx", ["ADW_AI_TaskAttach_UU"]),
                IndexSpec("ADW_AI_TaskAttach_SHA_idx", ["AD_Client_ID", "SHA256_Hash"], is_unique=False, is_create_constraint=False),
            ],
        ),
        # 9. ADW_CustomerPO_Line
        TableSpec(
            table_name="ADW_CustomerPO_Line",
            name="AdyaAI Customer PO Line",
            description="Extracted Customer PO line items, matched ERP products/UOM, and confidence scores",
            columns=standard_columns("ADW_CustomerPO_Line", "Primary key for ADW_CustomerPO_Line")
            + [
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO", REF_TABLE_DIRECT, 10, "Parent Customer PO header", is_mandatory=True, fk_name="ADWCPO_ADWCPOLine", fk_type="N"),
                ColumnSpec("Line_No", "Line No", REF_INTEGER, 10, "Line sequence number", default_value="10", is_mandatory=True, is_identifier=True, seq_no="1"),
                ColumnSpec("Part_No_Raw", "Part No (Raw)", REF_STRING, 100, "Extracted part number from PO document", is_identifier=True, seq_no="2", is_selection=True),
                ColumnSpec("Customer_SKU_Raw", "Customer SKU (Raw)", REF_STRING, 100, "Customer-specific part reference if separate"),
                ColumnSpec("Description_Raw", "Description (Raw)", REF_STRING, 500, "Extracted item description"),
                ColumnSpec("Qty_Ordered", "Quantity Ordered", REF_QUANTITY, 22, "Extracted or human-corrected order quantity", default_value="0", is_mandatory=True),
                ColumnSpec("UOM_Raw", "UOM (Raw)", REF_STRING, 30, "Extracted unit of measure text"),
                ColumnSpec("Unit_Price", "Unit Price", REF_COST_PRICE, 22, "Extracted or corrected unit price", default_value="0", is_mandatory=True),
                ColumnSpec("Line_Net_Amt", "Line Net Amount", REF_AMOUNT, 22, "Line net amount (Qty * Unit Price)", default_value="0", is_mandatory=True),
                ColumnSpec("Tax_Rate", "Tax Rate (%)", REF_NUMBER, 22, "Extracted tax rate percentage", default_value="0"),
                ColumnSpec("Delivery_Date", "Delivery Date", REF_DATE, 7, "Line-level requested delivery date"),
                ColumnSpec("Matched_Product_ID", "Matched Product", REF_SEARCH, 10, "Matched iDempiere M_Product_ID", ref_value_official_id=REF_TBL_M_PRODUCT, fk_name="MatchProd_ADWCPOLine", fk_type="N"),
                ColumnSpec("Matched_UOM_ID", "Matched UOM", REF_TABLE, 10, "Matched iDempiere C_UOM_ID", ref_value_official_id=REF_TBL_C_UOM, fk_name="MatchUOM_ADWCPOLine", fk_type="N"),
                ColumnSpec("Matched_Tax_ID", "Matched Tax", REF_TABLE, 10, "Matched iDempiere C_Tax_ID", ref_value_official_id=REF_TBL_C_TAX, fk_name="MatchTax_ADWCPOLine", fk_type="N"),
                ColumnSpec("ERP_OrderLine_ID", "ERP Order Line", REF_SEARCH, 10, "Created iDempiere C_OrderLine_ID", ref_value_official_id=REF_TBL_C_ORDERLINE, fk_name="ERPOrdL_ADWCPOLine", fk_type="N"),
                ColumnSpec("Confidence_Score", "Confidence Score", REF_NUMBER, 22, "Line extraction confidence score", default_value="0"),
                ColumnSpec("Field_Confidence_JSON", "Field Confidence JSON", REF_TEXT_LONG, 0, "Per-field confidence scores JSON"),
                ColumnSpec("Validation_Status", "Validation Status", REF_LIST, 30, "Line-level validation outcome", default_value="NEEDS_HUMAN_REVIEW", is_mandatory=True, ref_list_name="ADW_CPO_ValStatus"),
                ColumnSpec("Validation_Notes", "Validation Notes", REF_TEXT_LONG, 0, "Concise line validation findings"),
                ColumnSpec("Is_Corrected", "Corrected by Human", REF_YES_NO, 1, "Manually adjusted during Human Review", default_value="N", is_mandatory=True),
            ],
            indexes=[
                IndexSpec("ADW_CustomerPO_Line_UU_idx", ["ADW_CustomerPO_Line_UU"]),
                IndexSpec("ADW_CustomerPO_Line_No_idx", ["ADW_CustomerPO_ID", "Line_No"]),
            ],
        ),
        # 10. ADW_CustomerPO_Val
        TableSpec(
            table_name="ADW_CustomerPO_Val",
            name="AdyaAI Customer PO Validation",
            description="Deterministic business rule findings and human resolution state",
            columns=standard_columns("ADW_CustomerPO_Val", "Primary key for ADW_CustomerPO_Val")
            + [
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO", REF_TABLE_DIRECT, 10, "Target Customer PO header", is_mandatory=True, fk_name="ADWCPO_ADWCPOVal", fk_type="N"),
                ColumnSpec("ADW_CustomerPO_Line_ID", "Customer PO Line", REF_TABLE_DIRECT, 10, "Optional target Customer PO line", fk_name="ADWCPOLine_ADWCPOVal", fk_type="N"),
                ColumnSpec("Rule_Code", "Rule Code", REF_STRING, 50, "Deterministic validation rule code", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Rule_Category", "Rule Category", REF_LIST, 30, "Validation rule category", is_mandatory=True, ref_list_name="ADW_CPO_ValCategory"),
                ColumnSpec("Severity", "Severity", REF_LIST, 15, "Finding severity level", is_mandatory=True, ref_list_name="ADW_CPO_ValSeverity", is_selection=True),
                ColumnSpec("Field_Name", "Field Name", REF_STRING, 60, "Affected field name"),
                ColumnSpec("Expected_Value", "Expected Value", REF_STRING, 255, "Expected ERP master or rule value"),
                ColumnSpec("Actual_Value", "Actual Value", REF_STRING, 255, "Actual extracted PO value"),
                ColumnSpec("Message_Text", "Message Text", REF_TEXT_LONG, 0, "Human-readable validation finding message", is_mandatory=True),
                ColumnSpec("Is_Resolved", "Resolved", REF_YES_NO, 1, "Resolved via correction or authorized override", default_value="N", is_mandatory=True),
                ColumnSpec("Resolved_By_User_ID", "Resolved By User", REF_TABLE, 10, "User who resolved finding", ref_value_official_id=REF_TABLE_AD_USER, fk_name="ResUser_ADWCPOVal", fk_type="N"),
                ColumnSpec("Resolved_At", "Resolved At", REF_DATE_TIME, 7, "Timestamp when finding was resolved"),
            ],
            indexes=[
                IndexSpec("ADW_CustomerPO_Val_UU_idx", ["ADW_CustomerPO_Val_UU"]),
            ],
        ),
        # 11. ADW_CustomerPO_Appr
        TableSpec(
            table_name="ADW_CustomerPO_Appr",
            name="AdyaAI Customer PO Approval",
            description="Human approval sign-off, remarks, and field correction diff before ERP write",
            columns=standard_columns("ADW_CustomerPO_Appr", "Primary key for ADW_CustomerPO_Appr")
            + [
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO", REF_TABLE_DIRECT, 10, "Customer PO under review", is_mandatory=True, fk_name="ADWCPO_ADWCPOAppr", fk_type="N"),
                ColumnSpec("ADW_AI_Task_ID", "AI Task", REF_TABLE_DIRECT, 10, "Associated human review gate task", fk_name="ADWAITask_ADWCPOAppr", fk_type="N"),
                ColumnSpec("Reviewer_User_ID", "Reviewer User", REF_TABLE, 10, "Authorized Marketing reviewer AD_User_ID", ref_value_official_id=REF_TABLE_AD_USER, fk_name="RevUser_ADWCPOAppr", fk_type="N"),
                ColumnSpec("Reviewer_Role_ID", "Reviewer Role", REF_TABLE, 10, "Active AD_Role_ID used for approval", ref_value_official_id=REF_TBL_AD_ROLE, fk_name="RevRole_ADWCPOAppr", fk_type="N"),
                ColumnSpec("Decision", "Decision", REF_LIST, 25, "Human review approval decision", default_value="PENDING", is_mandatory=True, is_identifier=True, seq_no="1", ref_list_name="ADW_CPO_ApprDecision", is_selection=True),
                ColumnSpec("Corrections_Diff_JSON", "Corrections Diff JSON", REF_TEXT_LONG, 0, "JSON diff of human field edits before approval"),
                ColumnSpec("Remarks", "Remarks", REF_TEXT_LONG, 0, "Reviewer notes or rejection reason"),
                ColumnSpec("Decided_At", "Decided At", REF_DATE_TIME, 7, "Approval or rejection decision timestamp"),
            ],
            indexes=[
                IndexSpec("ADW_CustomerPO_Appr_UU_idx", ["ADW_CustomerPO_Appr_UU"]),
            ],
        ),
        # 12. ADW_CPO_ERPMapping
        TableSpec(
            table_name="ADW_CPO_ERPMapping",
            name="AdyaAI Customer PO ERP Mapping",
            description="Configurable customer-specific ERP field mappings, SKU cross-refs, and price tolerances",
            columns=standard_columns("ADW_CPO_ERPMapping", "Primary key for ADW_CPO_ERPMapping")
            + [
                ColumnSpec("C_BPartner_ID", "Business Partner", REF_SEARCH, 10, "Target ERP Customer (NULL = tenant fallback template)", ref_value_official_id=REF_TBL_C_BPARTNER, fk_name="CBPartner_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Mapping_Name", "Mapping Name", REF_STRING, 120, "Descriptive ERP mapping template name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Priority_Order", "Priority Order", REF_INTEGER, 10, "Evaluation order (lower number wins first)", default_value="100", is_mandatory=True),
                ColumnSpec("Default_DocType_ID", "Default Document Type", REF_TABLE, 10, "Default Sales Order C_DocTypeTarget_ID", ref_value_official_id=REF_TBL_C_DOCTYPE, fk_name="DefDoc_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Default_Warehouse_ID", "Default Warehouse", REF_TABLE, 10, "Default M_Warehouse_ID", ref_value_official_id=REF_TBL_M_WAREHOUSE, fk_name="DefWh_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Default_PriceList_ID", "Default Price List", REF_TABLE, 10, "Default Sales M_PriceList_ID", ref_value_official_id=REF_TBL_M_PRICELIST, fk_name="DefPL_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Default_Currency_ID", "Default Currency", REF_TABLE, 10, "Default C_Currency_ID", ref_value_official_id=REF_TBL_C_CURRENCY, fk_name="DefCurr_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Default_PaymentRule", "Default Payment Rule", REF_STRING, 5, "Default iDempiere PaymentRule code"),
                ColumnSpec("Default_PaymentTerm_ID", "Default Payment Term", REF_TABLE, 10, "Default C_PaymentTerm_ID", ref_value_official_id=REF_TBL_C_PAYTERM, fk_name="DefPT_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Default_Tax_ID", "Default Tax", REF_TABLE, 10, "Default C_Tax_ID", ref_value_official_id=REF_TBL_C_TAX, fk_name="DefTax_ADWCPOERPMapping", fk_type="N"),
                ColumnSpec("Field_Mapping_JSON", "Field Mapping JSON", REF_TEXT_LONG, 0, "Customer PO header/column extraction mapping JSON"),
                ColumnSpec("Product_CrossRef_JSON", "Product Cross-Ref JSON", REF_TEXT_LONG, 0, "Customer part number to M_Product mapping hints JSON"),
                ColumnSpec("Price_Tolerance_Pct", "Price Tolerance (%)", REF_NUMBER, 22, "Allowed unit price variance percentage before warning/error", default_value="0", is_mandatory=True),
                ColumnSpec("Auto_Approve_Enabled", "Auto Approve Enabled", REF_YES_NO, 1, "Allow straight-through processing without manual approval", default_value="N", is_mandatory=True),
                ColumnSpec("Max_Auto_Approve_Amt", "Max Auto Approve Amount", REF_AMOUNT, 22, "Maximum PO grand total eligible if auto-approve is enabled", default_value="0"),
            ],
            indexes=[
                IndexSpec("ADW_CPO_ERPMapping_UU_idx", ["ADW_CPO_ERPMapping_UU"]),
            ],
        ),
    ]


def build_packout_xml() -> str:
    return build_packout_xml_generic(
        package_name=PACKAGE_NAME,
        package_version=PACKAGE_VERSION,
        description="AdyaAI Marketing Office Wave 2 Agent Governance and Customer PO Automation Tables",
        table_help_text="Generated 2Pack definition for AdyaAI Marketing Office Wave 2",
        refs=build_wave2_references(),
        tables=build_wave2_tables(),
        existing_elements=EXISTING_ELEMENTS,
        preexisting_element_uuids=WAVE1_PREEXISTING_ELEMENT_UUIDS,
    )


def main() -> None:
    xml_content = build_packout_xml()
    packout_path, zip_path = write_2pack_archive(SCRIPT_DIR, PACKAGE_NAME, PACKAGE_VERSION, xml_content)
    print(f"Generated PackOut.xml: {packout_path}")
    print(f"Generated 2Pack ZIP : {zip_path} ({zip_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()

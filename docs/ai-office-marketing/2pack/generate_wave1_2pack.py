#!/usr/bin/env python3
"""
Generate an official iDempiere 13 2Pack archive (`AdyaAI_Marketing_Office_Wave1_1.0.0.zip`)
containing Wave 1 (6 Core Virtual Office & AI Workforce tables, custom List references,
elements, columns, and unique table indexes).

All UUIDs are deterministically generated with uuid5 so re-importing the 2Pack via
iDempiere's Pack In window is completely idempotent.
"""

from __future__ import annotations

import uuid
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional
import xml.etree.ElementTree as ET
from xml.dom import minidom

PACKAGE_NAME = "AdyaAI_Marketing_Office_Wave1"
PACKAGE_VERSION = "1.0.0"
IDEMPIERE_SYSTEM_CLIENT_UU = "11237b53-9592-4af1-b3c5-afd216514b5d"
NAMESPACE = uuid.UUID("c3a67010-5c89-4c7d-9b34-12a8e41f9001")

# Verified existing official AD_Element records in target iDempiere 13 instance
EXISTING_ELEMENTS: dict[str, tuple[int, str]] = {
    "ad_client_id": (102, "Tenant"),
    "ad_org_id": (113, "Organization"),
    "created": (245, "Created"),
    "createdby": (246, "Created By"),
    "description": (275, "Description"),
    "documentno": (290, "Document No"),
    "isactive": (348, "Active"),
    "name": (469, "Name"),
    "priority": (1514, "Priority"),
    "status": (3020, "Status"),
    "supervisor_id": (1522, "Supervisor"),
    "title": (982, "Title"),
    "updated": (607, "Updated"),
    "updatedby": (608, "Updated By"),
    "value": (620, "Search Key"),
    "width": (200298, "Width"),
}

# Verified iDempiere DisplayType AD_Reference IDs
REF_STRING = 10
REF_INTEGER = 11
REF_ID = 13
REF_DATE_TIME = 16
REF_LIST = 17
REF_TABLE = 18
REF_TABLE_DIRECT = 19
REF_YES_NO = 20
REF_NUMBER = 22
REF_SEARCH = 30
REF_TEXT_LONG = 36
REF_URL = 40
REF_TABLE_AD_USER = 110
REF_UUID = 200231

# Verified AD_Val_Rule IDs
VAL_RULE_CLIENT_TRX = 129
VAL_RULE_ORG_SECURITY = 104


def make_uuid(key: str) -> str:
    return str(uuid.uuid5(NAMESPACE, key))


def sub(parent: ET.Element, tag: str, text: Optional[str] = None, **attrs: str) -> ET.Element:
    el = ET.SubElement(parent, tag, attrs)
    if text is not None:
        el.text = text
    return el


def set_ref_id(parent: ET.Element, tag: str, ref_table: Optional[str], ref_id: Optional[int]) -> ET.Element:
    if ref_table and ref_id is not None:
        return sub(parent, tag, str(ref_id), **{"reference": "id", "reference-key": ref_table})
    return sub(parent, tag, None, **{"reference": "id"})


def set_ref_uuid(parent: ET.Element, tag: str, ref_table: str, ref_uu: str) -> ET.Element:
    return sub(parent, tag, ref_uu, **{"reference": "uuid", "reference-key": ref_table})


@dataclass
class RefListItem:
    value: str
    name: str
    description: str = ""


@dataclass
class RefDef:
    name: str
    description: str
    items: list[RefListItem]

    @property
    def uu(self) -> str:
        return make_uuid(f"AD_Reference:{self.name}")


@dataclass
class ColumnSpec:
    column_name: str
    name: str
    ad_reference_id: int
    field_length: int
    description: str = ""
    default_value: str = ""
    is_key: bool = False
    is_mandatory: bool = False
    is_updateable: bool = True
    is_identifier: bool = False
    seq_no: str = ""
    is_selection: bool = False
    is_allow_copy: bool = True
    read_only_logic: str = ""
    ref_list_name: Optional[str] = None
    ref_value_official_id: Optional[int] = None
    val_rule_id: Optional[int] = None
    fk_name: str = ""
    fk_type: str = "N"  # 'N' = None/Default create FK, 'D' = Do not create


@dataclass
class IndexSpec:
    name: str
    columns: list[str]
    is_unique: bool = True
    is_create_constraint: bool = True


@dataclass
class TableSpec:
    table_name: str
    name: str
    description: str
    columns: list[ColumnSpec] = field(default_factory=list)
    indexes: list[IndexSpec] = field(default_factory=list)

    @property
    def uu(self) -> str:
        return make_uuid(f"AD_Table:{self.table_name}")


def build_references() -> list[RefDef]:
    return [
        RefDef(
            name="ADW_VO_RoomType",
            description="Room or zone type in AdyaAI Virtual Office",
            items=[
                RefListItem("MANAGER_OFFICE", "Manager Office", "Marketing Manager executive room"),
                RefListItem("WORKSTATION_ZONE", "Workstation Zone", "Individual AI employee workstation zone"),
                RefListItem("MEETING_ROOM", "Meeting Room", "Collaborative meeting and escalation room"),
                RefListItem("LOUNGE", "Lounge", "Shared break or reception area"),
            ],
        ),
        RefDef(
            name="ADW_VO_DeskType",
            description="Workstation desk type in AdyaAI Virtual Office",
            items=[
                RefListItem("MANAGER", "Manager Desk", "Human Marketing Manager workstation"),
                RefListItem("SUPERVISOR", "Supervisor Desk", "AI Coordinator supervisor workstation"),
                RefListItem("SINGLE_AI", "Single AI Workstation", "Dedicated AI specialist workstation"),
                RefListItem("MEETING_TABLE", "Meeting Table", "Collaborative discussion table"),
            ],
        ),
        RefDef(
            name="ADW_AI_RoleType",
            description="Functional role classification for AdyaAI Marketing employees",
            items=[
                RefListItem("SUPERVISOR", "AI Marketing Coordinator", "Supervises workflow orchestration and reporting"),
                RefListItem("RECEIVER", "AI Email Receiver", "Monitors inbox and registers Customer PO intake"),
                RefListItem("READER", "AI PO Reader", "Extracts structured PO data and OCR with confidence"),
                RefListItem("VALIDATOR", "AI PO Validator", "Applies deterministic ERP & duplicate checks"),
                RefListItem("ANALYST", "AI Customer Analyst", "Matches customer, locations, and SKUs in iDempiere"),
                RefListItem("OPERATOR", "AI ERP Operator", "Submits approved Sales Orders via iDempiere REST API"),
                RefListItem("QC", "AI Quality Checker", "Verifies created ERP Sales Orders against POs"),
            ],
        ),
        RefDef(
            name="ADW_AI_EmployeeStatus",
            description="Real-time operational status of an AI employee",
            items=[
                RefListItem("AVAILABLE", "Available", "Ready to accept new tasks"),
                RefListItem("WORKING", "Working", "Actively executing a task step"),
                RefListItem("THINKING", "Thinking", "Analyzing context or planning execution"),
                RefListItem("WAITING_APPROVAL", "Waiting Approval", "Paused pending human decision"),
                RefListItem("COMPLETED", "Completed", "Most recent assigned task finished"),
                RefListItem("FAILED", "Failed", "Execution halted due to error"),
                RefListItem("OFFLINE", "Offline", "Agent service inactive or offline"),
            ],
        ),
        RefDef(
            name="ADW_AI_ModelProvider",
            description="AI inference runtime provider",
            items=[
                RefListItem("OLLAMA", "Local Ollama", "On-premise LLM runtime via Ollama"),
                RefListItem("OPENAI", "OpenAI Cloud", "Cloud reasoning/vision model via OpenAI API"),
            ],
        ),
        RefDef(
            name="ADW_AI_TaskType",
            description="Task execution type for AdyaAI workflow",
            items=[
                RefListItem("EMAIL_POLL", "Email Intake & Poll", "Check inbox and ingest PO attachments"),
                RefListItem("PO_EXTRACT", "PO Extraction & OCR", "Extract structured header and lines from PO"),
                RefListItem("CUSTOMER_MATCH", "Customer & SKU Matching", "Match raw PO customer/items with ERP masters"),
                RefListItem("PO_VALIDATE", "PO Rule Validation", "Run deterministic business rules"),
                RefListItem("HUMAN_REVIEW", "Human Review Gate", "Wait for Marketing review & approval"),
                RefListItem("ERP_CREATE_SO", "ERP Sales Order Creation", "Submit Sales Order through iDempiere REST API"),
                RefListItem("QC_VERIFY", "ERP Quality Verification", "Verify created C_Order against source PO"),
                RefListItem("AD_HOC_CHAT", "Interactive Chat Task", "Direct user inquiry handled by AI employee"),
            ],
        ),
        RefDef(
            name="ADW_AI_WorkflowStep",
            description="8-stage Customer PO automation workflow step",
            items=[
                RefListItem("EMAIL_RECEIVED", "Step 1: Email Received", "Incoming PO email detected and attachments secured"),
                RefListItem("DOC_PROCESSING", "Step 2: Document Processing", "PO document extracted into structured JSON"),
                RefListItem("CUSTOMER_MATCHING", "Step 3: Customer Matching", "Matched customer and part numbers with iDempiere"),
                RefListItem("DATA_VALIDATION", "Step 4: Data Validation", "Deterministic business rules evaluated"),
                RefListItem("HUMAN_REVIEW", "Step 5: Human Review", "Reviewed and approved by Marketing user"),
                RefListItem("ERP_PROCESSING", "Step 6: ERP Processing", "Sales Order created via iDempiere REST API"),
                RefListItem("QUALITY_CHECK", "Step 7: Quality Check", "Post-creation Sales Order verification"),
                RefListItem("COMPLETION", "Step 8: Completion", "Audit trail and metrics finalized"),
            ],
        ),
        RefDef(
            name="ADW_AI_TaskStatus",
            description="Lifecycle status of ADW_AI_Task",
            items=[
                RefListItem("QUEUED", "Queued", "Task created and waiting in queue"),
                RefListItem("ASSIGNED", "Assigned", "Assigned to target AI employee"),
                RefListItem("WORKING", "Working", "Actively executing"),
                RefListItem("THINKING", "Thinking", "Reasoning / awaiting model response"),
                RefListItem("WAITING_APPROVAL", "Waiting Approval", "Blocked pending human approval"),
                RefListItem("COMPLETED", "Completed", "Completed successfully"),
                RefListItem("FAILED", "Failed", "Failed with error"),
                RefListItem("CANCELLED", "Cancelled", "Cancelled by user or coordinator"),
            ],
        ),
    ]


def standard_columns(table_name: str, pk_desc: str) -> list[ColumnSpec]:
    pk_col = f"{table_name}_ID"
    uu_col = f"{table_name}_UU"
    return [
        ColumnSpec(
            column_name=pk_col,
            name=table_name.replace("_", " "),
            ad_reference_id=REF_ID,
            field_length=22,
            description=pk_desc,
            is_key=True,
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
        ),
        ColumnSpec(
            column_name=uu_col,
            name=f"{table_name.replace('_', ' ')} UU",
            ad_reference_id=REF_UUID,
            field_length=36,
            description=f"Universal UUID for {table_name}",
            is_mandatory=False,
            is_updateable=False,
            is_allow_copy=False,
        ),
        ColumnSpec(
            column_name="AD_Client_ID",
            name="Tenant",
            ad_reference_id=REF_TABLE_DIRECT,
            field_length=10,
            description="Tenant for this installation.",
            default_value="@#AD_Client_ID@",
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
            read_only_logic="1=1",
            val_rule_id=VAL_RULE_CLIENT_TRX,
            fk_type="D",
        ),
        ColumnSpec(
            column_name="AD_Org_ID",
            name="Organization",
            ad_reference_id=REF_TABLE_DIRECT,
            field_length=10,
            description="Organizational entity within tenant",
            default_value="@#AD_Org_ID@",
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
            val_rule_id=VAL_RULE_ORG_SECURITY,
            fk_type="D",
        ),
        ColumnSpec(
            column_name="IsActive",
            name="Active",
            ad_reference_id=REF_YES_NO,
            field_length=1,
            description="The record is active in the system",
            default_value="Y",
            is_mandatory=True,
            is_updateable=True,
            is_allow_copy=True,
        ),
        ColumnSpec(
            column_name="Created",
            name="Created",
            ad_reference_id=REF_DATE_TIME,
            field_length=7,
            description="Date this record was created",
            default_value="",
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
        ),
        ColumnSpec(
            column_name="CreatedBy",
            name="Created By",
            ad_reference_id=REF_SEARCH,
            ref_value_official_id=REF_TABLE_AD_USER,
            field_length=10,
            description="User who created this record",
            default_value="",
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
            fk_type="D",
        ),
        ColumnSpec(
            column_name="Updated",
            name="Updated",
            ad_reference_id=REF_DATE_TIME,
            field_length=7,
            description="Date this record was updated",
            default_value="",
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
        ),
        ColumnSpec(
            column_name="UpdatedBy",
            name="Updated By",
            ad_reference_id=REF_SEARCH,
            ref_value_official_id=REF_TABLE_AD_USER,
            field_length=10,
            description="User who updated this record",
            default_value="",
            is_mandatory=True,
            is_updateable=False,
            is_allow_copy=False,
            fk_type="D",
        ),
    ]


def build_wave1_tables() -> list[TableSpec]:
    return [
        TableSpec(
            table_name="ADW_VO_Room",
            name="AdyaAI Virtual Office Room",
            description="9 Virtual Office zones, signage, and 3D floor coordinates",
            columns=standard_columns("ADW_VO_Room", "Primary key for ADW_VO_Room")
            + [
                ColumnSpec("Room_Code", "Room Code", REF_STRING, 40, "Unique room or zone code", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 120, "Display name of virtual office room", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Room_Type", "Room Type", REF_LIST, 30, "Type of room or zone", default_value="WORKSTATION_ZONE", is_mandatory=True, ref_list_name="ADW_VO_RoomType", is_selection=True),
                ColumnSpec("Department_Code", "Department Code", REF_STRING, 30, "Department badge code", default_value="MKT"),
                ColumnSpec("Signage_Text", "Signage Text", REF_STRING, 80, "3D overhead wall or zone sign text"),
                ColumnSpec("Pos_X", "Position X", REF_NUMBER, 22, "3D scene X center coordinate", default_value="0", is_mandatory=True),
                ColumnSpec("Pos_Y", "Position Y", REF_NUMBER, 22, "3D scene Y elevation coordinate", default_value="0", is_mandatory=True),
                ColumnSpec("Pos_Z", "Position Z", REF_NUMBER, 22, "3D scene Z center coordinate", default_value="0", is_mandatory=True),
                ColumnSpec("Width", "Width", REF_NUMBER, 22, "Room footprint width in meters", default_value="4", is_mandatory=True),
                ColumnSpec("Depth", "Depth", REF_NUMBER, 22, "Room footprint depth in meters", default_value="4", is_mandatory=True),
                ColumnSpec("Floor_Style", "Floor Style", REF_STRING, 40, "Wooden/glass floor preset", default_value="OAK_WOOD"),
            ],
            indexes=[
                IndexSpec("ADW_VO_Room_UU_idx", ["ADW_VO_Room_UU"]),
                IndexSpec("ADW_VO_Room_Code_idx", ["AD_Client_ID", "Room_Code"]),
            ],
        ),
        TableSpec(
            table_name="ADW_VO_Desk",
            name="AdyaAI Virtual Office Desk",
            description="Individual AI employee workstation desks and spatial transform",
            columns=standard_columns("ADW_VO_Desk", "Primary key for ADW_VO_Desk")
            + [
                ColumnSpec("ADW_VO_Room_ID", "Virtual Office Room", REF_TABLE_DIRECT, 10, "Parent Virtual Office room", is_mandatory=True, fk_name="ADWVORoom_ADWVODesk", fk_type="N"),
                ColumnSpec("Desk_Code", "Desk Code", REF_STRING, 40, "Unique workstation code", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 120, "Workstation display label", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Signage_Text", "Signage Text", REF_STRING, 80, "Desk nameplate signage"),
                ColumnSpec("Desk_Type", "Desk Type", REF_LIST, 30, "Workstation desk classification", default_value="SINGLE_AI", ref_list_name="ADW_VO_DeskType"),
                ColumnSpec("Pos_X", "Position X", REF_NUMBER, 22, "3D desk X coordinate", default_value="0", is_mandatory=True),
                ColumnSpec("Pos_Y", "Position Y", REF_NUMBER, 22, "3D desk Y elevation", default_value="0", is_mandatory=True),
                ColumnSpec("Pos_Z", "Position Z", REF_NUMBER, 22, "3D desk Z coordinate", default_value="0", is_mandatory=True),
                ColumnSpec("Rotation_Y", "Rotation Y", REF_NUMBER, 22, "Desk facing angle on Y axis", default_value="0", is_mandatory=True),
            ],
            indexes=[
                IndexSpec("ADW_VO_Desk_UU_idx", ["ADW_VO_Desk_UU"]),
                IndexSpec("ADW_VO_Desk_Code_idx", ["AD_Client_ID", "Desk_Code"]),
            ],
        ),
        TableSpec(
            table_name="ADW_VO_Avatar",
            name="AdyaAI Virtual Office Avatar",
            description="3D avatar appearance presets and animation bindings",
            columns=standard_columns("ADW_VO_Avatar", "Primary key for ADW_VO_Avatar")
            + [
                ColumnSpec("Avatar_Code", "Avatar Code", REF_STRING, 40, "Unique avatar preset key", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 80, "Avatar preset name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Model_Preset", "Model Preset", REF_STRING, 40, "Three.js or GLTF avatar model preset", default_value="STYLIZED_BOT"),
                ColumnSpec("Primary_Color", "Primary Color", REF_STRING, 20, "Primary theme hex color", default_value="#4F46E5"),
                ColumnSpec("Accent_Color", "Accent Color", REF_STRING, 20, "Secondary accent hex color", default_value="#06B6D4"),
                ColumnSpec("Accessory_JSON", "Accessory JSON", REF_TEXT_LONG, 0, "JSON visual props for avatar"),
                ColumnSpec("Idle_Anim", "Idle Animation", REF_STRING, 40, "Animation state when idle/available", default_value="IDLE_BREATHE"),
                ColumnSpec("Working_Anim", "Working Animation", REF_STRING, 40, "Animation state while executing tasks", default_value="TYPING_FAST"),
                ColumnSpec("Avatar_Image_URL", "Avatar Image URL", REF_URL, 255, "Optional 2D portrait thumbnail URL"),
            ],
            indexes=[
                IndexSpec("ADW_VO_Avatar_UU_idx", ["ADW_VO_Avatar_UU"]),
                IndexSpec("ADW_VO_Avatar_Code_idx", ["AD_Client_ID", "Avatar_Code"]),
            ],
        ),
        TableSpec(
            table_name="ADW_AI_Employee",
            name="AdyaAI Employee",
            description="AI employee roster, workstation link, live status, and model routing",
            columns=standard_columns("ADW_AI_Employee", "Primary key for ADW_AI_Employee")
            + [
                ColumnSpec("Value", "Search Key", REF_STRING, 40, "Immutable AI employee code", is_mandatory=True, is_selection=True),
                ColumnSpec("Name", "Name", REF_STRING, 100, "AI employee display name", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Job_Title", "Job Title", REF_STRING, 120, "Official job title shown in profile panel", is_mandatory=True),
                ColumnSpec("Role_Type", "Role Type", REF_LIST, 30, "Operational agent role type", is_mandatory=True, ref_list_name="ADW_AI_RoleType", is_selection=True),
                ColumnSpec("Department", "Department", REF_STRING, 60, "Department name", default_value="Marketing", is_mandatory=True),
                ColumnSpec("Description", "Description", REF_TEXT_LONG, 0, "Detailed job description and responsibilities"),
                ColumnSpec("ADW_VO_Desk_ID", "Virtual Office Desk", REF_TABLE_DIRECT, 10, "Assigned workstation desk", fk_name="ADWVODesk_ADWAIEmployee", fk_type="N"),
                ColumnSpec("ADW_VO_Avatar_ID", "Virtual Office Avatar", REF_TABLE_DIRECT, 10, "Assigned 3D avatar preset", fk_name="ADWVOAvatar_ADWAIEmployee", fk_type="N"),
                ColumnSpec("Supervisor_ID", "Supervisor", REF_INTEGER, 10, "Supervisor AI Employee ID (ADW_AI_Employee_ID)"),
                ColumnSpec("Current_Status", "Current Status", REF_LIST, 30, "Real-time AI employee operational status", default_value="OFFLINE", is_mandatory=True, ref_list_name="ADW_AI_EmployeeStatus", is_selection=True),
                ColumnSpec("Current_Task_ID", "Current Task ID", REF_INTEGER, 10, "Currently executing ADW_AI_Task_ID"),
                ColumnSpec("Model_Provider", "Model Provider", REF_LIST, 20, "Primary LLM runtime provider", default_value="OLLAMA", is_mandatory=True, ref_list_name="ADW_AI_ModelProvider"),
                ColumnSpec("Model_Name", "Model Name", REF_STRING, 80, "Primary model identifier", default_value="qwen3.5:4b", is_mandatory=True),
                ColumnSpec("Fallback_Provider", "Fallback Provider", REF_LIST, 20, "Optional fallback LLM runtime provider", ref_list_name="ADW_AI_ModelProvider"),
                ColumnSpec("Fallback_Model", "Fallback Model", REF_STRING, 80, "Optional fallback model identifier"),
                ColumnSpec("Temperature", "Temperature", REF_NUMBER, 22, "Sampling temperature", default_value="0.10", is_mandatory=True),
                ColumnSpec("Max_Tokens", "Max Tokens", REF_INTEGER, 10, "Maximum output tokens per response", default_value="2048", is_mandatory=True),
                ColumnSpec("Last_Active_At", "Last Active At", REF_DATE_TIME, 7, "Timestamp of last real task or heartbeat"),
            ],
            indexes=[
                IndexSpec("ADW_AI_Employee_UU_idx", ["ADW_AI_Employee_UU"]),
                IndexSpec("ADW_AI_Employee_Value_idx", ["AD_Client_ID", "Value"]),
            ],
        ),
        TableSpec(
            table_name="ADW_AI_Task",
            name="AdyaAI Orchestration Task",
            description="AI task queue with dependencies, workflow stage, and idempotency",
            columns=standard_columns("ADW_AI_Task", "Primary key for ADW_AI_Task")
            + [
                ColumnSpec("DocumentNo", "Document No", REF_STRING, 40, "Sequential task reference number", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Title", "Title", REF_STRING, 200, "Short task summary", is_mandatory=True, is_identifier=True, seq_no="2", is_selection=True),
                ColumnSpec("Description", "Description", REF_TEXT_LONG, 0, "Detailed task instruction or payload context"),
                ColumnSpec("Task_Type", "Task Type", REF_LIST, 40, "Functional task category", is_mandatory=True, ref_list_name="ADW_AI_TaskType", is_selection=True),
                ColumnSpec("Workflow_Step", "Workflow Step", REF_LIST, 30, "8-step Customer PO workflow stage", ref_list_name="ADW_AI_WorkflowStep"),
                ColumnSpec("Priority", "Priority", REF_INTEGER, 10, "Execution priority (10 highest, 50 normal, 90 low)", default_value="50", is_mandatory=True),
                ColumnSpec("Status", "Status", REF_LIST, 30, "Current task lifecycle status", default_value="QUEUED", is_mandatory=True, ref_list_name="ADW_AI_TaskStatus", is_selection=True),
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "Assigned AI employee", is_mandatory=True, fk_name="ADWAIEmployee_ADWAITask", fk_type="N"),
                ColumnSpec("Parent_Task_ID", "Parent Task ID", REF_INTEGER, 10, "Parent coordinator ADW_AI_Task_ID"),
                ColumnSpec("Depends_On_Task_ID", "Depends On Task ID", REF_INTEGER, 10, "Upstream prerequisite ADW_AI_Task_ID"),
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO ID", REF_INTEGER, 10, "Linked ADW_CustomerPO_ID (Wave 2)"),
                ColumnSpec("Requested_By_User_ID", "Requested By User", REF_TABLE, 10, "Human user triggering manual task", ref_value_official_id=REF_TABLE_AD_USER, fk_name="ReqUser_ADWAITask", fk_type="N"),
                ColumnSpec("Idempotency_Key", "Idempotency Key", REF_STRING, 120, "Unique deduplication key for task execution", is_mandatory=True),
                ColumnSpec("Started_At", "Started At", REF_DATE_TIME, 7, "Execution start timestamp"),
                ColumnSpec("Completed_At", "Completed At", REF_DATE_TIME, 7, "Execution completion timestamp"),
                ColumnSpec("Duration_Ms", "Duration (ms)", REF_INTEGER, 22, "Elapsed execution duration in milliseconds", default_value="0"),
                ColumnSpec("Error_Message", "Error Message", REF_TEXT_LONG, 0, "Diagnostic error message when failed"),
                ColumnSpec("Result_JSON", "Result JSON", REF_TEXT_LONG, 0, "Structured task result JSON"),
            ],
            indexes=[
                IndexSpec("ADW_AI_Task_UU_idx", ["ADW_AI_Task_UU"]),
                IndexSpec("ADW_AI_Task_DocNo_idx", ["AD_Client_ID", "DocumentNo"]),
                IndexSpec("ADW_AI_Task_Idem_idx", ["AD_Client_ID", "Idempotency_Key"]),
            ],
        ),
        TableSpec(
            table_name="ADW_AI_ActionHist",
            name="AdyaAI Action History",
            description="Immutable timeline of AI employee status transitions and actions",
            columns=standard_columns("ADW_AI_ActionHist", "Primary key for ADW_AI_ActionHist")
            + [
                ColumnSpec("ADW_AI_Employee_ID", "AI Employee", REF_TABLE_DIRECT, 10, "AI employee emitting the status event", is_mandatory=True, fk_name="ADWAIEmployee_ADWActionHist", fk_type="N"),
                ColumnSpec("ADW_AI_Task_ID", "AI Task", REF_TABLE_DIRECT, 10, "Associated orchestration task", fk_name="ADWAITask_ADWActionHist", fk_type="N"),
                ColumnSpec("ADW_CustomerPO_ID", "Customer PO ID", REF_INTEGER, 10, "Linked ADW_CustomerPO_ID (Wave 2)"),
                ColumnSpec("From_Status", "From Status", REF_STRING, 30, "Previous operational status"),
                ColumnSpec("To_Status", "To Status", REF_STRING, 30, "New operational status", is_mandatory=True),
                ColumnSpec("Action_Code", "Action Code", REF_STRING, 60, "Action event code (TASK_STARTED, TOOL_CALLED, etc.)", is_mandatory=True, is_identifier=True, seq_no="1", is_selection=True),
                ColumnSpec("Tool_Name", "Tool Name", REF_STRING, 80, "Invoked tool identifier if applicable"),
                ColumnSpec("Summary_Text", "Summary Text", REF_TEXT_LONG, 0, "Human-readable action summary"),
                ColumnSpec("Duration_Ms", "Duration (ms)", REF_INTEGER, 22, "Elapsed step duration in milliseconds", default_value="0"),
                ColumnSpec("Is_Success", "Success", REF_YES_NO, 1, "Whether action succeeded", default_value="Y", is_mandatory=True),
                ColumnSpec("Metadata_JSON", "Metadata JSON", REF_TEXT_LONG, 0, "Structured event context JSON"),
            ],
            indexes=[
                IndexSpec("ADW_AI_ActionHist_UU_idx", ["ADW_AI_ActionHist_UU"]),
            ],
        ),
    ]


def append_reference_xml(root: ET.Element, ref: RefDef) -> None:
    el = sub(root, "AD_Reference", type="table")
    sub(el, "AD_Client_ID", "0")
    sub(el, "AD_Org_ID", "0")
    sub(el, "Name", ref.name)
    sub(el, "Description", ref.description)
    sub(el, "Help", "")
    sub(el, "ValidationType", "L")
    sub(el, "IsActive", "Y")
    sub(el, "VFormat", "")
    sub(el, "EntityType", "U")
    sub(el, "IsOrderByValue", "N")
    sub(el, "AD_Reference_UU", ref.uu)
    set_ref_id(el, "AD_Element_ID", None, None)
    sub(el, "ShowInactive", "N")

    for item in ref.items:
        li = sub(el, "AD_Ref_List", type="table")
        sub(li, "AD_Client_ID", "0")
        sub(li, "AD_Org_ID", "0")
        sub(li, "Name", item.name)
        sub(li, "Description", item.description)
        set_ref_uuid(li, "AD_Reference_ID", "AD_Reference", ref.uu)
        sub(li, "ValidFrom", "")
        sub(li, "ValidTo", "")
        sub(li, "Value", item.value)
        sub(li, "IsActive", "Y")
        sub(li, "EntityType", "U")
        sub(li, "AD_Ref_List_UU", make_uuid(f"AD_Ref_List:{ref.name}:{item.value}"))


def append_element_xml(table_el: ET.Element, col: ColumnSpec) -> str:
    elem_uu = make_uuid(f"AD_Element:{col.column_name.lower()}")
    el = sub(table_el, "AD_Element", type="table")
    sub(el, "AD_Client_ID", "0")
    sub(el, "AD_Org_ID", "0")
    sub(el, "IsActive", "Y")
    sub(el, "ColumnName", col.column_name)
    sub(el, "Name", col.name)
    sub(el, "Description", col.description)
    sub(el, "Help", "")
    sub(el, "PrintName", col.name)
    sub(el, "PO_Description", "")
    sub(el, "PO_Help", "")
    sub(el, "PO_Name", "")
    sub(el, "PO_PrintName", "")
    sub(el, "EntityType", "U")
    sub(el, "AD_Element_UU", elem_uu)
    sub(el, "Placeholder", "")
    return elem_uu


def append_column_xml(
    table_el: ET.Element,
    tbl: TableSpec,
    col: ColumnSpec,
    ref_map: dict[str, RefDef],
    created_elements: dict[str, str],
) -> str:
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
    if lower_col in EXISTING_ELEMENTS:
        set_ref_id(c, "AD_Element_ID", "AD_Element", EXISTING_ELEMENTS[lower_col][0])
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


def append_index_xml(
    table_el: ET.Element,
    tbl: TableSpec,
    idx: IndexSpec,
    col_uuid_map: dict[str, str],
) -> None:
    idx_uu = make_uuid(f"AD_TableIndex:{tbl.table_name}:{idx.name}")
    ti = sub(table_el, "AD_TableIndex", type="table")
    sub(ti, "AD_Client_ID", "0")
    sub(ti, "AD_Org_ID", "0")
    sub(ti, "AD_TableIndex_UU", idx_uu)
    sub(ti, "Description", f"Unique constraint index for {tbl.table_name}")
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


def build_packout_xml() -> str:
    refs = build_references()
    ref_map = {r.name: r for r in refs}
    tables = build_wave1_tables()

    root = ET.Element(
        "idempiere",
        {
            "Name": PACKAGE_NAME,
            "Version": PACKAGE_VERSION,
            "CompVer": "13",
            "DataBase": "PostgreSQL",
            "idempiereVersion": "13",
            "DataBaseVersion": "",
            "Description": "AdyaAI Marketing Office Wave 1 Core Virtual Office and AI Workforce Tables",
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

    # 1. Emit custom List References first
    for ref in refs:
        append_reference_xml(root, ref)

    # 2. Emit Wave 1 Tables in strict FK dependency order
    created_elements: dict[str, str] = {}

    for tbl in tables:
        t_el = sub(root, "AD_Table", type="table")
        sub(t_el, "AD_Client_ID", "0")
        sub(t_el, "AD_Org_ID", "0")
        sub(t_el, "Name", tbl.name)
        sub(t_el, "Description", tbl.description)
        sub(t_el, "Help", "Generated 2Pack definition for AdyaAI Marketing Office Wave 1")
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

        # Emit new AD_Elements once before columns that depend on them
        for col in tbl.columns:
            lower_col = col.column_name.lower()
            if lower_col not in EXISTING_ELEMENTS and lower_col not in created_elements:
                created_elements[lower_col] = append_element_xml(t_el, col)

        col_uuid_map: dict[str, str] = {}
        for col in tbl.columns:
            col_uuid_map[col.column_name] = append_column_xml(t_el, tbl, col, ref_map, created_elements)

        for idx in tbl.indexes:
            append_index_xml(t_el, tbl, idx, col_uuid_map)

    raw_bytes = ET.tostring(root, encoding="utf-8")
    pretty = minidom.parseString(raw_bytes).toprettyxml(indent="    ", encoding="UTF-8")
    return pretty.decode("utf-8")


def main() -> None:
    base_dir = Path(__file__).resolve().parent
    dict_dir = base_dir / PACKAGE_NAME / "dict"
    dict_dir.mkdir(parents=True, exist_ok=True)

    packout_path = dict_dir / "PackOut.xml"
    xml_content = build_packout_xml()
    packout_path.write_text(xml_content, encoding="utf-8")

    zip_path = base_dir / f"{PACKAGE_NAME}_{PACKAGE_VERSION}.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(packout_path, arcname=f"{PACKAGE_NAME}/dict/PackOut.xml")

    print(f"Generated PackOut.xml: {packout_path}")
    print(f"Generated 2Pack ZIP : {zip_path} ({zip_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()

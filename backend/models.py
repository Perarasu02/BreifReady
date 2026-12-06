"""Data access layer for projects, request versions, AI analyses, and editable briefs."""

import json
from datetime import datetime, timezone
from typing import Any

from db import get_connection


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _loads(value: str | None, default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return default


def create_project(
    title: str,
    client_name: str = "",
    db_path: str | None = None,
) -> dict[str, Any]:
    """Create a new project record and an empty brief."""
    now = _utc_now()
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO projects (title, client_name, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (title, client_name, now, now),
        )
        project_id = cur.lastrowid
        conn.execute(
            """
            INSERT INTO briefs (project_id, updated_at)
            VALUES (?, ?)
            """,
            (project_id, now),
        )
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return dict(row)


def list_projects(db_path: str | None = None) -> list[dict[str, Any]]:
    """Return all projects ordered by most recently updated."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT p.*,
                   (SELECT COUNT(*) FROM request_versions rv WHERE rv.project_id = p.id) AS version_count,
                   (SELECT a.analysis_mode FROM analyses a WHERE a.project_id = p.id ORDER BY a.id DESC LIMIT 1) AS latest_analysis_mode
            FROM projects p
            ORDER BY p.updated_at DESC, p.id DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def get_project_bundle(project_id: int, db_path: str | None = None) -> dict[str, Any] | None:
    """Fetch project metadata, request history, latest analysis, and editable brief."""
    with get_connection(db_path) as conn:
        proj_row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj_row:
            return None

        versions = conn.execute(
            "SELECT * FROM request_versions WHERE project_id = ? ORDER BY version_number ASC",
            (project_id,),
        ).fetchall()

        parsed_versions = []
        for v in versions:
            item = dict(v)
            item["pii_warnings"] = _loads(item.pop("pii_warnings_json", "[]"), [])
            parsed_versions.append(item)

        latest_analysis_row = conn.execute(
            "SELECT * FROM analyses WHERE project_id = ? ORDER BY id DESC LIMIT 1",
            (project_id,),
        ).fetchone()

        latest_analysis = None
        if latest_analysis_row:
            latest_analysis = {
                "id": latest_analysis_row["id"],
                "request_version_id": latest_analysis_row["request_version_id"],
                "analysis_mode": latest_analysis_row["analysis_mode"],
                "provider": latest_analysis_row["provider"],
                "created_at": latest_analysis_row["created_at"],
            }

        brief_row = conn.execute(
            "SELECT * FROM briefs WHERE project_id = ?",
            (project_id,),
        ).fetchone()

        brief = None
        if brief_row:
            brief = {
                "id": brief_row["id"],
                "project_id": brief_row["project_id"],
                "objectives": brief_row["objectives"],
                "confirmed": _loads(brief_row["confirmed_json"], []),
                "unclear": _loads(brief_row["unclear_json"], []),
                "missing": _loads(brief_row["missing_json"], []),
                "reality_checks": _loads(brief_row["reality_checks_json"], {}),
                "hidden_requirements": _loads(brief_row["hidden_requirements_json"], []),
                "intention_gaps": _loads(brief_row["intention_gaps_json"], []),
                "contradictions": _loads(brief_row["contradictions_json"], []),
                "impact_simulations": _loads(brief_row["impact_simulations_json"], []),
                "prioritized_questions": _loads(brief_row["prioritized_questions_json"], []),
                "deliverables": _loads(brief_row["deliverables_json"], []),
                "user_notes": brief_row["user_notes"],
                "updated_at": brief_row["updated_at"],
            }

        return {
            "project": dict(proj_row),
            "request_versions": parsed_versions,
            "latest_analysis": latest_analysis,
            "brief": brief,
        }


def delete_project(project_id: int, db_path: str | None = None) -> bool:
    """Delete a project and all cascaded versions, analyses, and briefs."""
    with get_connection(db_path) as conn:
        cur = conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        return cur.rowcount > 0


def add_request_version(
    project_id: int,
    raw_text: str,
    source_channel: str = "paste",
    pii_warnings: list[dict[str, Any]] | None = None,
    db_path: str | None = None,
) -> dict[str, Any]:
    """Store a new client request version (initial or follow-up update)."""
    now = _utc_now()
    warnings_json = json.dumps(pii_warnings or [])
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM request_versions WHERE project_id = ?",
            (project_id,),
        ).fetchone()
        next_ver = int(row["max_ver"]) + 1
        cur = conn.execute(
            """
            INSERT INTO request_versions (project_id, version_number, raw_text, source_channel, pii_warnings_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (project_id, next_ver, raw_text, source_channel, warnings_json, now),
        )
        conn.execute("UPDATE projects SET updated_at = ? WHERE id = ?", (now, project_id))
        saved = conn.execute(
            "SELECT * FROM request_versions WHERE id = ?",
            (cur.lastrowid,),
        ).fetchone()
        result = dict(saved)
        result["pii_warnings"] = _loads(result.pop("pii_warnings_json", "[]"), [])
        return result


def save_analysis_and_brief(
    project_id: int,
    request_version_id: int,
    analysis_mode: str,
    provider: str,
    structured_result: dict[str, Any],
    db_path: str | None = None,
) -> dict[str, Any]:
    """Persist AI analysis record and update the editable brief snapshot."""
    now = _utc_now()
    with get_connection(db_path) as conn:
        existing_row = conn.execute(
            "SELECT * FROM briefs WHERE project_id = ?",
            (project_id,),
        ).fetchone()
        existing = dict(existing_row) if existing_row else {}

        def load_existing(field: str) -> list[dict[str, Any]]:
            return _loads(existing.get(field, "[]"), []) or []

        def preserve_item_state(
            incoming: list[dict[str, Any]],
            previous: list[dict[str, Any]],
            identity_fields: tuple[str, ...],
            preserved_fields: tuple[str, ...],
        ) -> list[dict[str, Any]]:
            previous_by_identity: dict[str, dict[str, Any]] = {}
            for item in previous:
                for field in identity_fields:
                    value = str(item.get(field) or "").strip().casefold()
                    if value:
                        previous_by_identity.setdefault(f"{field}:{value}", item)
            merged = []
            for item in incoming:
                updated = dict(item)
                match = None
                for field in identity_fields:
                    value = str(item.get(field) or "").strip().casefold()
                    if value and f"{field}:{value}" in previous_by_identity:
                        match = previous_by_identity[f"{field}:{value}"]
                        break
                if match:
                    for field in preserved_fields:
                        if field in match:
                            updated[field] = match[field]
                merged.append(updated)
            return merged

        previous_hidden = load_existing("hidden_requirements_json")
        hidden = preserve_item_state(
            structured_result.get("hidden_requirements", []),
            previous_hidden,
            ("title",),
            ("status", "title", "description", "suggested_question"),
        )
        present_hidden = {str(item.get("id", "")) for item in hidden}
        hidden.extend(
            item for item in previous_hidden
            if str(item.get("id", "")).startswith("hid-user-")
            and str(item.get("id", "")) not in present_hidden
        )
        previous_conflicts = load_existing("contradictions_json")
        conflicts = preserve_item_state(
            structured_result.get("contradictions", []),
            previous_conflicts,
            ("title",),
            ("resolution_status", "resolution_note"),
        )
        present_conflicts = {str(item.get("id", "")) for item in conflicts}
        conflicts.extend(
            item for item in previous_conflicts
            if str(item.get("id", "")).startswith("con-user-")
            and str(item.get("id", "")) not in present_conflicts
        )
        previous_questions = load_existing("prioritized_questions_json")
        questions = preserve_item_state(
            structured_result.get("prioritized_questions", []),
            previous_questions,
            ("question",),
            ("answered", "client_answer"),
        )
        present_questions = {str(item.get("question", "")).strip().casefold() for item in questions}
        questions.extend(
            item for item in previous_questions
            if str(item.get("id", "")).startswith("q-user-")
            and str(item.get("question", "")).strip().casefold() not in present_questions
        )
        previous_deliverables = load_existing("deliverables_json")
        deliverables = preserve_item_state(
            structured_result.get("deliverables", []),
            previous_deliverables,
            ("title",),
            ("status", "completed"),
        )
        present_deliverables = {str(item.get("title", "")).strip().casefold() for item in deliverables}
        deliverables.extend(
            item for item in previous_deliverables
            if str(item.get("id", "")).startswith("del-user-")
            and str(item.get("title", "")).strip().casefold() not in present_deliverables
        )
        previous_simulations = load_existing("impact_simulations_json")
        simulations = list(previous_simulations)
        known_simulation_ids = {str(item.get("id")) for item in simulations if item.get("id")}
        for item in structured_result.get("impact_simulations", []):
            if not item.get("id") or str(item["id"]) not in known_simulation_ids:
                simulations.append(item)
                if item.get("id"):
                    known_simulation_ids.add(str(item["id"]))

        conn.execute(
            """
            INSERT INTO analyses (project_id, request_version_id, analysis_mode, provider, raw_result_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                request_version_id,
                analysis_mode,
                provider,
                json.dumps(structured_result),
                now,
            ),
        )
        conn.execute(
            """
            UPDATE briefs
            SET objectives = ?,
                confirmed_json = ?,
                unclear_json = ?,
                missing_json = ?,
                reality_checks_json = ?,
                hidden_requirements_json = ?,
                intention_gaps_json = ?,
                contradictions_json = ?,
                impact_simulations_json = ?,
                prioritized_questions_json = ?,
                deliverables_json = ?,
                updated_at = ?
            WHERE project_id = ?
            """,
            (
                structured_result.get("objectives", ""),
                json.dumps(structured_result.get("confirmed", [])),
                json.dumps(structured_result.get("unclear", [])),
                json.dumps(structured_result.get("missing", [])),
                json.dumps(structured_result.get("reality_checks", {})),
                json.dumps(hidden),
                json.dumps(structured_result.get("intention_gaps", [])),
                json.dumps(conflicts),
                json.dumps(simulations),
                json.dumps(questions),
                json.dumps(deliverables),
                now,
                project_id,
            ),
        )
        conn.execute("UPDATE projects SET updated_at = ? WHERE id = ?", (now, project_id))

    return get_project_bundle(project_id, db_path=db_path)  # type: ignore[return-value]


def update_brief_fields(
    project_id: int,
    updates: dict[str, Any],
    db_path: str | None = None,
) -> dict[str, Any] | None:
    """Update editable fields in an existing project brief."""
    field_map = {
        "objectives": ("objectives", False),
        "user_notes": ("user_notes", False),
        "confirmed": ("confirmed_json", True),
        "unclear": ("unclear_json", True),
        "missing": ("missing_json", True),
        "reality_checks": ("reality_checks_json", True),
        "hidden_requirements": ("hidden_requirements_json", True),
        "intention_gaps": ("intention_gaps_json", True),
        "contradictions": ("contradictions_json", True),
        "impact_simulations": ("impact_simulations_json", True),
        "prioritized_questions": ("prioritized_questions_json", True),
        "deliverables": ("deliverables_json", True),
    }

    set_clauses = []
    params: list[Any] = []
    for key, (col_name, is_json) in field_map.items():
        if key in updates:
            set_clauses.append(f"{col_name} = ?")
            params.append(json.dumps(updates[key]) if is_json else str(updates[key]))

    if not set_clauses:
        return get_project_bundle(project_id, db_path=db_path)

    now = _utc_now()
    set_clauses.append("updated_at = ?")
    params.append(now)
    params.append(project_id)

    with get_connection(db_path) as conn:
        cur = conn.execute(
            f"UPDATE briefs SET {', '.join(set_clauses)} WHERE project_id = ?",
            params,
        )
        if cur.rowcount == 0:
            return None
        conn.execute("UPDATE projects SET updated_at = ? WHERE id = ?", (now, project_id))

    return get_project_bundle(project_id, db_path=db_path)

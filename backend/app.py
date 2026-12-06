"""Flask REST API entrypoint for BriefReady."""

from flask import Flask, jsonify, request
from flask_cors import CORS

from ai_engine import analyze_client_request, simulate_requirement_impact
from config import Config
from db import init_db
from models import (
    add_request_version,
    create_project,
    delete_project,
    get_project_bundle,
    list_projects,
    save_analysis_and_brief,
    update_brief_fields,
)
from samples import SAMPLE_SCENARIOS
from security import (
    ValidationError,
    check_prompt_injection,
    detect_pii,
    redact_pii,
    sanitize_text,
)


def create_app(db_path: str | None = None) -> Flask:
    """Application factory for BriefReady backend."""
    app = Flask(__name__)
    CORS(app, origins=Config.CORS_ORIGINS)

    target_db = db_path or Config.DB_PATH
    init_db(target_db)

    @app.get("/api/health")
    def health():
        active_provider = Config.active_llm_provider()
        return jsonify(
            {
                "status": "ok",
                "service": "BriefReady API",
                "llm_configured": active_provider != "demo",
                "active_provider": active_provider,
                "privacy_notice": (
                    "External LLM API is active: avoid submitting sensitive personal details."
                    if active_provider != "demo"
                    else "Running in local heuristic demo mode (no external LLM key set)."
                ),
            }
        )

    @app.get("/api/samples")
    def get_samples():
        return jsonify({"samples": SAMPLE_SCENARIOS})

    @app.post("/api/pii-check")
    def pii_check():
        data = request.get_json(silent=True) or {}
        try:
            text = sanitize_text(data.get("text", ""), allow_empty=True)
        except ValidationError as exc:
            return jsonify({"error": str(exc)}), 400
        warnings = detect_pii(text)
        return jsonify(
            {
                "has_pii": len(warnings) > 0,
                "warnings": warnings,
                "redacted_preview": redact_pii(text) if warnings else text,
            }
        )

    @app.get("/api/projects")
    def get_projects():
        return jsonify({"projects": list_projects(db_path=target_db)})

    @app.post("/api/projects")
    def post_project():
        data = request.get_json(silent=True) or {}
        try:
            title = sanitize_text(
                data.get("title", "Untitled Client Brief"),
                max_chars=Config.MAX_TITLE_CHARS,
            )
            client_name = sanitize_text(
                data.get("client_name", ""),
                max_chars=Config.MAX_TITLE_CHARS,
                allow_empty=True,
            )
        except ValidationError as exc:
            return jsonify({"error": str(exc)}), 400

        project = create_project(title=title, client_name=client_name, db_path=target_db)
        bundle = get_project_bundle(project["id"], db_path=target_db)
        return jsonify(bundle), 201

    @app.get("/api/projects/<int:project_id>")
    def get_project(project_id: int):
        bundle = get_project_bundle(project_id, db_path=target_db)
        if not bundle:
            return jsonify({"error": "Project not found."}), 404
        return jsonify(bundle)

    @app.delete("/api/projects/<int:project_id>")
    def remove_project(project_id: int):
        deleted = delete_project(project_id, db_path=target_db)
        if not deleted:
            return jsonify({"error": "Project not found."}), 404
        return jsonify({"deleted": True, "project_id": project_id})

    @app.post("/api/projects/<int:project_id>/analyze")
    def analyze_project_request(project_id: int):
        bundle = get_project_bundle(project_id, db_path=target_db)
        if not bundle:
            return jsonify({"error": "Project not found."}), 404

        data = request.get_json(silent=True) or {}
        try:
            raw_text = sanitize_text(data.get("raw_text", ""))
            source_channel = sanitize_text(
                data.get("source_channel", "paste"),
                max_chars=40,
                allow_empty=True,
            ) or "paste"
        except ValidationError as exc:
            return jsonify({"error": str(exc)}), 400

        if data.get("strip_pii"):
            raw_text = redact_pii(raw_text)

        pii_warnings = detect_pii(raw_text)
        injection_flagged = check_prompt_injection(raw_text)
        previous_versions = bundle.get("request_versions", [])

        version_record = add_request_version(
            project_id=project_id,
            raw_text=raw_text,
            source_channel=source_channel,
            pii_warnings=pii_warnings,
            db_path=target_db,
        )

        analysis_output = analyze_client_request(
            latest_text=raw_text,
            previous_versions=previous_versions,
        )

        updated_bundle = save_analysis_and_brief(
            project_id=project_id,
            request_version_id=version_record["id"],
            analysis_mode=analysis_output["analysis_mode"],
            provider=analysis_output["provider"],
            structured_result=analysis_output["result"],
            db_path=target_db,
        )

        updated_bundle["security_flags"] = {
            "pii_warnings": pii_warnings,
            "prompt_injection_pattern_detected": injection_flagged,
        }
        return jsonify(updated_bundle)

    @app.put("/api/projects/<int:project_id>/brief")
    def update_brief(project_id: int):
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"error": "JSON body required."}), 400

        updated = update_brief_fields(project_id=project_id, updates=data, db_path=target_db)
        if not updated:
            return jsonify({"error": "Project brief not found."}), 404
        return jsonify(updated)

    @app.post("/api/projects/<int:project_id>/simulate-impact")
    def run_impact_simulation(project_id: int):
        bundle = get_project_bundle(project_id, db_path=target_db)
        if not bundle:
            return jsonify({"error": "Project not found."}), 404

        data = request.get_json(silent=True) or {}
        change_type = str(data.get("change_type", "add")).strip().lower()
        if change_type not in {"add", "remove", "modify"}:
            return jsonify({"error": "change_type must be 'add', 'remove', or 'modify'."}), 400

        try:
            requirement_text = sanitize_text(data.get("requirement_text", ""), max_chars=500)
            selected_requirement = sanitize_text(
                data.get("selected_requirement", ""),
                max_chars=250,
                allow_empty=True,
            )
        except ValidationError as exc:
            return jsonify({"error": str(exc)}), 400

        sim_output = simulate_requirement_impact(
            project_bundle=bundle,
            change_type=change_type,
            requirement_text=requirement_text,
            selected_requirement=selected_requirement,
        )

        # Persist simulation into the project brief's impact_simulations list
        current_brief = bundle.get("brief") or {}
        existing_sims = list(current_brief.get("impact_simulations") or [])
        existing_sims.insert(0, sim_output["simulation"])
        updated_bundle = update_brief_fields(
            project_id=project_id,
            updates={"impact_simulations": existing_sims},
            db_path=target_db,
        )

        return jsonify(
            {
                "simulation": sim_output["simulation"],
                "analysis_mode": sim_output["analysis_mode"],
                "provider": sim_output["provider"],
                "bundle": updated_bundle,
            }
        )

    return app


if __name__ == "__main__":
    application = create_app()
    application.run(host="127.0.0.1", port=Config.PORT, debug=True)

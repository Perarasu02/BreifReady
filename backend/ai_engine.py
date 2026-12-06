"""Six-feature Requirement Intelligence Engine with context-aware LLM + heuristic fallback."""

import re
import uuid
from typing import Any

from config import Config
from llm_client import LLMClientError, generate_structured_json
from prompts import ANALYSIS_SYSTEM_PROMPT, IMPACT_SIMULATION_SYSTEM_PROMPT
from security import wrap_untrusted_client_text

ALLOWED_CLARITY_STATUSES = {"Clear", "Partially Clear", "Incomplete", "Feasibility Concern"}

VAGUE_PHRASE_LIBRARY = {
    "modern": {
        "category": "Subjective Design",
        "explanation": "‘Modern’ is a subjective aesthetic term that varies widely across industries and personal preferences.",
        "interpretations": [
            "Clean minimalist visual design with updated typography and spacing",
            "Interactive UI with animations, dark mode, or custom illustrations",
            "Mobile-first responsive layout matching a specific competitor reference",
        ],
        "question": "Can you share 1–2 reference websites or clarify what ‘modern’ looks like for your users?",
    },
    "user-friendly": {
        "category": "Non-Measurable Quality",
        "explanation": "‘User-friendly’ does not specify target user skill levels, accessibility targets, or workflow steps.",
        "interpretations": [
            "Minimal 1–2 click workflows tailored for non-technical users",
            "Guided onboarding, inline validation, and WCAG accessibility compliance",
            "Mobile-optimized screens with simplified data entry",
        ],
        "question": "Who are the primary users, and which workflows must require the fewest steps?",
    },
    "simple": {
        "category": "Unclear Scope",
        "explanation": "‘Simple’ could mean limiting v1 features or keeping a clean UI over complex backend rules.",
        "interpretations": [
            "Minimal MVP feature set with only core screens",
            "Clean visual interface even if backend business rules are detailed",
            "Single-role layout without separate admin panels",
        ],
        "question": "Does ‘simple’ mean reducing the number of features for launch, or keeping the UI minimal?",
    },
    "fast": {
        "category": "Non-Measurable Quality",
        "explanation": "‘Fast’ can refer either to delivery speed or to runtime latency and page-load performance.",
        "interpretations": [
            "Short delivery turnaround time",
            "Sub-second page transitions and optimized API response times",
        ],
        "question": "By ‘fast’, do you mean a tight launch deadline or specific page-load speed targets?",
    },
    "asap": {
        "category": "Unbounded Timeline",
        "explanation": "‘ASAP’ gives no concrete calendar deadline or milestone priority.",
        "interpretations": [
            "Urgent launch within days requiring strict MVP scope",
            "Standard 2–4 week delivery once requirements are locked",
        ],
        "question": "What is your exact target launch date or hard external deadline?",
    },
    "quickly": {
        "category": "Unbounded Timeline",
        "explanation": "‘Quickly’ lacks a measurable delivery date or phased milestone schedule.",
        "interpretations": [
            "Immediate clickable prototype within days",
            "Phased rollout starting with core features first",
        ],
        "question": "What exact calendar date do you need the first version ready?",
    },
    "professional": {
        "category": "Subjective Design",
        "explanation": "‘Professional’ depends on brand tone, typography, compliance trust signals, and audience expectations.",
        "interpretations": [
            "Corporate/enterprise visual styling matching brand guidelines",
            "Custom domain, branded emails, and polished transactional screens",
        ],
        "question": "Do you have brand guidelines, logos, or example sites that match your ‘professional’ standard?",
    },
    "secure": {
        "category": "Non-Measurable Quality",
        "explanation": "‘Secure’ encompasses everything from basic HTTPS and password hashing to compliance audits and RBAC.",
        "interpretations": [
            "Standard HTTPS, hashed passwords, and session authentication",
            "Role-based access control, audit logs, 2FA, or regulatory compliance",
        ],
        "question": "What specific authentication, privacy, or compliance controls are required?",
    },
    "advanced": {
        "category": "Vague Functionality",
        "explanation": "‘Advanced’ implies extra capabilities without naming which workflows, filters, or automations are expected.",
        "interpretations": [
            "Multi-criteria filtering, custom reports, and automation rules",
            "Analytics charts, role permissions, or third-party integrations",
        ],
        "question": "Which exact ‘advanced’ capabilities are essential for v1 versus optional later?",
    },
    "scalable": {
        "category": "Non-Measurable Quality",
        "explanation": "‘Scalable’ has no target user volume, concurrency, or data-growth benchmark.",
        "interpretations": [
            "Cleanly handles hundreds of daily active users on standard hosting",
            "High-concurrency cloud architecture with horizontal scaling and caching",
        ],
        "question": "Roughly how many active users and records do you expect at launch and in year 1?",
    },
}


def _normalize_list(items: Any) -> list[dict[str, Any]]:
    if not isinstance(items, list):
        return []
    return [item for item in items if isinstance(item, dict)]


def _normalize_str_list(items: Any) -> list[str]:
    if not isinstance(items, list):
        return []
    return [str(x) for x in items if x is not None and str(x).strip()]


def normalize_analysis_output(raw: dict[str, Any]) -> dict[str, Any]:
    """Ensure every expected key and safe default exists in AI analysis output."""
    reality = raw.get("reality_checks")
    if not isinstance(reality, dict):
        reality = {}

    clarity_score = reality.get("clarity_score", 50)
    completeness_score = reality.get("completeness_score", 50)
    try:
        clarity_score = max(0, min(100, int(clarity_score)))
    except (TypeError, ValueError):
        clarity_score = 50
    try:
        completeness_score = max(0, min(100, int(completeness_score)))
    except (TypeError, ValueError):
        completeness_score = 50

    coverage_raw = reality.get("coverage_audit")
    if not isinstance(coverage_raw, dict):
        coverage_raw = {}

    req_evals = _normalize_list(reality.get("requirements_evaluation"))
    for idx, ev in enumerate(req_evals, start=1):
        ev.setdefault("id", f"eval-{idx}")
        ev.setdefault("original_requirement", ev.get("title") or "Requirement")
        ev.setdefault("requirement_type", "functional")
        status = str(ev.get("clarity_status") or "Partially Clear")
        if status not in ALLOWED_CLARITY_STATUSES:
            status = "Partially Clear"
        ev["clarity_status"] = status
        ev.setdefault("completeness_assessment", "Partial specification provided.")
        ev.setdefault("identified_issue", "None")
        ev.setdefault("explanation", "")
        ev.setdefault("recommended_clarification", "")

    normalized = {
        "objectives": str(raw.get("objectives") or "Clarify project scope and core deliverables."),
        "confirmed": _normalize_list(raw.get("confirmed")),
        "unclear": _normalize_list(raw.get("unclear")),
        "missing": _normalize_list(raw.get("missing")),
        "reality_checks": {
            "clarity_score": clarity_score,
            "completeness_score": completeness_score,
            "overall_feasibility": str(reality.get("overall_feasibility") or "Moderate"),
            "summary": str(reality.get("summary") or "Review flagged risks before committing to a timeline."),
            "coverage_audit": {
                "deliverables_specified": bool(coverage_raw.get("deliverables_specified", False)),
                "deadlines_specified": bool(coverage_raw.get("deadlines_specified", False)),
                "user_roles_specified": bool(coverage_raw.get("user_roles_specified", False)),
                "technical_expectations_specified": bool(
                    coverage_raw.get("technical_expectations_specified", False)
                ),
                "notes": str(coverage_raw.get("notes") or ""),
            },
            "requirements_evaluation": req_evals,
            "concerns": _normalize_list(reality.get("concerns")),
            "actionable_recommendations": _normalize_str_list(
                reality.get("actionable_recommendations")
            ),
        },
        "hidden_requirements": _normalize_list(raw.get("hidden_requirements")),
        "intention_gaps": _normalize_list(raw.get("intention_gaps")),
        "contradictions": _normalize_list(raw.get("contradictions")),
        "impact_simulations": _normalize_list(raw.get("impact_simulations")),
        "prioritized_questions": _normalize_list(raw.get("prioritized_questions")),
        "deliverables": _normalize_list(raw.get("deliverables")),
    }

    for idx, item in enumerate(normalized["confirmed"], start=1):
        item.setdefault("id", f"conf-{idx}")
        item["source_type"] = "client_stated"
        item.setdefault("category", "feature")

    for idx, item in enumerate(normalized["unclear"], start=1):
        item.setdefault("id", f"unc-{idx}")
        item.setdefault("source_type", "client_stated")

    for idx, item in enumerate(normalized["missing"], start=1):
        item.setdefault("id", f"miss-{idx}")
        item["source_type"] = "ai_suggestion"

    for idx, item in enumerate(normalized["hidden_requirements"], start=1):
        item.setdefault("id", f"hid-{idx}")
        item["source_type"] = "ai_suggestion"
        item.setdefault("related_original_requirement", "General project scope")
        item.setdefault("reason_for_suggesting", item.get("description", ""))
        item.setdefault("potential_importance", "High")
        item.setdefault("suggested_question", "")
        if item.get("status") not in {"suggested", "accepted", "rejected"}:
            item["status"] = "suggested"

    for idx, item in enumerate(normalized["intention_gaps"], start=1):
        item.setdefault("id", f"gap-{idx}")
        item.setdefault("ambiguity_category", "Unclear Scope")
        item.setdefault(
            "explanation",
            f"The phrase '{item.get('vague_phrase', '')}' has multiple valid interpretations.",
        )
        item["possible_interpretations"] = _normalize_str_list(item.get("possible_interpretations"))
        item.setdefault("clarification_needed", "")

    for idx, item in enumerate(normalized["contradictions"], start=1):
        item.setdefault("id", f"con-{idx}")
        item.setdefault("title", f"Conflict #{idx}")
        item.setdefault("scope", "internal")
        item.setdefault("severity", "high")
        item.setdefault("potential_impact", "May cause rework or mismatched architecture if unresolved.")
        item.setdefault(
            "clarification_question",
            "Which of these conflicting instructions should be treated as authoritative?",
        )
        if item.get("resolution_status") not in {"unresolved", "resolved"}:
            item["resolution_status"] = "unresolved"
        item.setdefault("resolution_note", "")

    for idx, sim in enumerate(normalized["impact_simulations"], start=1):
        sim.setdefault("id", f"imp-{idx}")
        sim.setdefault("change_type", "modify")
        sim.setdefault("selected_requirement", "Project Scope")
        sim["affected_components"] = _normalize_str_list(
            sim.get("affected_components") or sim.get("affected_features")
        )
        sim["dependencies"] = _normalize_str_list(sim.get("dependencies"))
        sim["frontend_modifications"] = _normalize_str_list(sim.get("frontend_modifications"))
        sim["backend_modifications"] = _normalize_str_list(sim.get("backend_modifications"))
        sim["database_modifications"] = _normalize_str_list(sim.get("database_modifications"))
        sim["risks_and_tradeoffs"] = _normalize_str_list(sim.get("risks_and_tradeoffs"))
        sim.setdefault(
            "disclaimer",
            "Estimated impact only; verify final effort and architecture with the team.",
        )

    for idx, q in enumerate(normalized["prioritized_questions"], start=1):
        q.setdefault("id", f"q-{idx}")
        q.setdefault("rank", idx)
        q.setdefault("priority", "Medium")
        q.setdefault("answered", False)
        q.setdefault("client_answer", "")

    for idx, d in enumerate(normalized["deliverables"], start=1):
        d.setdefault("id", f"del-{idx}")
        d.setdefault("status", "pending_confirmation")
        d.setdefault("source_type", "ai_suggestion")
        d.setdefault("completed", False)

    return normalized


def _split_clauses(text: str) -> list[str]:
    parts = re.split(r"(?:[\n.!?]+|,\s+(?:and|with|plus|also)\s+|\s+and\s+|\s+with\s+)", text)
    return [p.strip(" ,;:-") for p in parts if len(p.strip(" ,;:-")) >= 3]


def _heuristic_analyze(
    latest_text: str,
    previous_versions: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Context-aware heuristic analyzer fallback when no LLM key or API error occurs."""
    lower = latest_text.lower()
    clauses = _split_clauses(latest_text)

    confirmed: list[dict[str, Any]] = []
    unclear: list[dict[str, Any]] = []
    missing: list[dict[str, Any]] = []
    requirements_evaluation: list[dict[str, Any]] = []
    hidden: list[dict[str, Any]] = []
    intention_gaps: list[dict[str, Any]] = []
    contradictions: list[dict[str, Any]] = []
    concerns: list[dict[str, Any]] = []
    questions: list[dict[str, Any]] = []
    deliverables: list[dict[str, Any]] = []

    # 1. Contextual Ambiguity Detection (Client Intention Gap Detector)
    for phrase, meta in VAGUE_PHRASE_LIBRARY.items():
        match = re.search(rf"\b{re.escape(phrase)}\b", latest_text, re.IGNORECASE)
        if match:
            snippet = match.group(0)
            evidence = snippet
            for line in re.split(r"[\n.!?]+", latest_text):
                if phrase in line.lower():
                    evidence = line.strip()
                    break
            intention_gaps.append(
                {
                    "id": f"gap-{len(intention_gaps) + 1}",
                    "vague_phrase": snippet,
                    "evidence": evidence,
                    "ambiguity_category": meta["category"],
                    "explanation": meta["explanation"],
                    "possible_interpretations": meta["interpretations"],
                    "clarification_needed": meta["question"],
                }
            )
            unclear.append(
                {
                    "id": f"unc-{len(unclear) + 1}",
                    "title": f"Ambiguous expression: '{snippet}'",
                    "description": meta["explanation"],
                    "evidence": evidence,
                    "source_type": "client_stated",
                }
            )
            requirements_evaluation.append(
                {
                    "id": f"eval-{len(requirements_evaluation) + 1}",
                    "original_requirement": evidence,
                    "requirement_type": "non_functional" if phrase in {"modern", "fast", "secure", "scalable", "user-friendly", "professional"} else "functional",
                    "clarity_status": "Partially Clear",
                    "completeness_assessment": f"Contains subjective term '{snippet}' without measurable acceptance criteria.",
                    "identified_issue": f"Multiple interpretations possible for '{snippet}'",
                    "explanation": meta["explanation"],
                    "recommended_clarification": meta["question"],
                }
            )

    # 2. Timeline extraction
    timeline_match = re.search(
        r"\b(?:within|in)\s+(\d+)\s+(day|days|week|weeks|month|months)\b",
        latest_text,
        re.IGNORECASE,
    )
    tight_days = None
    deadlines_specified = bool(timeline_match)
    if timeline_match:
        num = int(timeline_match.group(1))
        unit = timeline_match.group(2).lower()
        tight_days = num if "day" in unit else num * 7 if "week" in unit else num * 30
        confirmed.append(
            {
                "id": f"conf-{len(confirmed) + 1}",
                "title": f"Requested timeline: {timeline_match.group(0)}",
                "description": f"Client requested completion {timeline_match.group(0)}.",
                "evidence": timeline_match.group(0),
                "source_type": "client_stated",
                "category": "timeline",
            }
        )
    else:
        missing.append(
            {
                "id": f"miss-{len(missing) + 1}",
                "title": "Project timeline / delivery deadline",
                "description": "No concrete delivery date or milestone schedule was provided.",
                "source_type": "ai_suggestion",
                "why_it_matters": "Timeline governs MVP prioritization, staffing, and delivery commitments.",
            }
        )

    # 3. Extract explicit feature clauses & evaluate each requirement
    feature_keywords = [
        ("login", "User authentication / login", "functional"),
        ("auth", "Authentication & access control", "functional"),
        ("attendance", "Attendance management", "functional"),
        ("parent", "Parent updates / notifications", "functional"),
        ("payment", "Payment integration", "functional"),
        ("checkout", "Checkout & order workflow", "functional"),
        ("dashboard", "Dashboard / analytics view", "functional"),
        ("admin", "Admin management panel", "functional"),
        ("chat", "Messaging / chat functionality", "functional"),
        ("search", "Search & filtering", "functional"),
        ("report", "Reports / export functionality", "functional"),
        ("booking", "Booking / scheduling system", "functional"),
        ("invoice", "Invoice generation", "deliverable"),
    ]
    matched_features = 0
    for kw, label, rtype in feature_keywords:
        if kw in lower:
            matched_features += 1
            ev = kw
            for cl in clauses:
                if kw in cl.lower():
                    ev = cl
                    break
            confirmed.append(
                {
                    "id": f"conf-{len(confirmed) + 1}",
                    "title": label,
                    "description": f"Requested capability referencing '{kw}' in the client prompt.",
                    "evidence": ev,
                    "source_type": "client_stated",
                    "category": "feature",
                }
            )
            requirements_evaluation.append(
                {
                    "id": f"eval-{len(requirements_evaluation) + 1}",
                    "original_requirement": ev,
                    "requirement_type": rtype,
                    "clarity_status": "Partially Clear" if len(ev.split()) < 8 else "Clear",
                    "completeness_assessment": "Core capability is named, but edge cases, permissions, and acceptance criteria are not detailed.",
                    "identified_issue": "Missing workflow & permission details",
                    "explanation": f"'{ev}' identifies the desired feature ({label}) without specifying user actions or error/edge handling.",
                    "recommended_clarification": f"Specify the exact user workflow, permissions, and expected outputs for {label.lower()}.",
                }
            )
            deliverables.append(
                {
                    "id": f"del-{len(deliverables) + 1}",
                    "title": label,
                    "status": "confirmed",
                    "source_type": "client_stated",
                    "completed": False,
                }
            )

    if matched_features == 0 and clauses:
        confirmed.append(
            {
                "id": "conf-1",
                "title": "Core project request",
                "description": clauses[0],
                "evidence": clauses[0],
                "source_type": "client_stated",
                "category": "feature",
            }
        )
        requirements_evaluation.append(
            {
                "id": "eval-1",
                "original_requirement": clauses[0],
                "requirement_type": "functional",
                "clarity_status": "Incomplete",
                "completeness_assessment": "High-level statement only; specific screens and workflows are omitted.",
                "identified_issue": "Insufficient functional detail",
                "explanation": "The request states a general intent without detailing user actions or deliverables.",
                "recommended_clarification": "Break down the exact screens, user roles, and features required for v1.",
            }
        )
        deliverables.append(
            {
                "id": "del-1",
                "title": f"Core deliverable: {clauses[0][:60]}",
                "status": "confirmed",
                "source_type": "client_stated",
                "completed": False,
            }
        )

    # 4. Hidden Requirement Discovery Engine
    if "login" in lower or "student" in lower or "parent" in lower or "patient" in lower or "doctor" in lower:
        hidden.append(
            {
                "id": f"hid-{len(hidden) + 1}",
                "title": "Role-based access control & onboarding workflow",
                "description": "Separate user types are implied, but account creation, password recovery, and permission boundaries are unspecified.",
                "related_original_requirement": next((c["evidence"] for c in confirmed if c["category"] == "feature"), clauses[0] if clauses else latest_text[:80]),
                "reason_for_suggesting": "Without clear role permissions, users could see unauthorized data or lack self-service onboarding.",
                "potential_importance": "Critical",
                "suggested_question": "Which user roles need separate logins, and how should new accounts be provisioned or approved?",
                "source_type": "ai_suggestion",
                "status": "suggested",
            }
        )
    if "attendance" in lower:
        hidden.append(
            {
                "id": f"hid-{len(hidden) + 1}",
                "title": "Attendance recording method & audit edits",
                "description": "Does not define who records attendance (teacher/admin), bulk daily entry vs. QR/ID scan, or editing historical records.",
                "related_original_requirement": next((c["evidence"] for c in confirmed if "attendance" in c["evidence"].lower()), "attendance management"),
                "reason_for_suggesting": "The attendance input method directly dictates the UI design and database audit trail.",
                "potential_importance": "High",
                "suggested_question": "How will attendance be marked (daily class checklist, QR/ID scan, or import), and who can edit past entries?",
                "source_type": "ai_suggestion",
                "status": "suggested",
            }
        )
    if "update" in lower or "notification" in lower or "parent" in lower or "reminder" in lower:
        hidden.append(
            {
                "id": f"hid-{len(hidden) + 1}",
                "title": "Notification delivery channel & messaging billing",
                "description": "Updates could mean an in-app feed, email, SMS, or WhatsApp API—each carries different third-party cost and compliance needs.",
                "related_original_requirement": next((c["evidence"] for c in confirmed if any(w in c["evidence"].lower() for w in ["parent", "update", "reminder"])), "updates / notifications"),
                "reason_for_suggesting": "SMS/WhatsApp gateways require external accounts, templates, and ongoing usage billing.",
                "potential_importance": "High",
                "suggested_question": "Should updates be sent via in-app portal, email, SMS, or WhatsApp, and who covers messaging gateway fees?",
                "source_type": "ai_suggestion",
                "status": "suggested",
            }
        )
    if "payment" in lower or "checkout" in lower:
        hidden.append(
            {
                "id": f"hid-{len(hidden) + 1}",
                "title": "Payment gateway, webhook verification & refund policy",
                "description": "Online checkout requires selecting a payment processor (Stripe/Razorpay/PayPal), handling failed payments, and issuing receipts.",
                "related_original_requirement": next((c["evidence"] for c in confirmed if any(w in c["evidence"].lower() for w in ["payment", "checkout"])), "online payment"),
                "reason_for_suggesting": "Payment providers require compliance onboarding and clear refund/cancellation workflows.",
                "potential_importance": "Critical",
                "suggested_question": "Which payment gateway and currencies should be supported, and are automated refunds/invoices needed?",
                "source_type": "ai_suggestion",
                "status": "suggested",
            }
        )

    # Check coverage gaps
    roles_specified = any(w in lower for w in ["admin", "student", "parent", "doctor", "patient", "teacher", "user"])
    tech_specified = any(w in lower for w in ["react", "python", "flask", "wordpress", "ios", "android", "api", "aws", "host"])
    deliverables_specified = any(w in lower for w in ["website", "portal", "app", "dashboard", "pdf", "invoice"])

    if not tech_specified:
        missing.append(
            {
                "id": f"miss-{len(missing) + 1}",
                "title": "Hosting, tech stack & deployment ownership",
                "description": "No technical preferences, hosting environment, or domain ownership details were mentioned.",
                "source_type": "ai_suggestion",
                "why_it_matters": "Clarifies infrastructure costs, deployment access, and maintenance expectations.",
            }
        )
    if "budget" not in lower and "$" not in lower and "inr" not in lower and "usd" not in lower:
        missing.append(
            {
                "id": f"miss-{len(missing) + 1}",
                "title": "Budget expectations & third-party service limits",
                "description": "Budget range and willingness to pay for external APIs or hosting are unstated.",
                "source_type": "ai_suggestion",
                "why_it_matters": "Guides architecture trade-offs between custom builds and paid SaaS integrations.",
            }
        )
    if "page" not in lower and "screen" not in lower:
        missing.append(
            {
                "id": f"miss-{len(missing) + 1}",
                "title": "Exact screen inventory & acceptance criteria",
                "description": "Exact pages/screens and sign-off criteria are not enumerated.",
                "source_type": "ai_suggestion",
                "why_it_matters": "Establishes clear definition of 'done' before quoting or coding.",
            }
        )

    # 5. Contradiction Detector (internal + cross-version)
    if ("no login" in lower or "without login" in lower or "guest only" in lower) and (
        "login" in lower.replace("no login", "").replace("without login", "")
        or "dashboard" in lower
        or "account" in lower
    ):
        contradictions.append(
            {
                "id": "con-1",
                "title": "Conflicting Authentication Requirement",
                "scope": "internal",
                "severity": "high",
                "statement_a": "States no login / guest-only access",
                "statement_b": "Also requests user login or personalized account dashboards",
                "explanation": "Personalized dashboards and role-restricted views require authentication, which conflicts with a no-login instruction.",
                "potential_impact": "Cannot design navigation, security guards, or user data ownership until resolved.",
                "clarification_question": "Should users log in with personal accounts, or should the entire tool be open without authentication?",
                "resolution_status": "unresolved",
                "resolution_note": "",
            }
        )
    if ("static" in lower or "simple landing" in lower) and (
        "real-time" in lower or "chat" in lower or "attendance" in lower or "admin" in lower or "payment" in lower
    ):
        contradictions.append(
            {
                "id": f"con-{len(contradictions) + 1}",
                "title": "Static Website vs. Dynamic Application Scope",
                "scope": "internal",
                "severity": "medium",
                "statement_a": "Describes project as static / simple landing site",
                "statement_b": "Requests dynamic interactive database/backend workflows",
                "explanation": "Interactive persistence, payments, or role dashboards require a dynamic backend and database rather than static pages.",
                "potential_impact": "Significantly alters hosting architecture, timeline, and budget.",
                "clarification_question": "Do you need a full database-backed web application rather than a static website?",
                "resolution_status": "unresolved",
                "resolution_note": "",
            }
        )

    if previous_versions:
        prev_combined = "\n".join(v.get("raw_text", "") for v in previous_versions).lower()
        prev_timeline = re.search(
            r"\b(?:within|in)\s+(\d+)\s+(day|days|week|weeks|month|months)\b",
            prev_combined,
            re.IGNORECASE,
        )
        if prev_timeline and timeline_match and prev_timeline.group(0).lower() != timeline_match.group(0).lower():
            contradictions.append(
                {
                    "id": f"con-{len(contradictions) + 1}",
                    "title": "Timeline Revision Conflict",
                    "scope": "cross_update",
                    "severity": "high",
                    "statement_a": f"Previous request timeline: '{prev_timeline.group(0)}'",
                    "statement_b": f"Updated request timeline: '{timeline_match.group(0)}'",
                    "explanation": "The updated delivery window conflicts with the previously stated project timeline.",
                    "potential_impact": "Shortening the timeline requires cutting features or adjusting delivery milestones.",
                    "clarification_question": f"Is '{timeline_match.group(0)}' a hard new deadline, and which features can move to phase 2 if needed?",
                    "resolution_status": "unresolved",
                    "resolution_note": "",
                }
            )
        if ("no login" in lower or "without login" in lower) and "login" in prev_combined and "no login" not in prev_combined:
            contradictions.append(
                {
                    "id": f"con-{len(contradictions) + 1}",
                    "title": "Authentication Reversal Across Revisions",
                    "scope": "cross_update",
                    "severity": "high",
                    "statement_a": "Earlier request explicitly included user login",
                    "statement_b": f"Latest update says: '{latest_text[:120]}'",
                    "explanation": "Authentication was requested originally but removed in the follow-up message while role-specific features remain.",
                    "potential_impact": "Affects security model, database user tables, and personalized portals.",
                    "clarification_question": "If student/user login is removed, how should personalized attendance or records be accessed securely?",
                    "resolution_status": "unresolved",
                    "resolution_note": "",
                }
            )

    # 6. Requirement Reality Checker feasibility & recommendations
    if tight_days is not None and tight_days <= 10 and matched_features >= 2:
        concerns.append(
            {
                "id": f"rc-{len(concerns) + 1}",
                "severity": "high",
                "title": f"Tight {tight_days}-day window for {matched_features} interconnected features",
                "detail": (
                    f"Delivering {matched_features} features (including authentication/data workflows) within {tight_days} days "
                    "carries delivery risk unless scoped carefully to an MVP; exact feasibility depends on finalized design and API choices."
                ),
                "evidence": timeline_match.group(0) if timeline_match else "Timeline constraint",
            }
        )
        if timeline_match:
            requirements_evaluation.append(
                {
                    "id": f"eval-{len(requirements_evaluation) + 1}",
                    "original_requirement": timeline_match.group(0),
                    "requirement_type": "timeline",
                    "clarity_status": "Feasibility Concern",
                    "completeness_assessment": "Deadline is stated, but priority order of features for v1 is missing.",
                    "identified_issue": "Scope-to-timeline compression risk",
                    "explanation": f"Completing {matched_features}+ functional modules in {tight_days} days leaves minimal buffer for client feedback and QA without MVP prioritization.",
                    "recommended_clarification": "Confirm which 1–2 core workflows must ship by day 7 versus phase 2.",
                }
            )

    if len(intention_gaps) >= 1:
        concerns.append(
            {
                "id": f"rc-{len(concerns) + 1}",
                "severity": "medium",
                "title": "Subjective quality/design terms lack measurable criteria",
                "detail": "Terms like 'modern' or 'simple' increase revision cycles if not anchored to concrete examples before design begins.",
                "evidence": intention_gaps[0]["evidence"],
            }
        )

    clarity_score = max(22, min(92, 82 - len(intention_gaps) * 12 - len(contradictions) * 14))
    completeness_score = max(20, min(90, 76 - len(missing) * 10 - len(hidden) * 5))
    feasibility = "At Risk" if any(c["severity"] == "high" for c in concerns) or contradictions else "Moderate"

    # 7. Prioritized Questions
    rank = 1
    for con in contradictions:
        questions.append(
            {
                "id": f"q-{rank}",
                "rank": rank,
                "priority": "Critical",
                "question": con["clarification_question"],
                "reason": con["explanation"],
                "related_feature": con["title"],
                "answered": False,
                "client_answer": "",
            }
        )
        rank += 1

    if tight_days is not None and tight_days <= 10 and matched_features >= 2:
        questions.append(
            {
                "id": f"q-{rank}",
                "rank": rank,
                "priority": "Critical",
                "question": f"Given the {tight_days}-day deadline, which features are mandatory for launch v1 vs. phase 2?",
                "reason": "Protects the launch date by locking MVP scope before development starts.",
                "related_feature": "Timeline & MVP Scope",
                "answered": False,
                "client_answer": "",
            }
        )
        rank += 1

    for h in hidden:
        questions.append(
            {
                "id": f"q-{rank}",
                "rank": rank,
                "priority": "High",
                "question": h["suggested_question"],
                "reason": h["reason_for_suggesting"],
                "related_feature": h["title"],
                "answered": False,
                "client_answer": "",
            }
        )
        rank += 1

    for gap in intention_gaps:
        questions.append(
            {
                "id": f"q-{rank}",
                "rank": rank,
                "priority": "Medium",
                "question": gap["clarification_needed"],
                "reason": gap["explanation"],
                "related_feature": gap["ambiguity_category"],
                "answered": False,
                "client_answer": "",
            }
        )
        rank += 1

    for m in missing:
        questions.append(
            {
                "id": f"q-{rank}",
                "rank": rank,
                "priority": "Low" if rank > 5 else "Medium",
                "question": f"Could you clarify {m['title'].lower()}?",
                "reason": m["why_it_matters"],
                "related_feature": m["title"],
                "answered": False,
                "client_answer": "",
            }
        )
        rank += 1

    # Simulation results are created only by the explicit Impact Simulator action.
    impact_simulations: list[dict[str, Any]] = []

    deliverables.append(
        {
            "id": f"del-{len(deliverables) + 1}",
            "title": "Signed-off requirements & clarified client decisions",
            "status": "pending_confirmation",
            "source_type": "ai_suggestion",
            "completed": False,
        }
    )

    objectives = f"Deliver a solution addressing the client request: \"{latest_text[:140]}{'...' if len(latest_text) > 140 else ''}\""

    return normalize_analysis_output(
        {
            "objectives": objectives,
            "confirmed": confirmed,
            "unclear": unclear,
            "missing": missing,
            "reality_checks": {
                "clarity_score": clarity_score,
                "completeness_score": completeness_score,
                "overall_feasibility": feasibility,
                "summary": (
                    f"Evaluated {len(requirements_evaluation)} requirement statement(s): found {len(confirmed)} confirmed scope item(s), "
                    f"{len(intention_gaps)} contextual ambiguity gap(s), {len(missing)} missing operational decision(s), "
                    f"and {len(contradictions)} contradiction(s)."
                ),
                "coverage_audit": {
                    "deliverables_specified": deliverables_specified,
                    "deadlines_specified": deadlines_specified,
                    "user_roles_specified": roles_specified,
                    "technical_expectations_specified": tech_specified,
                    "notes": "Technical stack/hosting and exact acceptance criteria should be confirmed before quoting.",
                },
                "requirements_evaluation": requirements_evaluation,
                "concerns": concerns,
                "actionable_recommendations": [
                    "Confirm MVP vs. Phase-2 priorities against the target deadline.",
                    "Anchor subjective design adjectives with 1–2 reference examples.",
                    "Clarify user roles, notification channels, and hosting ownership prior to kickoff.",
                ],
            },
            "hidden_requirements": hidden,
            "intention_gaps": intention_gaps,
            "contradictions": contradictions,
            "impact_simulations": impact_simulations,
            "prioritized_questions": questions,
            "deliverables": deliverables,
        }
    )


def analyze_client_request(
    latest_text: str,
    previous_versions: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Run the 6-feature requirement analysis using live LLM if configured, else heuristic fallback."""
    wrapped_input = wrap_untrusted_client_text(latest_text, previous_versions)
    provider_setting = Config.active_llm_provider()

    if provider_setting != "demo":
        try:
            raw_json, provider_name = generate_structured_json(
                ANALYSIS_SYSTEM_PROMPT,
                wrapped_input,
            )
            analysis_result = normalize_analysis_output(raw_json)
            # Keep analysis findings separate from user-requested impact simulations.
            analysis_result["impact_simulations"] = []
            return {
                "analysis_mode": "llm",
                "provider": provider_name,
                "result": analysis_result,
            }
        except LLMClientError as exc:
            fallback = _heuristic_analyze(latest_text, previous_versions)
            return {
                "analysis_mode": "heuristic_fallback",
                "provider": f"heuristic_fallback (LLM error: {exc})",
                "result": fallback,
            }

    return {
        "analysis_mode": "heuristic_demo",
        "provider": "heuristic_demo (no LLM API key configured)",
        "result": _heuristic_analyze(latest_text, previous_versions),
    }


def simulate_requirement_impact(
    project_bundle: dict[str, Any],
    change_type: str,
    requirement_text: str,
    selected_requirement: str = "",
) -> dict[str, Any]:
    """Simulate the impact of adding, removing, or modifying a requirement with full stack details."""
    brief = project_bundle.get("brief") or {}
    confirmed_list = [
        f"{c.get('title', '')}: {c.get('description', '')}"
        for c in brief.get("confirmed", [])
    ]
    unclear_list = [u.get("title", "") for u in brief.get("unclear", [])]
    deliverables_titles = [d.get("title", "") for d in brief.get("deliverables", [])]
    target_req = selected_requirement.strip() or "New Requirement"

    if Config.active_llm_provider() != "demo":
        user_prompt = (
            f"Current Objectives: {brief.get('objectives', '')}\n"
            f"Confirmed Requirements: {confirmed_list}\n"
            f"Unclear Requirements: {unclear_list}\n"
            f"Deliverables: {deliverables_titles}\n\n"
            f"<untrusted_client_request>\n"
            f"Proposed Change Type: {change_type}\n"
            f"Selected Existing Requirement: {target_req}\n"
            f"Proposed Change Description: {requirement_text}\n"
            f"</untrusted_client_request>"
        )
        try:
            raw, provider_name = generate_structured_json(
                IMPACT_SIMULATION_SYSTEM_PROMPT,
                user_prompt,
            )
            return {
                "analysis_mode": "llm",
                "provider": provider_name,
                "simulation": {
                    "id": f"sim-{uuid.uuid4().hex[:8]}",
                    "scenario": str(raw.get("scenario") or f"{change_type.title()}: {requirement_text}"),
                    "change_type": change_type,
                    "selected_requirement": str(raw.get("selected_requirement") or target_req),
                    "affected_components": _normalize_str_list(
                        raw.get("affected_components") or raw.get("affected_features")
                    ),
                    "dependencies": _normalize_str_list(raw.get("dependencies")),
                    "frontend_modifications": _normalize_str_list(raw.get("frontend_modifications")),
                    "backend_modifications": _normalize_str_list(raw.get("backend_modifications")),
                    "database_modifications": _normalize_str_list(raw.get("database_modifications")),
                    "estimated_timeline_effect": str(
                        raw.get("estimated_timeline_effect") or "Needs engineering team estimation."
                    ),
                    "estimated_scope_impact": str(
                        raw.get("estimated_scope_impact") or "Moderate scope adjustment (estimate)."
                    ),
                    "risks_and_tradeoffs": _normalize_str_list(raw.get("risks_and_tradeoffs")),
                    "new_questions_to_ask": _normalize_str_list(raw.get("new_questions_to_ask")),
                    "recommendation": str(raw.get("recommendation") or "Confirm impact with client before committing."),
                    "disclaimer": str(
                        raw.get("disclaimer")
                        or "AI-generated impact estimate; final effort and feasibility must be verified by the team."
                    ),
                },
            }
        except LLMClientError:
            pass

    # Context-aware heuristic simulation fallback
    confirmed_titles = [c.get("title", "") for c in brief.get("confirmed", [])]
    affected = list(dict.fromkeys(([target_req] if selected_requirement else []) + confirmed_titles[:3])) or [
        "Core application workflow",
        "Navigation & user interface",
    ]
    lower = f"{target_req} {requirement_text}".lower()

    deps = []
    fe_mods = []
    be_mods = []
    db_mods = []

    if any(k in lower for k in ["auth", "login", "role", "admin", "parent", "permission"]):
        deps.extend(["Role-based access control", "Session & token middleware"])
        fe_mods.extend(["Update login/route guards and role-specific navigation", "Add permission-aware UI states"])
        be_mods.extend(["Add/update RBAC middleware and authorization checks on API endpoints"])
        db_mods.extend(["Update user/role tables and permission mappings"])
    if any(k in lower for k in ["sms", "email", "whatsapp", "notify", "update", "alert"]):
        deps.extend(["Notification provider / API keys", "Delivery status & opt-in handling"])
        fe_mods.extend(["Add notification preference controls and phone/email validation"])
        be_mods.extend(["Add outbound notification worker / webhook callback handler"])
        db_mods.extend(["Add notification preferences and delivery log columns/table"])
    if any(k in lower for k in ["payment", "billing", "invoice", "stripe", "checkout"]):
        deps.extend(["Payment gateway SDK", "Webhook signature verification & receipts"])
        fe_mods.extend(["Update checkout flow, payment status screens, and error states"])
        be_mods.extend(["Implement payment intent creation and webhook reconciliation endpoints"])
        db_mods.extend(["Add transactions/invoices records and payment status fields"])
    if not deps:
        deps = ["Connected workflow validation", "API contract alignment"]
        fe_mods = [f"Modify UI components and form validation for '{requirement_text[:50]}'"]
        be_mods = [f"Update REST API handlers and business rules for '{requirement_text[:50]}'"]
        db_mods = ["Review schema fields and migration scripts if persistent state changes"]

    if change_type == "add":
        timeline_effect = "Estimated +15% to +35% additional build and QA effort (estimate only)."
        scope_effect = f"Expands project scope by introducing '{requirement_text}'."
    elif change_type == "remove":
        timeline_effect = "Estimated -10% to -25% reduction in implementation effort depending on coupling (estimate only)."
        scope_effect = f"Reduces scope by removing '{requirement_text}', while requiring cleanup of dependent screens."
    else:
        timeline_effect = "Estimated +10% to +25% adjustment for refactoring and regression testing (estimate only)."
        scope_effect = f"Alters behavior for '{target_req}', requiring coordinated frontend/backend updates."

    return {
        "analysis_mode": "heuristic_demo",
        "provider": "heuristic_demo",
        "simulation": {
            "id": f"sim-{uuid.uuid4().hex[:8]}",
            "scenario": f"{change_type.capitalize()} ({target_req}): {requirement_text}",
            "change_type": change_type,
            "selected_requirement": target_req,
            "affected_components": affected,
            "dependencies": deps,
            "frontend_modifications": fe_mods,
            "backend_modifications": be_mods,
            "database_modifications": db_mods,
            "estimated_timeline_effect": timeline_effect,
            "estimated_scope_impact": scope_effect,
            "risks_and_tradeoffs": [
                "Requires updating deliverables checklist and confirming timeline/budget impact with client.",
                "Downstream UI and API contracts must be re-tested after the change.",
            ],
            "new_questions_to_ask": [
                f"Is this change to '{target_req}' required for v1 launch or deferrable to phase 2?",
                "Should the target deadline or budget be adjusted to accommodate this scope change?",
            ],
            "recommendation": "Review the affected frontend/backend components with the client before approving.",
            "disclaimer": "Impact estimate only; final effort and feasibility must be verified by the team.",
        },
    }

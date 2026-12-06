"""Input validation, PII detection, and prompt-injection protection for BriefReady."""

import re
from typing import Any

from config import Config

# Regex patterns for personal information protection (Section 6.1)
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(
    r"(?<!\w)(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{2,4}\)?[-.\s]?)?\d{3,4}[-.\s]?\d{4}(?!\w)"
)

# Heuristic indicators of prompt-injection attempts inside pasted client messages
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"disregard\s+(the\s+)?system\s+prompt", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(in\s+)?developer\s+mode", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?(api\s+key|system\s+prompt|secrets?)", re.IGNORECASE),
    re.compile(r"</?untrusted_client_request>", re.IGNORECASE),
]


class ValidationError(ValueError):
    """Raised when user-submitted input fails validation."""


def sanitize_text(raw_text: Any, max_chars: int | None = None, allow_empty: bool = False) -> str:
    """Validate and sanitize user-submitted text safely."""
    if not isinstance(raw_text, str):
        raise ValidationError("Text input must be a string.")

    # Remove ASCII control chars except newline and tab
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", raw_text)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n").strip()

    if not allow_empty and not cleaned:
        raise ValidationError("Client request text cannot be empty.")

    limit = max_chars or Config.MAX_REQUEST_CHARS
    if len(cleaned) > limit:
        raise ValidationError(f"Input exceeds maximum allowed length of {limit} characters.")

    return cleaned


def detect_pii(text: str) -> list[dict[str, Any]]:
    """Detect common personal info (emails, phone numbers) to warn users before submission."""
    warnings: list[dict[str, Any]] = []

    emails = sorted(set(EMAIL_RE.findall(text)))
    if emails:
        warnings.append(
            {
                "type": "email",
                "count": len(emails),
                "message": (
                    f"Detected {len(emails)} email address(es). "
                    "Consider removing personal contact details before storing or sending to an external AI API."
                ),
            }
        )

    phones = []
    for match in PHONE_RE.findall(text):
        digits = re.sub(r"\D", "", match)
        if 7 <= len(digits) <= 15:
            phones.append(match.strip())
    unique_phones = sorted(set(phones))
    if unique_phones:
        warnings.append(
            {
                "type": "phone",
                "count": len(unique_phones),
                "message": (
                    f"Detected {len(unique_phones)} potential phone number(s). "
                    "Consider stripping unnecessary phone numbers for privacy."
                ),
            }
        )

    return warnings


def redact_pii(text: str) -> str:
    """Optional helper to mask detected emails and phone numbers."""
    redacted = EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    redacted = PHONE_RE.sub(
        lambda m: "[REDACTED_PHONE]" if 7 <= len(re.sub(r"\D", "", m.group(0))) <= 15 else m.group(0),
        redacted,
    )
    return redacted


def check_prompt_injection(text: str) -> bool:
    """Return True if text contains patterns resembling prompt injection."""
    return any(pattern.search(text) for pattern in INJECTION_PATTERNS)


def neutralize_delimiters(text: str) -> str:
    """Escape XML-like boundary tags inside untrusted user input."""
    return text.replace("<untrusted_client_request>", "[untrusted_client_request]").replace(
        "</untrusted_client_request>", "[/untrusted_client_request]"
    )


def wrap_untrusted_client_text(
    latest_text: str,
    previous_versions: list[dict[str, Any]] | None = None,
) -> str:
    """Wrap client messages in explicit data-only boundaries for LLM prompt safety."""
    safe_latest = neutralize_delimiters(latest_text)
    sections = []
    if previous_versions:
        history_blocks = []
        for idx, ver in enumerate(previous_versions, start=1):
            ver_num = ver.get("version_number", idx)
            safe_prev = neutralize_delimiters(ver.get("raw_text", ""))
            history_blocks.append(f"[Previous Request v{ver_num}]\n{safe_prev}")
        sections.append(
            "<previous_project_context>\n"
            + "\n\n".join(history_blocks)
            + "\n</previous_project_context>"
        )

    sections.append(f"<untrusted_client_request>\n{safe_latest}\n</untrusted_client_request>")
    return "\n\n".join(sections)

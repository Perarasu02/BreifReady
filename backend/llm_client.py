"""LLM provider client supporting Google Gemini and OpenAI REST APIs."""

import json
import re
from typing import Any

import requests

from config import Config


class LLMClientError(RuntimeError):
    """Raised when an external LLM API call fails or returns invalid output."""


def _extract_json_block(text: str) -> dict[str, Any]:
    """Parse JSON from LLM output, stripping optional markdown code fences."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        # Attempt to locate outermost JSON object
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            try:
                parsed = json.loads(cleaned[start : end + 1])
            except json.JSONDecodeError:
                raise LLMClientError(f"LLM returned invalid JSON: {exc}") from exc
        else:
            raise LLMClientError(f"LLM returned non-JSON response: {exc}") from exc

    if not isinstance(parsed, dict):
        raise LLMClientError("LLM JSON root must be an object.")
    return parsed


def call_gemini(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    """Call Google Gemini generateContent endpoint with JSON response mime type."""
    if not Config.GEMINI_API_KEY:
        raise LLMClientError("GEMINI_API_KEY is not configured.")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{Config.GEMINI_MODEL}:generateContent"
    )
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": Config.GEMINI_API_KEY,
    }
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }

    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=45)
    except requests.RequestException as exc:
        raise LLMClientError(f"Gemini request failed: {exc}") from exc

    if resp.status_code >= 400:
        raise LLMClientError(f"Gemini API error ({resp.status_code}): {resp.text[:300]}")

    data = resp.json()
    try:
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMClientError(f"Unexpected Gemini response structure: {data}") from exc

    return _extract_json_block(raw_text)


def call_openai(system_prompt: str, user_prompt: str) -> dict[str, Any]:
    """Call OpenAI Chat Completions endpoint requesting JSON object output."""
    if not Config.OPENAI_API_KEY:
        raise LLMClientError("OPENAI_API_KEY is not configured.")

    url = "https://api.openai.com/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {Config.OPENAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": Config.OPENAI_MODEL,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=45)
    except requests.RequestException as exc:
        raise LLMClientError(f"OpenAI request failed: {exc}") from exc

    if resp.status_code >= 400:
        raise LLMClientError(f"OpenAI API error ({resp.status_code}): {resp.text[:300]}")

    data = resp.json()
    try:
        raw_text = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise LLMClientError(f"Unexpected OpenAI response structure: {data}") from exc

    return _extract_json_block(raw_text)


def generate_structured_json(system_prompt: str, user_prompt: str) -> tuple[dict[str, Any], str]:
    """Invoke the configured LLM provider and return (parsed_json, provider_name)."""
    provider = Config.active_llm_provider()
    if provider == "gemini":
        return call_gemini(system_prompt, user_prompt), f"gemini:{Config.GEMINI_MODEL}"
    if provider == "openai":
        return call_openai(system_prompt, user_prompt), f"openai:{Config.OPENAI_MODEL}"
    raise LLMClientError("No external LLM API key configured (running in demo mode).")

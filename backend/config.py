"""Application configuration loaded strictly from environment variables."""

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class Config:
    """Central configuration for BriefReady backend."""

    BASE_DIR = BASE_DIR
    DB_PATH = os.getenv("DB_PATH", str(BASE_DIR / "briefready.db"))
    PORT = int(os.getenv("PORT", "5000"))
    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    ]

    # Input limits
    MAX_REQUEST_CHARS = int(os.getenv("MAX_REQUEST_CHARS", "15000"))
    MAX_TITLE_CHARS = 150

    # LLM settings (never expose keys to frontend)
    LLM_PROVIDER = os.getenv("LLM_PROVIDER", "auto").strip().lower()
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
    OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()

    @classmethod
    def active_llm_provider(cls) -> str:
        """Resolve which provider will be used based on config and available keys."""
        if cls.LLM_PROVIDER == "demo":
            return "demo"
        if cls.LLM_PROVIDER == "gemini" and cls.GEMINI_API_KEY:
            return "gemini"
        if cls.LLM_PROVIDER == "openai" and cls.OPENAI_API_KEY:
            return "openai"
        if cls.LLM_PROVIDER == "auto":
            if cls.GEMINI_API_KEY:
                return "gemini"
            if cls.OPENAI_API_KEY:
                return "openai"
        return "demo"

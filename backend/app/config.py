from __future__ import annotations
from functools import lru_cache
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "ClaimIQ AI"
    DEBUG: bool = False
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    # Accept both the JSON-array form and the much more common comma-separated
    # operator form (e.g. `ALLOWED_ORIGINS=http://a.com,http://b.com`).
    # Internally stored as a string to bypass pydantic-settings' default JSON
    # parsing on List[str] fields; consumers should use `allowed_origins_list`.
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://localhost:5013,http://localhost:3000"

    @property
    def allowed_origins_list(self) -> List[str]:
        v = (self.ALLOWED_ORIGINS or "").strip()
        if not v:
            return []
        if v.startswith("["):
            import json
            return json.loads(v)
        return [o.strip() for o in v.split(",") if o.strip()]
    RATE_LIMIT_PER_MINUTE: int = 60

    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/claimiq"
    TEST_DATABASE_URL: str = "sqlite+aiosqlite:///:memory:"

    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"

    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4.1-mini"

    # Whisper provider: DeepInfra (preferred — matches PDF spec "Whisper Large v3").
    # Falls back to OPENAI_API_KEY only if DEEPINFRA_API_KEY is empty.
    DEEPINFRA_API_KEY: str = ""
    DEEPINFRA_BASE_URL: str = "https://api.deepinfra.com/v1/openai"
    WHISPER_MODEL: str = "openai/whisper-large-v3"
    # Force mock transcription regardless of keys (tests + offline demos).
    MOCK_WHISPER: bool = False

    AZURE_DI_ENDPOINT: str = ""
    AZURE_DI_KEY: str = ""
    AZURE_STORAGE_CONNECTION_STRING: str = ""
    AZURE_STORAGE_CONTAINER: str = "claim-documents"

    FRAUD_SCORE_THRESHOLD: float = 0.65
    FRAUD_SCORE_HIGH_RISK: float = 0.80
    FRAUD_SCORE_MEDIUM_RISK: float = 0.65

    CLAIM_SLA_FNOL_HOURS: int = 24
    CLAIM_SLA_UNDER_REVIEW_HOURS: int = 72
    CLAIM_SLA_APPROVAL_HOURS: int = 120

    OCR_CONFIDENCE_THRESHOLD: float = 0.85
    WHISPER_CONFIDENCE_THRESHOLD: float = 0.75

    CLAIMS_CYCLE_TARGET_DAYS: int = 10
    ADJUSTER_THROUGHPUT_TARGET: int = 20

    @field_validator("SECRET_KEY")
    @classmethod
    def validate_secret_key(cls, v: str) -> str:
        weak = {"change-me-in-production", "change-me-before-production", "secret", ""}
        if v.lower() in weak or len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 chars and not a known weak default")
        return v

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()

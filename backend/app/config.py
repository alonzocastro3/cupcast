from __future__ import annotations

from typing import Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # ── Core ─────────────────────────────────────────────────────────────────
    database_url: str = "postgresql+asyncpg://cupcast:cupcast@localhost:5432/cupcast"
    redis_url: str = "redis://localhost:6379"
    cors_origins: list[str] = ["http://localhost:3000"]

    # ── Runtime environment ───────────────────────────────────────────────────
    environment: Literal["development", "production", "test"] = "development"
    debug: bool = False
    log_level: str = "INFO"

    # ── Trusted hosts (comma-separated; "*" disables the check) ──────────────
    allowed_hosts: list[str] = ["*"]

    # ── Database connection pool ──────────────────────────────────────────────
    database_pool_size: int = 5
    database_pool_max_overflow: int = 10
    database_pool_timeout: int = 30       # seconds to wait for a connection
    database_pool_recycle: int = 1800     # recycle connections after 30 min

    # ── Redis timeouts ────────────────────────────────────────────────────────
    redis_socket_connect_timeout: int = 5
    redis_socket_timeout: int = 5

    # ── Rate limiting ─────────────────────────────────────────────────────────
    rate_limit_predictions: str = "10/minute"

    # ── Football data provider ────────────────────────────────────────────────
    football_api_key: str | None = None
    football_api_base_url: str = "https://api.football-data.org"
    football_tournament_id: str = "WC"
    football_api_timeout: float = 10.0
    football_api_max_retries: int = 3

    # ── News provider (NewsAPI.org) ───────────────────────────────────────────
    news_api_key: str | None = None
    news_api_base_url: str = "https://newsapi.org"
    news_api_timeout: float = 10.0
    news_api_max_retries: int = 2
    news_query: str = "FIFA World Cup 2026"

    # ── Background worker ─────────────────────────────────────────────────────
    sync_interval_seconds: int = 900       # 15 minutes
    sync_lock_key: int = 20261001          # stable advisory lock key

    # ── Validators ────────────────────────────────────────────────────────────

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, v: object) -> list[str]:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v  # type: ignore[return-value]

    @field_validator("allowed_hosts", mode="before")
    @classmethod
    def _parse_allowed_hosts(cls, v: object) -> list[str]:
        if isinstance(v, str):
            return [h.strip() for h in v.split(",") if h.strip()]
        return v  # type: ignore[return-value]

    @model_validator(mode="after")
    def _validate_production(self) -> "Settings":
        if self.environment == "production":
            local = [o for o in self.cors_origins if "localhost" in o or "127.0.0.1" in o]
            if local:
                raise ValueError(
                    f"cors_origins contains non-production origins: {local}"
                )
            if self.allowed_hosts == ["*"]:
                raise ValueError(
                    "allowed_hosts must be set to specific domains in production"
                )
            if self.debug:
                raise ValueError("debug must be False in production")
        return self


settings = Settings()

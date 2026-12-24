from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # LLM
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash"  # most reliable with a 500/day free quota first; flash allows 20/day

    # Scholarly APIs
    crossref_mailto: str = "verity@example.com"
    openalex_mailto: str = "verity@example.com"
    openalex_api_key: str = ""  # optional; sent only as an Authorization header, never in a URL, cache key or log
    semantic_scholar_api_key: str = ""
    unpaywall_email: str = "verity@example.com"

    # Pipeline
    max_concurrent_citations: int = 6
    max_jobs_per_hour_per_ip: int = 10
    max_classes_per_hour_per_ip: int = 3
    max_file_size_bytes: int = 10 * 1024 * 1024  # 10 MB
    max_words: int = 15_000
    max_references: int = 80

    # Storage
    database_url: str = "sqlite+aiosqlite:///./data/verity.db"
    job_ttl_hours: int = 24
    cache_ttl_days: int = 7  # public index records
    llm_cache_ttl_days: int = 1  # answers can quote the essay, so they go when the essay does

    # Models
    # False on 512 MB hosts: lexical passage ranking + Gemini-only support judging, no torch.
    local_models: bool = True
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    nli_model: str = "cross-encoder/nli-deberta-v3-base"

    # Outbound HTTP
    http_timeout_seconds: float = 8.0
    oa_pdf_timeout_seconds: float = 15.0
    llm_timeout_seconds: float = 40.0
    max_oa_pdf_bytes: int = 20 * 1024 * 1024

    # CORS
    frontend_origin: str = "http://localhost:3000"


@lru_cache
def get_settings() -> Settings:
    return Settings()

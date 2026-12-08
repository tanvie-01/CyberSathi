from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CyberSathi Backend"
    version: str = "0.1.0"
    database_path: Path = Path(__file__).resolve().parent.parent / 'data' / 'cybersathi.sqlite3'
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    model_config = SettingsConfigDict(
        env_file=".env", env_prefix="CYBERSATHI_", extra="ignore"
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


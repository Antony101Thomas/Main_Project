import os
import sys
from pydantic_settings import BaseSettings


def _get_bundle_dir() -> str:
    """Return the root directory containing bundled read-only assets."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return sys._MEIPASS
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))


def _get_data_dir() -> str:
    """Return a writable directory for SQLite WAL database and quarantine files."""
    if getattr(sys, "frozen", False):
        base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
        data_dir = os.path.join(base, "HardwareSecurityGateway")
        os.makedirs(data_dir, exist_ok=True)
        return data_dir
    return os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


_BUNDLE_DIR = _get_bundle_dir()
_DATA_DIR = _get_data_dir()


class Settings(BaseSettings):
    PROJECT_NAME: str = "Hardware-Assisted Removable Media Security Gateway"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"

    # Storage paths
    MOUNT_BASE_DIR: str = "/mnt/source_ro"
    OVERLAY_BASE_DIR: str = "/mnt/overlay_tmp"
    QUARANTINE_DIR: str = os.path.join(_DATA_DIR, "quarantine_storage")
    DATABASE_URL: str = f"sqlite:///{os.path.join(_DATA_DIR, 'gateway_audit.db').replace(os.sep, '/')}"

    # Bundled asset paths
    DASHBOARD_DIR: str = os.path.join(_BUNDLE_DIR, "desktop_ui")
    APP_ICON_PATH: str = os.path.join(
        _BUNDLE_DIR if getattr(sys, "frozen", False) else _DATA_DIR,
        "assets",
        "app_icon.ico",
    )

    # Scanner settings
    CLAMAV_SOCKET: str = "/var/run/clamav/clamd.ctl"
    YARA_RULES_PATH: str = os.path.join(_BUNDLE_DIR, "rules", "yara", "default_rules.yar")

    # Policy scoring thresholds
    TTS_QUARANTINE_THRESHOLD: int = 30
    TTS_BLOCK_THRESHOLD: int = 70

    class Config:
        case_sensitive = True


settings = Settings()

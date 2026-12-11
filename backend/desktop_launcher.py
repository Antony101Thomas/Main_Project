"""Standalone desktop launcher for Hardware Security Gateway."""

import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

# Ensure windowed PyInstaller executables never crash on None stdout/stderr.
if sys.stdout is None or sys.stderr is None:
    log_dir = os.path.join(
        os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
        "HardwareSecurityGateway",
    )
    os.makedirs(log_dir, exist_ok=True)
    log_file = open(os.path.join(log_dir, "gateway.log"), "a", encoding="utf-8")
    if sys.stdout is None:
        sys.stdout = log_file
    if sys.stderr is None:
        sys.stderr = log_file

import uvicorn

from app.core.config import settings
from app.main import app


def _find_available_port(preferred: int = 8000) -> int:
    """Return preferred port if free, otherwise an OS-assigned ephemeral port."""
    for candidate in (preferred, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            try:
                sock.bind(("127.0.0.1", candidate))
                return sock.getsockname()[1]
            except OSError:
                continue
    return preferred


def _wait_for_server(url: str, timeout_seconds: float = 15.0) -> bool:
    """Poll the backend health endpoint until it responds 200 OK."""
    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.15)
    return False


def _ensure_desktop_shortcut_once() -> None:
    """Install app to LocalAppData\\Programs and create Desktop shortcut on first run."""
    if not getattr(sys, "frozen", False):
        return

    local_app_data = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    data_dir = os.path.join(local_app_data, "HardwareSecurityGateway")
    os.makedirs(data_dir, exist_ok=True)

    install_dir = os.path.join(local_app_data, "Programs", "HardwareSecurityGateway")
    os.makedirs(install_dir, exist_ok=True)
    installed_exe = os.path.join(install_dir, "HardwareSecurityGateway.exe")
    current_exe = os.path.abspath(sys.executable)

    try:
        if os.path.normcase(current_exe) != os.path.normcase(installed_exe):
            if not os.path.exists(installed_exe) or os.path.getsize(current_exe) != os.path.getsize(installed_exe):
                shutil.copy2(current_exe, installed_exe)
    except Exception:
        installed_exe = current_exe

    marker = os.path.join(data_dir, ".shortcut_created")
    if os.path.exists(marker):
        return

    try:
        ps_script = (
            "$d=[Environment]::GetFolderPath('Desktop');"
            "$l=Join-Path $d 'Hardware Security Gateway.lnk';"
            "$w=New-Object -ComObject WScript.Shell;"
            "$s=$w.CreateShortcut($l);"
            f"$s.TargetPath='{installed_exe}';"
            f"$s.IconLocation='{installed_exe},0';"
            "$s.Description='Hardware-Assisted Removable Media Security Gateway v1.0.0';"
            "$s.Save()"
        )
        subprocess.run(
            ["powershell.exe", "-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_script],
            check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            timeout=10,
        )
        with open(marker, "w", encoding="utf-8") as f:
            f.write(installed_exe)
    except Exception:
        pass


def main() -> None:
    _ensure_desktop_shortcut_once()
    port = _find_available_port(8000)
    base_url = f"http://127.0.0.1:{port}"
    dashboard_url = f"{base_url}/dashboard/"
    health_url = f"{base_url}{settings.API_V1_STR}/health"

    config = uvicorn.Config(
        app=app,
        host="127.0.0.1",
        port=port,
        log_config=None,
        access_log=False,
    )
    server = uvicorn.Server(config)

    server_thread = threading.Thread(target=server.run, daemon=True)
    server_thread.start()

    if not _wait_for_server(health_url):
        raise RuntimeError("Gateway backend failed to start within timeout.")

    try:
        import webview

        webview.create_window(
            title=f"Hardware Security Gateway v{settings.VERSION}",
            url=dashboard_url,
            width=1360,
            height=860,
            min_size=(1024, 680),
        )
        icon_path = settings.APP_ICON_PATH if os.path.exists(settings.APP_ICON_PATH) else None
        webview.start(icon=icon_path)
    except Exception:
        webbrowser.open(dashboard_url)
        try:
            while server_thread.is_alive():
                time.sleep(0.5)
        except KeyboardInterrupt:
            pass
    finally:
        server.should_exit = True


if __name__ == "__main__":
    main()

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
import re
import socket
import subprocess
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from app.db.database import get_db
from app.db.models import ScanSession, FileRecord, AuditLog

router = APIRouter()

@router.get("/sessions")
def get_recent_sessions(limit: int = 10, db: Session = Depends(get_db)):
    """Returns recent USB scan sessions."""
    sessions = db.query(ScanSession).order_by(ScanSession.created_at.desc()).limit(limit).all()
    return sessions

@router.get("/sessions/{session_id}/records")
def get_session_file_records(session_id: str, db: Session = Depends(get_db)):
    """Returns all per-file scan results for a specific session."""
    records = db.query(FileRecord).filter(FileRecord.session_id == session_id).all()
    return records

@router.get("/audit-logs")
def get_audit_logs(limit: int = 50, db: Session = Depends(get_db)):
    """Returns gateway audit logs."""
    logs = db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(limit).all()
    return logs

@router.get("/health")
def get_system_health():
    """Returns system status and gateway diagnostics."""
    return {
        "status": "ONLINE",
        "appliance": "Raspberry Pi Security Gateway",
        "scanner_status": "READY",
        "clamav": "ACTIVE",
        "yara": "ACTIVE"
    }


def _get_local_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def _probe_gateway(ip: str) -> bool:
    try:
        with urllib.request.urlopen(f"http://{ip}:8000/api/v1/health", timeout=0.6) as r:
            return r.status == 200
    except Exception:
        return False


@router.get("/network/devices")
def discover_wifi_devices():
    """Returns real devices on the same WiFi/LAN subnet via ARP + gateway probe."""
    local_ip = _get_local_ip()
    prefix = ".".join(local_ip.split(".")[:3]) if "." in local_ip else ""
    devices = []

    try:
        out = subprocess.check_output(["arp", "-a"], text=True, stderr=subprocess.DEVNULL, timeout=5)
        for line in out.splitlines():
            m = re.search(r"(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F:-]{17})\s+(\w+)", line)
            if not m:
                continue
            ip, mac, kind = m.group(1), m.group(2), m.group(3)
            if ip.endswith(".255") or ip.startswith("224.") or ip.startswith("239."):
                continue
            if prefix and not ip.startswith(prefix + "."):
                continue
            devices.append({"ip": ip, "mac": mac, "type": kind, "is_gateway": False})
    except Exception:
        pass

    with ThreadPoolExecutor(max_workers=20) as pool:
        flags = list(pool.map(lambda d: _probe_gateway(d["ip"]), devices))
    for d, is_gw in zip(devices, flags):
        d["is_gateway"] = is_gw

    return {"local_ip": local_ip, "devices": devices}

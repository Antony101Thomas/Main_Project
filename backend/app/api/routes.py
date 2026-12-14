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
    """Return the active Wi-Fi adapter's IPv4 address (excluding Ethernet)."""
    try:
        ps = (
            "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { "
            "$a = Get-NetAdapter -InterfaceIndex $_.InterfaceIndex -ErrorAction SilentlyContinue; "
            "$a -and $a.Status -eq 'Up' -and ($a.PhysicalMediaType -eq 'Native 802.11' -or $a.Name -like '*Wi-Fi*') -and $_.IPAddress -notlike '169.254.*' "
            "} | Select-Object -First 1 -ExpandProperty IPAddress)"
        )
        ip = subprocess.check_output(
            ["powershell.exe", "-NoProfile", "-Command", ps],
            text=True,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            timeout=3,
        ).strip()
        if ip:
            return ip
    except Exception:
        pass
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


def _resolve_hostname(ip: str) -> str:
    try:
        old_timeout = socket.getdefaulttimeout()
        socket.setdefaulttimeout(0.4)
        host = socket.gethostbyaddr(ip)[0]
        socket.setdefaulttimeout(old_timeout)
        return host
    except Exception:
        return ""


def _guess_device_type(ip: str, mac: str, hostname: str, is_gateway: bool) -> str:
    m = mac.lower().replace("-", ":")
    h = hostname.lower()
    pi_ouis = ("b8:27:eb", "dc:a6:32", "e4:5f:01", "d8:3a:dd", "2c:cf:67", "28:cd:c1")
    if is_gateway or m.startswith(pi_ouis) or "raspberry" in h or "pi5" in h or "scannerpi" in h:
        return "Raspberry Pi 5"
    if ip.endswith(".1") or "router" in h or "gateway" in h:
        return "Router / Gateway"
    if any(k in h for k in ("iphone", "android", "galaxy", "pixel", "oneplus", "redmi", "phone")):
        return "Phone"
    if any(k in h for k in ("tv", "bravia", "roku", "firetv", "chromecast", "webos", "tizen")):
        return "TV / Media"
    if any(k in h for k in ("desktop", "laptop", "macbook", "pc", "win")):
        return "PC / Laptop"
    return "Network Device"


def _ping_ip(ip: str) -> None:
    try:
        subprocess.run(
            ["ping", "-n", "1", "-w", "200", ip],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            timeout=1,
        )
    except Exception:
        pass


@router.get("/network/devices")
def discover_wifi_devices():
    """Actively sweeps the local /24 subnet, deduplicates ARP entries, and identifies devices."""
    local_ip = _get_local_ip()
    prefix = ".".join(local_ip.split(".")[:3]) if "." in local_ip else ""

    if prefix:
        with ThreadPoolExecutor(max_workers=64) as sweep_pool:
            sweep_pool.map(_ping_ip, [f"{prefix}.{i}" for i in range(1, 255)])

    devices = []
    seen_ips = set()

    try:
        out = subprocess.check_output(["arp", "-a"], text=True, stderr=subprocess.DEVNULL, timeout=5)
        for line in out.splitlines():
            m = re.search(r"(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F:-]{17})\s+(\w+)", line)
            if not m:
                continue
            ip, mac, kind = m.group(1), m.group(2), m.group(3)
            if ip in seen_ips or ip.endswith(".255") or ip.startswith("224.") or ip.startswith("239."):
                continue
            if prefix and not ip.startswith(prefix + "."):
                continue
            seen_ips.add(ip)
            devices.append({"ip": ip, "mac": mac, "type": kind, "is_gateway": False})
    except Exception:
        pass

    with ThreadPoolExecutor(max_workers=20) as pool:
        flags = list(pool.map(lambda d: _probe_gateway(d["ip"]), devices))
        hosts = list(pool.map(lambda d: _resolve_hostname(d["ip"]), devices))

    for d, is_gw, host in zip(devices, flags, hosts):
        d["is_gateway"] = is_gw
        d["name"] = host or d["ip"]
        d["device_type"] = _guess_device_type(d["ip"], d["mac"], host, is_gw)
        d["is_raspberry_pi"] = d["device_type"] == "Raspberry Pi 5"

    return {"local_ip": local_ip, "devices": devices}

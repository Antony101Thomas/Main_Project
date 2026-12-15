document.addEventListener("DOMContentLoaded", () => {
    const STORAGE_KEYS = {
        theme: "gateway-cyber-theme",
        endpoint: "gateway-pi-endpoint",
        token: "gateway-pi-token"
    };

    const DEFAULT_PI_ENDPOINT = "http://100.73.116.65:8000";

    // State
    let gatewayBaseUrl = null;
    let gatewayToken = "";
    let gatewayWs = null;
    let livePollTimer = null;
    let isDemoRunning = false;

    // =========================================================================
    // THEME MANAGEMENT (NOIR / IVORY)
    // =========================================================================

    const btnThemeToggle = document.getElementById("btn-theme-toggle");
    let currentTheme = localStorage.getItem(STORAGE_KEYS.theme) || "dark";

    function applyTheme(theme) {
        currentTheme = theme;
        localStorage.setItem(STORAGE_KEYS.theme, theme);

        const isLight = theme === "light";
        document.body.classList.toggle("light-theme", isLight);
        document.documentElement.setAttribute("data-theme", theme);

        if (btnThemeToggle) {
            const icon = btnThemeToggle.querySelector(".theme-icon");
            const label = btnThemeToggle.querySelector(".theme-text");
            if (icon) icon.textContent = isLight ? "🌙" : "☀️";
            if (label) label.textContent = isLight ? "DARK" : "LIGHT";
        }
    }

    if (btnThemeToggle) {
        btnThemeToggle.addEventListener("click", () => {
            applyTheme(currentTheme === "dark" ? "light" : "dark");
        });
    }
    applyTheme(currentTheme);

    // =========================================================================
    // HELPERS & SCHEMA NORMALIZERS
    // =========================================================================

    function escapeHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function formatAuditTime(ts) {
        if (!ts) return "—";
        const d = new Date(ts);
        return Number.isNaN(d.getTime()) ? escapeHtml(ts) : d.toLocaleString();
    }

    function formatBytes(bytes) {
        const num = Number(bytes);
        if (!Number.isFinite(num) || num < 0) return String(bytes || "—");
        if (num < 1024) return `${num} B`;
        if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
        if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
        return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    function normalizeEndpointUrl(raw) {
        let val = (raw || "").trim().replace(/\/+$/, "");
        if (!val) return "";
        if (!/^https?:\/\//i.test(val)) {
            val = `http://${val}`;
        }
        return val;
    }

    function buildHeaders(extra = {}) {
        const headers = { ...extra };
        if (gatewayToken) {
            headers["Authorization"] = `Bearer ${gatewayToken}`;
        }
        return headers;
    }

    async function apiFetch(path, options = {}, timeoutMs = 4000) {
        if (!gatewayBaseUrl) throw new Error("Gateway not connected");
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const resp = await fetch(`${gatewayBaseUrl}${path}`, {
                ...options,
                headers: buildHeaders(options.headers || {}),
                signal: controller.signal
            });
            return resp;
        } finally {
            clearTimeout(timer);
        }
    }

    function normalizeFileRecord(raw) {
        const path = raw.file_path || raw.rel_path || raw.path || "unknown";
        const action = String(raw.action_taken || raw.verdict || raw.decision || "ALLOW").toUpperCase();
        const score = Number(raw.total_threat_score ?? raw.risk_score ?? raw.score ?? 0);
        const clamav = raw.clamav_result || raw.clamav_verdict || (action === "BLOCK" ? "Signature Match" : "Clean");
        const yara = Array.isArray(raw.yara_hits)
            ? (raw.yara_hits.join(", ") || "None")
            : (raw.yara_hits || raw.yara_matches || "None");
        const reason = raw.reason || (clamav !== "Clean" ? clamav : yara !== "None" ? `YARA: ${yara}` : "Policy Threshold");

        return {
            path,
            name: path.split("/").pop() || path,
            size: typeof raw.file_size === "number" ? formatBytes(raw.file_size) : (raw.file_size || raw.size || "—"),
            sha256: raw.sha256 || raw.hash || "—",
            mime: raw.true_mime || raw.mime_type || raw.type || "application/octet-stream",
            score,
            clamav,
            yara,
            action,
            reason
        };
    }

    function appendLog(type, message) {
        const logContainer = document.getElementById("event-log");
        if (!logContainer) return;
        const entry = document.createElement("div");
        entry.className = `log-entry ${type}`;
        entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        logContainer.appendChild(entry);
        logContainer.scrollTop = logContainer.scrollHeight;
    }

    const btnClearLog = document.getElementById("btn-clear-log");
    if (btnClearLog) {
        btnClearLog.addEventListener("click", () => {
            const logContainer = document.getElementById("event-log");
            if (logContainer) logContainer.innerHTML = "";
        });
    }

    // =========================================================================
    // RENDERING: EXPLORER, TABLES, METRICS & AUDIT
    // =========================================================================

    function renderFileRecordsEverywhere(rawRecords, sourceLabel = "/mnt/source_ro") {
        const records = (Array.isArray(rawRecords) ? rawRecords : []).map(normalizeFileRecord);

        const explorerPath = document.getElementById("explorer-path");
        const explorerBody = document.getElementById("explorer-table-body");
        const resultsBody = document.getElementById("results-table-body");
        const quarantineBody = document.getElementById("quarantine-table-body");

        if (explorerPath) explorerPath.textContent = sourceLabel;

        if (records.length === 0) {
            if (explorerBody) {
                explorerBody.innerHTML = `<tr><td colspan="4" class="text-center" style="padding:26px 12px;color:var(--text-muted);">No removable media mounted on scannerPi. Plug in a USB drive or SD card to inspect contents.</td></tr>`;
            }
            if (resultsBody) {
                resultsBody.innerHTML = `<tr><td colspan="6" class="text-center">No files detected on mounted media yet.</td></tr>`;
            }
            if (quarantineBody) {
                quarantineBody.innerHTML = `<tr><td colspan="4" class="text-center">Quarantine vault is currently clean. No active threats isolated.</td></tr>`;
            }
            return;
        }

        // 1. Hardware File Explorer (Read-Only Overview Table)
        if (explorerBody) {
            explorerBody.innerHTML = records.map((rec) => {
                const dotClass = rec.action === "BLOCK" ? "red" : (rec.action === "QUARANTINE" || rec.action === "UNSCANNED") ? "orange" : "green";
                const badgeClass = rec.action === "BLOCK" ? "block" : (rec.action === "QUARANTINE" || rec.action === "UNSCANNED") ? "quarantine" : "allow";
                return `
                    <tr>
                        <td>
                            <div class="explorer-item-cell" title="${escapeHtml(rec.path)}">
                                <span class="status-dot ${dotClass}"></span>
                                <code>${escapeHtml(rec.path)}</code>
                            </div>
                        </td>
                        <td>${escapeHtml(rec.mime)}</td>
                        <td>${escapeHtml(rec.size)}</td>
                        <td><span class="badge-status ${badgeClass}">${escapeHtml(rec.action)}</span></td>
                    </tr>
                `;
            }).join("");
        }

        // 2. Full File Records Tab
        if (resultsBody) {
            resultsBody.innerHTML = records.map((rec) => {
                const badgeClass = rec.action === "BLOCK" ? "block" : (rec.action === "QUARANTINE" || rec.action === "UNSCANNED") ? "quarantine" : "allow";
                const shortHash = rec.sha256.length > 16 ? `${rec.sha256.substring(0, 16)}...` : rec.sha256;
                return `
                    <tr>
                        <td><code>${escapeHtml(rec.path)}</code></td>
                        <td>${escapeHtml(rec.size)}</td>
                        <td><code>${escapeHtml(shortHash)}</code></td>
                        <td>${escapeHtml(rec.mime)}</td>
                        <td><strong>${escapeHtml(rec.score)}/100</strong></td>
                        <td><span class="badge-status ${badgeClass}">${escapeHtml(rec.action)}</span></td>
                    </tr>
                `;
            }).join("");
        }

        // 3. Quarantine & Blocked Vault Tab
        const isolated = records.filter((r) => r.action === "QUARANTINE" || r.action === "BLOCK");
        if (quarantineBody) {
            if (isolated.length === 0) {
                quarantineBody.innerHTML = `<tr><td colspan="4" class="text-center">Quarantine vault is currently clean. No active threats isolated.</td></tr>`;
            } else {
                quarantineBody.innerHTML = isolated.map((rec) => {
                    const hashPrefix = (rec.sha256 !== "—" && rec.sha256 !== "PENDING_SCAN") ? rec.sha256.substring(0, 12) : "isolated";
                    return `
                        <tr>
                            <td><code>${escapeHtml(rec.name)}</code></td>
                            <td>${escapeHtml(rec.reason)}</td>
                            <td><strong>${escapeHtml(rec.score)}</strong></td>
                            <td><code>/var/lib/media-gateway/quarantine/${escapeHtml(hashPrefix)}_${escapeHtml(rec.name)}</code></td>
                        </tr>
                    `;
                }).join("");
            }
        }
    }

    function updateMetricPods({ sessions = 0, files = 0, quarantined = 0, blocked = 0 }) {
        const elSessions = document.getElementById("metric-sessions");
        const elFiles = document.getElementById("metric-files");
        const elQuarantine = document.getElementById("metric-quarantine");
        const elBlocked = document.getElementById("metric-blocked");

        if (elSessions) elSessions.textContent = String(sessions);
        if (elFiles) elFiles.textContent = String(files);
        if (elQuarantine) elQuarantine.textContent = String(quarantined);
        if (elBlocked) elBlocked.textContent = String(blocked);
    }

    function setAuditDisconnectedState(message = "Connect to Raspberry Pi to load scan reports.") {
        const badge = document.getElementById("audit-connection-badge");
        const sessionsBody = document.getElementById("audit-sessions-body");
        const auditList = document.getElementById("audit-list");
        const auditCount = document.getElementById("audit-log-count");
        const detailBox = document.getElementById("audit-session-detail");
        const detailBody = document.getElementById("audit-detail-body");

        if (badge) badge.textContent = "NOT CONNECTED";
        if (sessionsBody) {
            sessionsBody.innerHTML = `<tr><td colspan="8" class="empty-state">${escapeHtml(message)}</td></tr>`;
        }
        if (auditList) {
            auditList.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
        }
        if (auditCount) auditCount.textContent = "0 ENTRIES";
        if (detailBox) detailBox.classList.add("hidden");
        if (detailBody) detailBody.innerHTML = "";
    }

    async function viewSessionFileReport(sessionId) {
        const detailBox = document.getElementById("audit-session-detail");
        const detailTitle = document.getElementById("audit-detail-title");
        const detailBody = document.getElementById("audit-detail-body");
        if (!gatewayBaseUrl || !detailBox || !detailBody) return;

        if (detailTitle) detailTitle.textContent = `SESSION FILE REPORT — ${sessionId}`;
        detailBody.innerHTML = `<tr><td colspan="6" class="empty-state">Loading file report from Raspberry Pi...</td></tr>`;
        detailBox.classList.remove("hidden");

        try {
            const resp = await apiFetch(`/api/v1/sessions/${encodeURIComponent(sessionId)}/records`);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const rawRecords = await resp.json();
            const records = (Array.isArray(rawRecords) ? rawRecords : []).map(normalizeFileRecord);

            if (records.length === 0) {
                detailBody.innerHTML = `<tr><td colspan="6" class="empty-state">No file records stored for this session.</td></tr>`;
                return;
            }
            detailBody.innerHTML = records.map((rec) => {
                const actionClass = rec.action === "BLOCK" ? "block" : rec.action === "QUARANTINE" ? "quarantine" : "allow";
                return `
                    <tr>
                        <td><code>${escapeHtml(rec.path)}</code></td>
                        <td>${escapeHtml(rec.mime)}</td>
                        <td>${escapeHtml(rec.clamav)}</td>
                        <td>${escapeHtml(rec.yara)}</td>
                        <td>${escapeHtml(rec.score)}</td>
                        <td><span class="badge-status ${actionClass}">${escapeHtml(rec.action)}</span></td>
                    </tr>
                `;
            }).join("");
        } catch (_) {
            detailBody.innerHTML = `<tr><td colspan="6" class="empty-state">Failed to fetch file records from Raspberry Pi.</td></tr>`;
        }
    }

    async function syncAllGatewayData() {
        if (!gatewayBaseUrl) {
            setAuditDisconnectedState();
            return;
        }

        const badge = document.getElementById("audit-connection-badge");
        const sessionsBody = document.getElementById("audit-sessions-body");
        const auditList = document.getElementById("audit-list");
        const auditCount = document.getElementById("audit-log-count");
        const hostLabel = gatewayBaseUrl.replace(/^https?:\/\//i, "");

        if (badge) badge.textContent = `LIVE: ${hostLabel}`;

        try {
            const [liveResp, sessionsResp, logsResp] = await Promise.all([
                apiFetch("/api/v1/live-media"),
                apiFetch("/api/v1/sessions?limit=20"),
                apiFetch("/api/v1/audit-logs?limit=50")
            ]);

            const liveMedia = liveResp.ok ? await liveResp.json() : { mounted: false, files: [] };
            const sessions = sessionsResp.ok ? await sessionsResp.json() : [];
            const logs = logsResp.ok ? await logsResp.json() : [];

            let totalFiles = 0;
            let totalThreats = 0;
            if (Array.isArray(sessions)) {
                sessions.forEach((s) => {
                    totalFiles += Number(s.files_scanned || 0);
                    totalThreats += Number(s.threats_detected || 0);
                });
            }

            // Priority 1: Show currently plugged-in storage device contents if mounted
            if (liveMedia.mounted && Array.isArray(liveMedia.files)) {
                const norm = liveMedia.files.map(normalizeFileRecord);
                const qCount = norm.filter((r) => r.action === "QUARANTINE").length;
                const bCount = norm.filter((r) => r.action === "BLOCK").length;

                renderFileRecordsEverywhere(liveMedia.files, `${liveMedia.mount_path} [LIVE MOUNT]`);
                updateMetricPods({
                    sessions: Math.max(sessions.length, 1),
                    files: liveMedia.files.length,
                    quarantined: qCount,
                    blocked: bCount
                });
            } else if (Array.isArray(sessions) && sessions.length > 0 && sessions[0].id) {
                // Priority 2: Fall back to latest completed session records in SQLite
                const latestSession = sessions[0];
                const recResp = await apiFetch(`/api/v1/sessions/${encodeURIComponent(latestSession.id)}/records`);
                const latestRecords = recResp.ok ? await recResp.json() : [];
                const norm = (Array.isArray(latestRecords) ? latestRecords : []).map(normalizeFileRecord);

                renderFileRecordsEverywhere(
                    latestRecords,
                    `/mnt/source_ro [${latestSession.device_name || latestSession.id}]`
                );
                updateMetricPods({
                    sessions: sessions.length,
                    files: totalFiles || norm.length,
                    quarantined: norm.filter((r) => r.action === "QUARANTINE").length,
                    blocked: norm.filter((r) => r.action === "BLOCK").length || totalThreats
                });
            } else {
                renderFileRecordsEverywhere([], "/mnt/media-gateway [NO MEDIA PLUGGED IN]");
                updateMetricPods({ sessions: 0, files: 0, quarantined: 0, blocked: 0 });
            }

            // Render Audit Sessions Table
            if (sessionsBody) {
                if (!Array.isArray(sessions) || sessions.length === 0) {
                    sessionsBody.innerHTML = `<tr><td colspan="8" class="empty-state">Connected to Raspberry Pi — no completed scan sessions in SQLite yet.</td></tr>`;
                } else {
                    sessionsBody.innerHTML = sessions.map((s) => {
                        const status = String(s.status || "UNKNOWN").toUpperCase();
                        const threats = Number(s.threats_detected || 0);
                        const statusClass = threats > 0 ? "block" : status === "COMPLETED" ? "allow" : "quarantine";
                        return `
                            <tr>
                                <td><code>${escapeHtml(s.id)}</code></td>
                                <td>${escapeHtml(s.device_name || "Removable Media")}</td>
                                <td>${escapeHtml(s.filesystem_type || "—")}</td>
                                <td>${escapeHtml(s.files_scanned ?? 0)}</td>
                                <td>${escapeHtml(threats)}</td>
                                <td><span class="badge-status ${statusClass}">${escapeHtml(status)}</span></td>
                                <td>${formatAuditTime(s.completed_at || s.created_at)}</td>
                                <td><button type="button" class="btn-cyber-ghost btn-view-session-report" data-session-id="${escapeHtml(s.id)}" style="padding:4px 10px;font-size:0.72rem;">VIEW REPORT</button></td>
                            </tr>
                        `;
                    }).join("");

                    sessionsBody.querySelectorAll(".btn-view-session-report").forEach((btn) => {
                        btn.addEventListener("click", () => {
                            const sid = btn.getAttribute("data-session-id");
                            if (sid) viewSessionFileReport(sid);
                        });
                    });
                }
            }

            // Render WAL Audit Logs
            if (auditList) {
                if (!Array.isArray(logs) || logs.length === 0) {
                    auditList.innerHTML = `<div class="empty-state">Connected to Raspberry Pi — no WAL audit log entries recorded yet.</div>`;
                    if (auditCount) auditCount.textContent = "0 ENTRIES";
                } else {
                    if (auditCount) auditCount.textContent = `${logs.length} ${logs.length === 1 ? "ENTRY" : "ENTRIES"}`;
                    auditList.innerHTML = logs.map((l) => {
                        const sev = String(l.severity || "INFO").toUpperCase();
                        const sevStyle = (sev === "CRITICAL" || sev === "ERROR")
                            ? "background:var(--crimson-subtle);color:var(--crimson-threat);border:1px solid var(--crimson-threat);"
                            : sev === "WARNING"
                            ? "background:var(--amber-subtle);color:var(--amber-hazard);border:1px solid var(--amber-hazard);"
                            : "";
                        return `
                            <div class="audit-item">
                                <span class="badge info" style="${sevStyle}">${escapeHtml(l.event_type || sev)}</span>
                                <span style="flex:1;">${escapeHtml(l.message || "")}</span>
                                <small style="font-family:var(--font-mono);opacity:0.7;white-space:nowrap;">${formatAuditTime(l.timestamp)}</small>
                            </div>
                        `;
                    }).join("");
                }
            }
        } catch (err) {
            setAuditDisconnectedState(`Unable to reach Raspberry Pi at ${hostLabel}.`);
            appendLog("warning", `[SYNC ERROR] ${err.message || "Failed to fetch Pi state"}`);
        }
    }

    // =========================================================================
    // GATEWAY CONNECTION MODAL & WEBSOCKET LINK
    // =========================================================================

    const connectModal = document.getElementById("connect-modal");
    const btnScanProjectM = document.getElementById("btn-scan-project-m");
    const btnCloseConnectModal = document.getElementById("btn-close-connect-modal");
    const btnCancelConnect = document.getElementById("btn-cancel-connect");
    const connectForm = document.getElementById("gateway-connect-form");
    const endpointInput = document.getElementById("gateway-endpoint-input");
    const tokenInput = document.getElementById("gateway-token-input");
    const mixedContentWarning = document.getElementById("mixed-content-warning");
    const connectModalStatus = document.getElementById("connect-modal-status");
    const btnConnectSubmit = document.getElementById("btn-connect-submit");
    const sidebarBeacon = document.getElementById("sidebar-beacon");
    const sidebarConnStatus = document.getElementById("sidebar-conn-status");
    const deviceBadge = document.getElementById("device-badge");
    const wsLiveBadge = document.getElementById("ws-live-badge");

    function checkMixedContentWarning(url) {
        if (!mixedContentWarning) return;
        const pageIsHttps = window.location

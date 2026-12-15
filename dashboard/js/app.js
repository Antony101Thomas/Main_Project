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
        const pageIsHttps = window.location.protocol === "https:";
        const targetIsHttp = /^http:\/\//i.test(url);
        if (pageIsHttps && targetIsHttp) {
            mixedContentWarning.textContent =
                "[BROWSER SECURITY] You are viewing this dashboard over HTTPS (GitHub Pages), so browsers block plain http:// requests. Use a Tailscale HTTPS URL (https://scannerpi.<tailnet>.ts.net) or open dashboard/index.html locally.";
            mixedContentWarning.classList.remove("hidden");
        } else {
            mixedContentWarning.classList.add("hidden");
        }
    }

    function openConnectModal() {
        if (!connectModal) return;
        const savedUrl = localStorage.getItem(STORAGE_KEYS.endpoint) || DEFAULT_PI_ENDPOINT;
        const savedToken = localStorage.getItem(STORAGE_KEYS.token) || "";
        if (endpointInput) endpointInput.value = savedUrl;
        if (tokenInput) tokenInput.value = savedToken;
        if (connectModalStatus) connectModalStatus.classList.add("hidden");
        checkMixedContentWarning(savedUrl);
        connectModal.classList.remove("hidden");
    }

    function closeConnectModal() {
        if (connectModal) connectModal.classList.add("hidden");
    }

    if (endpointInput) {
        endpointInput.addEventListener("input", () => {
            checkMixedContentWarning(normalizeEndpointUrl(endpointInput.value));
        });
    }

    document.querySelectorAll(".preset-endpoint-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const url = btn.getAttribute("data-url") || "";
            if (endpointInput) {
                endpointInput.value = url;
                checkMixedContentWarning(url);
            }
        });
    });

    function setConnectionUiState(connected, hostLabel = "") {
        if (btnScanProjectM) {
            btnScanProjectM.textContent = connected ? "⏏️ DISCONNECT PI" : "🔗 CONNECT PI";
        }
        if (sidebarBeacon) {
            sidebarBeacon.classList.toggle("online", connected);
        }
        if (sidebarConnStatus) {
            sidebarConnStatus.innerHTML = connected
                ? `LINK: <strong>${escapeHtml(hostLabel)}</strong>`
                : `LINK: <strong>STANDBY</strong>`;
        }
        if (deviceBadge) {
            deviceBadge.textContent = connected ? `LIVE: ${hostLabel}` : "NO GATEWAY LINKED";
        }
        if (wsLiveBadge) {
            wsLiveBadge.textContent = connected ? "CONNECTED" : "IDLE";
        }
    }

    function disconnectGateway() {
        if (livePollTimer) {
            clearInterval(livePollTimer);
            livePollTimer = null;
        }
        if (gatewayWs) {
            try { gatewayWs.close(); } catch (_) {}
            gatewayWs = null;
        }
        gatewayBaseUrl = null;
        setConnectionUiState(false);
        setAuditDisconnectedState();
        appendLog("info", "[DISCONNECT] Unlinked from Raspberry Pi gateway.");
    }

    function connectWebSocketAndSync(baseUrl) {
        gatewayBaseUrl = baseUrl;
        const hostLabel = baseUrl.replace(/^https?:\/\//i, "");
        setConnectionUiState(true, hostLabel);

        if (gatewayWs) {
            try { gatewayWs.close(); } catch (_) {}
        }

        const wsProto = baseUrl.startsWith("https://") ? "wss://" : "ws://";
        const tokenQuery = gatewayToken ? `?token=${encodeURIComponent(gatewayToken)}` : "";
        const wsUrl = `${wsProto}${hostLabel}/ws/scan-events${tokenQuery}`;

        try {
            gatewayWs = new WebSocket(wsUrl);
            gatewayWs.onopen = () => {
                if (wsLiveBadge) wsLiveBadge.textContent = "WS LIVE";
                appendLog("success", `[WS LIVE] Telemetry stream connected (${wsUrl})`);
            };
            gatewayWs.onmessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    const evType = String(msg.type || "EVENT");
                    const data = msg.data || {};
                    appendLog("info", `[PI: ${evType}] ${JSON.stringify(data)}`);

                    if (typeof data.stage === "number") {
                        updateStageStepper(data.stage);
                    }
                    if (/scan|audit|complete|policy|record/i.test(evType)) {
                        syncAllGatewayData();
                    }
                } catch (_) {
                    appendLog("info", `[PI EVENT] ${event.data}`);
                }
            };
            gatewayWs.onclose = () => {
                if (gatewayBaseUrl && wsLiveBadge) {
                    wsLiveBadge.textContent = "POLLING";
                }
            };
            gatewayWs.onerror = () => {
                appendLog("warning", `[WS] Telemetry socket unavailable on ${wsUrl}; using REST sync.`);
            };
        } catch (_) {}

        syncAllGatewayData();
        if (livePollTimer) clearInterval(livePollTimer);
        livePollTimer = setInterval(syncAllGatewayData, 4000);
    }

    if (btnScanProjectM) {
        btnScanProjectM.addEventListener("click", () => {
            if (gatewayBaseUrl) {
                disconnectGateway();
            } else {
                openConnectModal();
            }
        });
    }

    if (btnCloseConnectModal) btnCloseConnectModal.addEventListener("click", closeConnectModal);
    if (btnCancelConnect) btnCancelConnect.addEventListener("click", closeConnectModal);
    if (connectModal) {
        connectModal.addEventListener("click", (e) => {
            if (e.target === connectModal) closeConnectModal();
        });
    }

    if (connectForm) {
        connectForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const normalizedUrl = normalizeEndpointUrl(endpointInput ? endpointInput.value : "");
            if (!normalizedUrl) return;

            gatewayToken = tokenInput ? tokenInput.value.trim() : "";
            const btnText = btnConnectSubmit ? btnConnectSubmit.querySelector(".btn-text") : null;
            const btnSpinner = btnConnectSubmit ? btnConnectSubmit.querySelector(".btn-spinner") : null;

            if (btnConnectSubmit) btnConnectSubmit.disabled = true;
            if (btnText) btnText.textContent = "PROBING HEALTH...";
            if (btnSpinner) btnSpinner.classList.remove("hidden");

            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 3500);
                const resp = await fetch(`${normalizedUrl}/api/v1/health`, {
                    headers: buildHeaders(),
                    signal: controller.signal
                });
                clearTimeout(timer);

                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                const health = await resp.json();

                localStorage.setItem(STORAGE_KEYS.endpoint, normalizedUrl);
                localStorage.setItem(STORAGE_KEYS.token, gatewayToken);

                appendLog(
                    "success",
                    `[PAIRED] ${health.appliance || "scannerpi"} (${normalizedUrl}) | Status: ${health.status || "ONLINE"}`
                );
                closeConnectModal();
                connectWebSocketAndSync(normalizedUrl);
            } catch (err) {
                if (connectModalStatus) {
                    connectModalStatus.className = "cyber-alert error";
                    connectModalStatus.textContent = `[UNREACHABLE] Could not reach ${normalizedUrl}/api/v1/health (${err.name === "AbortError" ? "Timeout" : err.message}). Ensure Tailscale is up and the Pi API service is running.`;
                    connectModalStatus.classList.remove("hidden");
                }
            } finally {
                if (btnConnectSubmit) btnConnectSubmit.disabled = false;
                if (btnText) btnText.textContent = "VERIFY & PAIR";
                if (btnSpinner) btnSpinner.classList.add("hidden");
            }
        });
    }

    // =========================================================================
    // TAB NAVIGATION & AUDIT CONTROLS
    // =========================================================================

    const navLinks = document.querySelectorAll(".nav-link");
    const tabContents = document.querySelectorAll(".tab-content");
    const pageTitle = document.getElementById("page-title");

    navLinks.forEach((link) => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const tabId = link.getAttribute("data-tab");

            navLinks.forEach((l) => l.classList.remove("active"));
            tabContents.forEach((t) => t.classList.remove("active"));

            link.classList.add("active");
            const targetTab = document.getElementById(`tab-${tabId}`);
            if (targetTab) targetTab.classList.add("active");

            const linkText = link.querySelector(".nav-text")
                ? link.querySelector(".nav-text").textContent
                : link.textContent.trim();
            if (pageTitle) pageTitle.textContent = linkText;

            if (tabId === "audit" && gatewayBaseUrl) {
                syncAllGatewayData();
            }
        });
    });

    const btnRefreshAudit = document.getElementById("btn-refresh-audit");
    if (btnRefreshAudit) {
        btnRefreshAudit.addEventListener("click", () => {
            syncAllGatewayData();
        });
    }

    const btnCloseAuditDetail = document.getElementById("btn-close-audit-detail");
    if (btnCloseAuditDetail) {
        btnCloseAuditDetail.addEventListener("click", () => {
            const detailBox = document.getElementById("audit-session-detail");
            if (detailBox) detailBox.classList.add("hidden");
        });
    }

    // =========================================================================
    // 9-STAGE CIRCUIT STEPPER & LOCAL SIMULATION
    // =========================================================================

    function formatStageNum(num) {
        return num < 10 ? `0${num}` : `${num}`;
    }

    function updateStageStepper(activeStageNum) {
        for (let i = 1; i <= 9; i++) {
            const node = document.getElementById(`stage-node-${i}`);
            const connector = document.getElementById(`connector-${i}`);

            if (node) {
                node.classList.remove("active", "completed");
                const circle = node.querySelector(".node-circle");
                if (i < activeStageNum) {
                    node.classList.add("completed");
                    if (circle) circle.textContent = "✓";
                } else if (i === activeStageNum) {
                    node.classList.add("active");
                    if (circle) circle.textContent = formatStageNum(i);
                } else if (circle) {
                    circle.textContent = formatStageNum(i);
                }
            }

            if (connector) {
                connector.classList.remove("active", "completed");
                if (i < activeStageNum) {
                    connector.classList.add("completed");
                } else if (i === activeStageNum) {
                    connector.classList.add("active");
                }
            }
        }
    }

    const btnRunDemo = document.getElementById("btn-run-demo");
    if (btnRunDemo) {
        btnRunDemo.addEventListener("click", () => {
            if (!isDemoRunning) runFullDemoScan();
        });
    }

    function runFullDemoScan() {
        isDemoRunning = true;
        if (btnRunDemo) {
            btnRunDemo.disabled = true;
            btnRunDemo.textContent = "⏳ SIMULATING...";
        }

        const progressBar = document.getElementById("scan-progress-bar");
        const statusText = document.getElementById("scan-status-text");
        const scanBadge = document.getElementById("scan-badge");
        const auditList = document.getElementById("audit-list");

        if (scanBadge) {
            scanBadge.textContent = "STATUS: INSPECTING [STAGE 01]";
            scanBadge.className = "scan-state-badge active";
        }

        const mockFiles = [
            { file_path: "/mnt/source_ro/project_proposal.pdf", file_size: 1468006, sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", true_mime: "application/pdf", total_threat_score: 0, action_taken: "ALLOW" },
            { file_path: "/mnt/source_ro/system_architecture.png", file_size: 2936012, sha256: "8f4e3c2b1a0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4", true_mime: "image/png", total_threat_score: 5, action_taken: "ALLOW" },
            { file_path: "/mnt/source_ro/encrypted_backup.zip", file_size: 19398656, sha256: "7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8", true_mime: "application/zip", total_threat_score: 45, action_taken: "QUARANTINE", reason: "Extension Mismatch / Suspect Archive Depth" },
            { file_path: "/mnt/source_ro/firmware_update.exe", file_size: 4404019, sha256: "27c346894c0a525287b32524a87c1d7e2e850b6a95f5c9e1e2d3c4b5a6f7e8d", true_mime: "application/x-dosexec", total_threat_score: 100, action_taken: "BLOCK", reason: "ClamAV Signature Hit: Win32.Trojan.Agent-1049" }
        ];

        const processedSoFar = [];

        updateStageStepper(1);
        appendLog("info", "[SIMULATION: STAGE 01] udev registered removable media insertion. Session #SIM-9041 created.");

        setTimeout(() => {
            updateStageStepper(2);
            if (scanBadge) scanBadge.textContent = "STATUS: INSPECTING [STAGE 02]";
            appendLog("info", "[SIMULATION: STAGE 02] Partition mounted read-only (ro,nosuid,nodev,noexec).");
        }, 500);

        setTimeout(() => {
            updateStageStepper(3);
            if (scanBadge) scanBadge.textContent = "STATUS: INSPECTING [STAGE 03]";
            appendLog("info", "[SIMULATION: STAGE 03] Single-pass staging copy + SHA-256 hashing completed; media unmounted.");
        }, 1000);

        let step = 0;
        const totalSteps = mockFiles.length;

        const interval = setInterval(() => {
            step++;
            const pct = Math.round((step / totalSteps) * 100);
            const currentFile = mockFiles[step - 1];
            processedSoFar.push(currentFile);

            const activeStage = Math.min(3 + step, 8);
            updateStageStepper(activeStage);

            if (scanBadge) scanBadge.textContent = `STATUS: INSPECTING [STAGE 0${activeStage}]`;
            if (progressBar) progressBar.style.width = `${pct}%`;
            if (statusText) statusText.textContent = `Evaluating Heuristics (${pct}%): Stage 0${activeStage}/09 - ${currentFile.file_path}`;

            renderFileRecordsEverywhere(processedSoFar, "/mnt/source_ro [SIMULATION #SIM-9041]");

            const qCount = processedSoFar.filter((f) => f.action_taken === "QUARANTINE").length;
            const bCount = processedSoFar.filter((f) => f.action_taken === "BLOCK").length;
            updateMetricPods({
                sessions: 1,
                files: processedSoFar.length,
                quarantined: qCount,
                blocked: bCount
            });

            if (currentFile.action_taken === "ALLOW") {
                appendLog("success", `[ALLOW] Verified benign: ${currentFile.file_path} (TTS = ${currentFile.total_threat_score})`);
            } else if (currentFile.action_taken === "QUARANTINE") {
                appendLog("warning", `[QUARANTINE] Isolated (${currentFile.reason}): ${currentFile.file_path}`);
            } else {
                appendLog("danger", `[BLOCK] Threat neutralized (${currentFile.reason}): ${currentFile.file_path}`);
            }

            if (step >= totalSteps) {
                clearInterval(interval);
                setTimeout(() => {
                    updateStageStepper(9);
                    isDemoRunning = false;
                    if (btnRunDemo) {
                        btnRunDemo.disabled = false;
                        btnRunDemo.textContent = "▶ SIMULATE SCAN";
                    }
                    if (statusText) statusText.textContent = "✅ Stage 09 Complete - Audit ledger sealed in SQLite WAL";
                    if (scanBadge) {
                        scanBadge.textContent = "AUDIT COMPLETE // ARMED";
                        scanBadge.className = "scan-state-badge";
                    }
                    appendLog("info", "[SIMULATION: STAGE 09] Session audit ledger committed to SQLite WAL.");

                    if (auditList) {
                        const auditEntry = document.createElement("div");
                        auditEntry.className = "audit-item";
                        auditEntry.innerHTML = `<span class="badge info">SIMULATION</span> <span>[Session #SIM-9041] 4 objects inspected (2 ALLOW, 1 QUARANTINE, 1 BLOCK)</span>`;
                        auditList.prepend(auditEntry);
                    }
                }, 700);
            }
        }, 900);
    }

    window.runFullDemoScan = runFullDemoScan;
});

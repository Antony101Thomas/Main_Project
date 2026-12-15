document.addEventListener("DOMContentLoaded", () => {
    // UI Containers
    const loginPage = document.getElementById("login-page");
    const landingPage = document.getElementById("landing-page");
    const dashboardApp = document.getElementById("dashboard-app");
    const interfaceSelection = document.getElementById("interface-selection");
    const detectionRadar = document.getElementById("detection-radar");
    const radarStatusText = document.getElementById("radar-status-text");
    const discoveredDevice = document.getElementById("discovered-device");
    const deviceIcon = document.getElementById("device-icon");
    const deviceName = document.getElementById("device-name");
    const deviceDetails = document.getElementById("device-details");
    const btnOpenDashboard = document.getElementById("btn-open-dashboard");
    const btnSwitchDevice = document.getElementById("btn-switch-device");
    const btnRunDemo = document.getElementById("btn-run-demo");
    const deviceBadge = document.getElementById("device-badge");

    // Login Form Elements
    const loginForm = document.getElementById("login-form");
    const loginEmail = document.getElementById("login-email");
    const loginPassword = document.getElementById("login-password");
    const emailValidIcon = document.getElementById("email-valid-icon");
    const emailStatusLabel = document.getElementById("email-status-label");
    const btnTogglePassword = document.getElementById("btn-toggle-password");
    const eyeIcon = document.getElementById("eye-icon");
    const btnLoginSubmit = document.getElementById("btn-login-submit");
    const loginAlert = document.getElementById("login-alert");
    const btnAutofillCreds = document.getElementById("btn-autofill-creds");
    const linkForgotPassword = document.getElementById("link-forgot-password");

    // Password Reset Modal Elements
    const resetModal = document.getElementById("reset-modal");
    const btnCloseResetModal = document.getElementById("btn-close-reset-modal");
    const btnCancelReset = document.getElementById("btn-cancel-reset");
    const btnSendResetPin = document.getElementById("btn-send-reset-pin");
    const resetEmail = document.getElementById("reset-email");
    const resetStatus = document.getElementById("reset-status");

    // Session Management Elements
    const btnLockSession = document.getElementById("btn-lock-session");
    const btnAdminLogout = document.getElementById("btn-admin-logout");
    const btnSidebarLogout = document.getElementById("btn-sidebar-logout");
    const sidebarUserEmail = document.getElementById("sidebar-user-email");

    // Nav Links & Tabs
    const navLinks = document.querySelectorAll(".nav-link");
    const tabContents = document.querySelectorAll(".tab-content");
    const pageTitle = document.getElementById("page-title");

    let currentSelectedType = "usb";
    let activeConnectionData = null;

    // =========================================================================
    // THEME MANAGEMENT (LIGHT / DARK CYBER HUD)
    // =========================================================================

    const btnFloatingThemeToggle = document.getElementById("btn-floating-theme-toggle");
    const btnThemeToggle = document.getElementById("btn-theme-toggle");

    let currentTheme = localStorage.getItem("gateway-cyber-theme") || "dark";

    function applyTheme(theme) {
        currentTheme = theme;
        localStorage.setItem("gateway-cyber-theme", theme);

        const isLight = theme === "light";
        document.body.classList.toggle("light-theme", isLight);
        document.documentElement.setAttribute("data-theme", theme);

        // Update floating toggle button
        if (btnFloatingThemeToggle) {
            const icon = btnFloatingThemeToggle.querySelector(".theme-toggle-icon");
            const label = btnFloatingThemeToggle.querySelector(".theme-toggle-label");
            if (icon) icon.textContent = isLight ? "🌙" : "☀️";
            if (label) label.textContent = isLight ? "DARK MODE" : "LIGHT MODE";
        }

        // Update header toggle button
        if (btnThemeToggle) {
            const icon = btnThemeToggle.querySelector(".theme-icon");
            const label = btnThemeToggle.querySelector(".theme-text");
            if (icon) icon.textContent = isLight ? "🌙" : "☀️";
            if (label) label.textContent = isLight ? "DARK" : "LIGHT";
        }
    }

    function toggleTheme() {
        applyTheme(currentTheme === "dark" ? "light" : "dark");
    }

    if (btnFloatingThemeToggle) {
        btnFloatingThemeToggle.addEventListener("click", toggleTheme);
    }
    if (btnThemeToggle) {
        btnThemeToggle.addEventListener("click", toggleTheme);
    }

    // Apply saved theme on initial load
    applyTheme(currentTheme);

    // =========================================================================
    // CYBER ACCESS CLEARANCE & AUTHENTICATION
    // =========================================================================

    function isValidEmail(val) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
    }

    // Real-time Email Validation with Holographic Badge Update
    if (loginEmail && emailValidIcon) {
        const checkEmailInput = () => {
            if (isValidEmail(loginEmail.value)) {
                emailValidIcon.classList.remove("hidden");
                if (emailStatusLabel) {
                    emailStatusLabel.textContent = "IDENTITY VALIDATED";
                    emailStatusLabel.style.color = "var(--emerald-neon)";
                }
            } else {
                emailValidIcon.classList.add("hidden");
                if (emailStatusLabel) {
                    emailStatusLabel.textContent = "AWAITING CREDENTIAL";
                    emailStatusLabel.style.color = "var(--cyan-neon)";
                }
            }
        };

        loginEmail.addEventListener("input", checkEmailInput);
        // Initial check if pre-filled
        checkEmailInput();
    }

    // Toggle Password Visibility with Morphing Cyber Eye Icon
    let isPasswordRevealed = false;
    if (btnTogglePassword && loginPassword && eyeIcon) {
        btnTogglePassword.addEventListener("click", () => {
            isPasswordRevealed = !isPasswordRevealed;
            loginPassword.type = isPasswordRevealed ? "text" : "password";

            if (isPasswordRevealed) {
                // Eye-Off Icon
                eyeIcon.innerHTML = `
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path>
                    <line x1="1" y1="1" x2="23" y2="23"></line>
                `;
                btnTogglePassword.style.color = "var(--cyan-neon)";
            } else {
                // Normal Eye Icon
                eyeIcon.innerHTML = `
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                `;
                btnTogglePassword.style.color = "var(--text-dim)";
            }
        });
    }

    // Demo Autofill Button with Feedback
    if (btnAutofillCreds && loginEmail && loginPassword) {
        btnAutofillCreds.addEventListener("click", () => {
            loginEmail.value = "admin@gateway.sec";
            loginPassword.value = "admin123";
            if (emailValidIcon) emailValidIcon.classList.remove("hidden");
            if (emailStatusLabel) {
                emailStatusLabel.textContent = "DEMO PRESET LOADED";
                emailStatusLabel.style.color = "var(--emerald-neon)";
            }
            showLoginAlert("success", "[SYSTEM] Demo security clearance loaded. Initialize access to proceed.");
        });
    }

    function showLoginAlert(type, message) {
        if (!loginAlert) return;
        loginAlert.className = `cyber-alert ${type}`;
        loginAlert.textContent = message;
        loginAlert.classList.remove("hidden");
    }

    // Login Form Submit Handling
    if (loginForm) {
        loginForm.addEventListener("submit", (e) => {
            e.preventDefault();
            const email = loginEmail.value.trim();
            const password = loginPassword.value;

            if (!isValidEmail(email)) {
                showLoginAlert("error", "[ERROR 401] Invalid operator format. Verification aborted.");
                loginEmail.focus();
                return;
            }

            if (!password || password.length < 4) {
                showLoginAlert("error", "[ERROR 403] Security token length insufficient (min 4 characters required).");
                loginPassword.focus();
                return;
            }

            // Interactive Button Loading State
            btnLoginSubmit.disabled = true;
            const btnText = btnLoginSubmit.querySelector(".btn-text");
            const btnSpinner = btnLoginSubmit.querySelector(".btn-spinner");
            if (btnText) btnText.textContent = "VERIFYING CRYPTOGRAPHIC TOKEN...";
            if (btnSpinner) btnSpinner.classList.remove("hidden");

            // Simulate verification delay
            setTimeout(() => {
                if (btnText) btnText.textContent = "INITIALIZE GATEWAY ACCESS";
                if (btnSpinner) btnSpinner.classList.add("hidden");
                btnLoginSubmit.disabled = false;

                // Update session state in dashboard
                if (sidebarUserEmail) {
                    sidebarUserEmail.textContent = email;
                }

                showLoginAlert("success", "[CLEARED] Clearance Level 4 Verified. Mounting peripheral bus...");

                // Smooth fade-out and transition to Gateway Connection screen
                setTimeout(() => {
                    loginPage.classList.add("fade-out");
                    setTimeout(() => {
                        loginPage.classList.add("hidden");
                        landingPage.classList.remove("hidden");
                        loginAlert.classList.add("hidden");
                    }, 450);
                }, 500);
            }, 850);
        });
    }

    // Forgot Password Modal Handlers
    if (linkForgotPassword && resetModal) {
        linkForgotPassword.addEventListener("click", (e) => {
            e.preventDefault();
            resetModal.classList.remove("hidden");
            if (resetStatus) resetStatus.classList.add("hidden");
        });

        const hideResetModal = () => {
            resetModal.classList.add("hidden");
        };

        if (btnCloseResetModal) btnCloseResetModal.addEventListener("click", hideResetModal);
        if (btnCancelReset) btnCancelReset.addEventListener("click", hideResetModal);

        resetModal.addEventListener("click", (e) => {
            if (e.target === resetModal) hideResetModal();
        });

        if (btnSendResetPin && resetEmail && resetStatus) {
            btnSendResetPin.addEventListener("click", () => {
                const email = resetEmail.value.trim();
                if (!isValidEmail(email)) {
                    resetStatus.className = "reset-status error";
                    resetStatus.textContent = "[ALERT] Invalid operator identifier.";
                    resetStatus.classList.remove("hidden");
                    return;
                }

                btnSendResetPin.disabled = true;
                btnSendResetPin.textContent = "GENERATING TOKEN...";

                setTimeout(() => {
                    btnSendResetPin.disabled = false;
                    btnSendResetPin.textContent = "GENERATE OVERRIDE TOKEN";
                    resetStatus.className = "reset-status success";
                    resetStatus.innerHTML = `Isolated override token issued for <strong>${email}</strong>: <code>#AUTH-TOKEN-7729</code>`;
                    resetStatus.classList.remove("hidden");
                }, 750);
            });
        }
    }

    // Session Locking / Logout Handler
    function lockGatewaySession() {
        dashboardApp.classList.add("hidden");
        loginPage.classList.remove("hidden");
        loginPage.classList.remove("fade-out");
        interfaceSelection.classList.remove("hidden");
        detectionRadar.classList.add("hidden");
    }

    if (btnLockSession) btnLockSession.addEventListener("click", lockGatewaySession);
    if (btnAdminLogout) btnAdminLogout.addEventListener("click", lockGatewaySession);
    if (btnSidebarLogout) btnSidebarLogout.addEventListener("click", lockGatewaySession);

    // =========================================================================
    // PERIPHERAL PROTOCOL INTERFACING
    // =========================================================================

    const connectionPresets = {
        usb: {
            icon: "🔌",
            name: "Wired USB Direct Channel (USB-A / USB-C)",
            details: "Protocol: OTG Direct Bus | Transfer: High-Speed 480 Mbps | Jitter: < 1ms",
            badge: "⚡ WIRED USB GATEWAY [480 Mbps]"
        },
        wifi: {
            icon: "📶",
            name: "Encrypted WiFi-6 Network Channel",
            details: "Protocol: 802.11ax / WPA3-SAE Hardware Handshake | Band: 5 GHz | Latency: 4ms",
            badge: "📶 ENCRYPTED WIFI-6 [WPA3-SAE]"
        }
    };

    // Handle Interface Card Click
    const interfaceCards = document.querySelectorAll(".cyber-interface-tile");
    interfaceCards.forEach(card => {
        card.addEventListener("click", () => {
            currentSelectedType = card.getAttribute("data-type");
            startGatewayConnection(currentSelectedType);
        });
    });

    let gatewayBaseUrl = null;
    let gatewayWs = null;

    function normalizeHost(raw) {
        let host = (raw || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
        if (!host) return "";
        if (!host.includes(":")) host += ":8000";
        return host;
    }

    async function probeGatewayHealth(host, timeoutMs = 1500) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const resp = await fetch(`http://${host}/api/v1/health`, { signal: controller.signal });
            if (!resp.ok) return null;
            const data = await resp.json();
            return { host, data };
        } catch (_) {
            return null;
        } finally {
            clearTimeout(timer);
        }
    }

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

    async function viewSessionFileReport(baseUrl, sessionId) {
        const detailBox = document.getElementById("audit-session-detail");
        const detailTitle = document.getElementById("audit-detail-title");
        const detailBody = document.getElementById("audit-detail-body");
        if (!baseUrl || !detailBox || !detailBody) return;

        if (detailTitle) detailTitle.textContent = `SESSION FILE REPORT — ${sessionId}`;
        detailBody.innerHTML = `<tr><td colspan="6" class="empty-state">Loading file report from Raspberry Pi...</td></tr>`;
        detailBox.classList.remove("hidden");

        try {
            const resp = await fetch(`${baseUrl}/api/v1/sessions/${encodeURIComponent(sessionId)}/records`);
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const records = await resp.json();
            if (!Array.isArray(records) || records.length === 0) {
                detailBody.innerHTML = `<tr><td colspan="6" class="empty-state">No file records stored for this session.</td></tr>`;
                return;
            }
            detailBody.innerHTML = records.map((rec) => {
                const action = String(rec.action_taken || "ALLOW").toUpperCase();
                const actionClass = action === "BLOCK" ? "block" : action === "QUARANTINE" ? "quarantine" : "allow";
                return `
                    <tr>
                        <td><code>${escapeHtml(rec.file_path)}</code></td>
                        <td>${escapeHtml(rec.true_mime || "—")}</td>
                        <td>${escapeHtml(rec.clamav_result || "Clean")}</td>
                        <td>${escapeHtml(rec.yara_hits || "None")}</td>
                        <td>${escapeHtml(rec.total_threat_score ?? 0)}</td>
                        <td><span class="badge-status ${actionClass}">${escapeHtml(action)}</span></td>
                    </tr>
                `;
            }).join("");
        } catch (_) {
            detailBody.innerHTML = `<tr><td colspan="6" class="empty-state">Failed to fetch file records from Raspberry Pi.</td></tr>`;
        }
    }

    async function loadRaspberryPiAuditReport(baseUrl) {
        if (!baseUrl) {
            setAuditDisconnectedState();
            return;
        }

        const badge = document.getElementById("audit-connection-badge");
        const sessionsBody = document.getElementById("audit-sessions-body");
        const auditList = document.getElementById("audit-list");
        const auditCount = document.getElementById("audit-log-count");
        const hostLabel = baseUrl.replace(/^https?:\/\//i, "");

        if (badge) badge.textContent = `LIVE: ${hostLabel}`;

        try {
            const [sessionsResp, logsResp] = await Promise.all([
                fetch(`${baseUrl}/api/v1/sessions?limit=20`),
                fetch(`${baseUrl}/api/v1/audit-logs?limit=50`)
            ]);

            const sessions = sessionsResp.ok ? await sessionsResp.json() : [];
            const logs = logsResp.ok ? await logsResp.json() : [];

            const metricSessions = document.getElementById("metric-sessions");
            if (metricSessions && Array.isArray(sessions)) {
                metricSessions.textContent = String(sessions.length);
            }

            if (sessionsBody) {
                if (!Array.isArray(sessions) || sessions.length === 0) {
                    sessionsBody.innerHTML = `<tr><td colspan="8" class="empty-state">Connected to Raspberry Pi — no scan sessions recorded yet.</td></tr>`;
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
                            if (sid) viewSessionFileReport(baseUrl, sid);
                        });
                    });
                }
            }

            if (auditList) {
                if (!Array.isArray(logs) || logs.length === 0) {
                    auditList.innerHTML = `<div class="empty-state">Connected to Raspberry Pi — no WAL audit log entries recorded yet.</div>`;
                    if (auditCount) auditCount.textContent = "0 ENTRIES";
                } else {
                    if (auditCount) auditCount.textContent = `${logs.length} ${logs.length === 1 ? "ENTRY" : "ENTRIES"}`;
                    auditList.innerHTML = logs.map((l) => {
                        const sev = String(l.severity || "INFO").toUpperCase();
                        const sevStyle = (sev === "CRITICAL" || sev === "ERROR")
                            ? "background:rgba(255,0,85,0.15);color:var(--crimson-threat);border:1px solid rgba(255,0,85,0.35);"
                            : sev === "WARNING"
                            ? "background:rgba(255,183,3,0.15);color:var(--amber-hazard);border:1px solid rgba(255,183,3,0.35);"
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
        } catch (_) {
            setAuditDisconnectedState(`Unable to reach Raspberry Pi at ${hostLabel}.`);
        }
    }

    function connectWebSocketAndSync(baseUrl) {
        gatewayBaseUrl = baseUrl;
        if (gatewayWs) {
            try { gatewayWs.close(); } catch (_) {}
        }
        const wsUrl = baseUrl.replace(/^http/i, "ws") + "/ws/scan-events";
        try {
            gatewayWs = new WebSocket(wsUrl);
            gatewayWs.onopen = () => {
                appendLog("success", `[WS LIVE] Connected to Raspberry Pi telemetry stream (${wsUrl})`);
            };
            gatewayWs.onmessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    appendLog("info", `[PI EVENT: ${msg.type}] ${JSON.stringify(msg.data)}`);
                    if (msg.type && /scan|audit|complete|policy/i.test(msg.type)) {
                        loadRaspberryPiAuditReport(gatewayBaseUrl);
                    }
                } catch (_) {
                    appendLog("info", `[PI EVENT] ${event.data}`);
                }
            };
            gatewayWs.onerror = () => {
                appendLog("warning", `[WS] WebSocket connection error on ${wsUrl}`);
            };
        } catch (_) {}

        loadRaspberryPiAuditReport(baseUrl);
    }

    function startGatewayConnection(type) {
        interfaceSelection.classList.add("hidden");
        detectionRadar.classList.remove("hidden");
        discoveredDevice.classList.add("hidden");

        const wifiPanel = document.getElementById("wifi-connect-panel");
        const radarSub = document.getElementById("radar-sub-text");

        if (type === "wifi") {
            radarStatusText.textContent = "DEVICES ON SAME WIFI";
            if (radarSub) radarSub.textContent = "Select a device connected to your WiFi to establish link";
            if (wifiPanel) wifiPanel.classList.remove("hidden");
            scanWifiDevices();
            return;
        }

        if (wifiPanel) wifiPanel.classList.add("hidden");
        radarStatusText.textContent = "NEGOTIATING WIRED USB BUS PROTOCOL (OTG DIRECT)...";
        if (radarSub) radarSub.textContent = "Establishing isolated hardware socket with Raspberry Pi security kernel";

        setTimeout(() => {
            const preset = connectionPresets[type];
            activeConnectionData = preset;
            deviceIcon.textContent = preset.icon;
            deviceName.textContent = preset.name.toUpperCase();
            deviceDetails.textContent = preset.details;
            radarStatusText.textContent = "⚡ HARDWARE GATEWAY PERIPHERAL LINK ESTABLISHED";
            discoveredDevice.classList.remove("hidden");
        }, 1200);
    }

    const btnWifiBack = document.getElementById("btn-wifi-back");
    const wifiScanStatus = document.getElementById("wifi-scan-status");
    const wifiDeviceList = document.getElementById("wifi-device-list");

    if (btnWifiBack) {
        btnWifiBack.addEventListener("click", () => {
            detectionRadar.classList.add("hidden");
            interfaceSelection.classList.remove("hidden");
        });
    }

    async function connectToWifiHost(rawHost) {
        const host = normalizeHost(rawHost);
        if (!host) return;
        if (wifiScanStatus) wifiScanStatus.textContent = `Connecting to ${host}...`;
        const res = await probeGatewayHealth(host, 2500);
        if (!res) {
            if (wifiScanStatus) {
                wifiScanStatus.textContent = `Could not connect to ${host} (port 8000 not responding).`;
            }
            return;
        }

        gatewayBaseUrl = `http://${res.host}`;
        activeConnectionData = {
            icon: "📶",
            name: `${res.data.appliance || "Raspberry Pi Gateway"} (${res.host})`,
            details: `Status: ${res.data.status} | ClamAV: ${res.data.clamav} | YARA: ${res.data.yara}`,
            badge: `📶 WIFI LIVE [${res.host}]`
        };
        const wifiPanel = document.getElementById("wifi-connect-panel");
        if (wifiPanel) wifiPanel.classList.add("hidden");
        deviceIcon.textContent = activeConnectionData.icon;
        deviceName.textContent = activeConnectionData.name.toUpperCase();
        deviceDetails.textContent = activeConnectionData.details;
        radarStatusText.textContent = "⚡ WIFI GATEWAY CONNECTED";
        discoveredDevice.classList.remove("hidden");
    }

    async function scanWifiDevices() {
        if (wifiDeviceList) wifiDeviceList.innerHTML = "";
        if (wifiScanStatus) wifiScanStatus.textContent = "Scanning devices on your WiFi...";

        try {
            const apiResp = await fetch("/api/v1/network/devices");
            if (apiResp.ok) {
                const payload = await apiResp.json();
                const devs = payload.devices || [];
                if (devs.length > 0) {
                    if (wifiScanStatus) wifiScanStatus.textContent = `PC IP: ${payload.local_ip} — ${devs.length} device(s) found:`;
                    devs.forEach((d) => {
                        const row = document.createElement("div");
                        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border:var(--panel-border);background:var(--bg-surface);";
                        const info = document.createElement("div");
                        info.style.cssText = "font-family:var(--font-mono);font-size:0.78rem;display:flex;flex-direction:column;gap:2px;";
                        const displayName = d.name && d.name !== d.ip ? `${d.name} (${d.ip})` : d.ip;
                        info.innerHTML = `<span><strong>${displayName}</strong></span><small style="opacity:0.75;">Type: ${d.device_type || "Network Device"} • ${d.mac}</small>`;
                        const btn = document.createElement("button");
                        btn.type = "button";
                        btn.className = "btn-cyber-laser";
                        btn.style.cssText = "width:auto;padding:6px 14px;font-size:0.72rem;";
                        if (d.is_raspberry_pi) {
                            btn.textContent = "CONNECT PI 5";
                            btn.addEventListener("click", () => connectToWifiHost(`${d.ip}:8000`));
                        } else {
                            btn.textContent = d.device_type || "NOT PI 5";
                            btn.disabled = true;
                            btn.style.opacity = "0.45";
                            btn.style.cursor = "not-allowed";
                        }
                        row.appendChild(info);
                        row.appendChild(btn);
                        if (wifiDeviceList) wifiDeviceList.appendChild(row);
                    });
                    return;
                }
            }
        } catch (_) {}

        if (wifiScanStatus) {
            wifiScanStatus.textContent = "No WiFi devices returned (open via local app / http://127.0.0.1:8000 to scan your PC's WiFi).";
        }
    }

    // Open Dashboard Button
    if (btnOpenDashboard) {
        btnOpenDashboard.addEventListener("click", () => {
            if (loginPage) loginPage.classList.add("hidden");
            if (dashboardApp) dashboardApp.classList.remove("hidden");

            if (activeConnectionData) {
                if (deviceBadge) {
                    deviceBadge.innerHTML = `<span>${activeConnectionData.badge}</span>`;
                }
                appendLog("success", `[SOCKET LINK] Established hardware communications channel via ${activeConnectionData.name}`);
            }
            if (gatewayBaseUrl) {
                connectWebSocketAndSync(gatewayBaseUrl);
            }
        });
    }

    // Switch / Reconnect Connection Button
    if (btnSwitchDevice) {
        btnSwitchDevice.addEventListener("click", () => {
            if (dashboardApp) dashboardApp.classList.add("hidden");
            if (loginPage) loginPage.classList.remove("hidden");
            if (interfaceSelection) interfaceSelection.classList.remove("hidden");
            if (detectionRadar) detectionRadar.classList.add("hidden");
        });
    }

    // Navigation Tab Switching
    navLinks.forEach(link => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const tabId = link.getAttribute("data-tab");

            navLinks.forEach(l => l.classList.remove("active"));
            tabContents.forEach(t => t.classList.remove("active"));

            link.classList.add("active");
            const targetTab = document.getElementById(`tab-${tabId}`);
            if (targetTab) targetTab.classList.add("active");
            
            const linkText = link.querySelector(".nav-text") 
                ? link.querySelector(".nav-text").textContent 
                : link.textContent.trim();
            if (pageTitle) pageTitle.textContent = linkText;

            if (tabId === "audit") {
                loadRaspberryPiAuditReport(gatewayBaseUrl);
            }
        });
    });

    const btnRefreshAudit = document.getElementById("btn-refresh-audit");
    if (btnRefreshAudit) {
        btnRefreshAudit.addEventListener("click", () => {
            loadRaspberryPiAuditReport(gatewayBaseUrl);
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
    // REAL-TIME 9-STAGE CIRCUIT STEPPER & INSPECTION ENGINE
    // =========================================================================

    let isDemoRunning = false;
    if (btnRunDemo) {
        btnRunDemo.addEventListener("click", () => {
            if (isDemoRunning) return;
            runFullDemoScan();
        });
    }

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
                } else {
                    if (circle) circle.textContent = formatStageNum(i);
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

    function runFullDemoScan() {
        isDemoRunning = true;
        if (btnRunDemo) {
            btnRunDemo.disabled = true;
            btnRunDemo.textContent = "⏳ INSPECTION IN PROGRESS...";
        }

        const progressBar = document.getElementById("scan-progress-bar");
        const statusText = document.getElementById("scan-status-text");
        const scanBadge = document.getElementById("scan-badge");
        const resultsTable = document.getElementById("results-table-body");
        const quarantineTable = document.getElementById("quarantine-table-body");
        const auditList = document.getElementById("audit-list");

        if (scanBadge) {
            scanBadge.textContent = "STATUS: INSPECTING [STAGE 01]";
            scanBadge.className = "scan-state-badge active";
        }

        resultsTable.innerHTML = "";
        quarantineTable.innerHTML = "";

        const mockFiles = [
            { path: "/mnt/source_ro/project_proposal.pdf", size: "1.4 MB", hash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", type: "application/pdf", tts: 0, action: "ALLOW" },
            { path: "/mnt/source_ro/system_architecture.png", size: "2.8 MB", hash: "8f4e3c2b1a0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4", type: "image/png", tts: 5, action: "ALLOW" },
            { path: "/mnt/source_ro/encrypted_backup.zip", size: "18.5 MB", hash: "7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8", type: "application/zip", tts: 45, action: "QUARANTINE", reason: "Extension Mismatch / Suspect Archive Depth" },
            { path: "/mnt/source_ro/firmware_update.exe", size: "4.2 MB", hash: "27c346894c0a525287b32524a87c1d7e2e850b6a95f5c9e1e2d3c4b5a6f7e8d", type: "application/x-dosexec", tts: 100, action: "BLOCK", reason: "ClamAV Signature Hit: Win32.Trojan.Agent-1049" }
        ];

        // Stage 1 & 2 setup
        updateStageStepper(1);
        appendLog("info", "[STAGE 1: UDEV] Device Detection: pyudev registered removable media insertion. Session #GW-9041 created.");

        setTimeout(() => {
            updateStageStepper(2);
            if (scanBadge) scanBadge.textContent = "STATUS: INSPECTING [STAGE 02]";
            appendLog("info", "[STAGE 2: MOUNT] Kernel Read-Only: Source partition bound ro at /mnt/source_ro; OverlayFS volatile RAM tmpfs active.");
        }, 600);

        setTimeout(() => {
            updateStageStepper(3);
            if (scanBadge) scanBadge.textContent = "STATUS: INSPECTING [STAGE 03]";
            appendLog("info", "[STAGE 3: QUOTA] Storage Quota: Partition verified within hardware gateway quota limit (64GB threshold).");
        }, 1200);

        let step = 0;
        const totalSteps = mockFiles.length;

        // Process files through stages 4 to 8
        const interval = setInterval(() => {
            step++;
            const pct = Math.round((step / totalSteps) * 100);
            const currentFile = mockFiles[step - 1];

            // Advance through stages 4, 5, 6, 7, 8
            const activeStage = 3 + step;
            updateStageStepper(Math.min(activeStage, 8));

            if (scanBadge) {
                scanBadge.textContent = `STATUS: INSPECTING [STAGE 0${Math.min(activeStage, 8)}]`;
            }

            progressBar.style.width = `${pct}%`;
            statusText.textContent = `Evaluating Heuristics (${pct}%): Stage 0${activeStage}/09 - Inspecting ${currentFile.path}`;

            // Append File Result
            const row = document.createElement("tr");
            let badgeClass = currentFile.action.toLowerCase();
            row.innerHTML = `
                <td><code>${currentFile.path}</code></td>
                <td>${currentFile.size}</td>
                <td><code>${currentFile.hash.substring(0, 16)}...</code></td>
                <td>${currentFile.type}</td>
                <td><strong>${currentFile.tts}/100</strong></td>
                <td><span class="badge-status ${badgeClass}">${currentFile.action}</span></td>
            `;
            resultsTable.appendChild(row);

            // Log details
            if (currentFile.action === "ALLOW") {
                appendLog("success", `[STAGE 8: ALLOW] Verified benign: ${currentFile.path} (TTS Score = ${currentFile.tts})`);
            } else if (currentFile.action === "QUARANTINE") {
                appendLog("warning", `[STAGE 8: QUARANTINE] Isolated to Quarantine SSD (${currentFile.reason}): ${currentFile.path}`);
                addQuarantineRow(currentFile);
            } else if (currentFile.action === "BLOCK") {
                appendLog("danger", `[STAGE 8: BLOCK] Malicious threat blocked from host interface (${currentFile.reason}): ${currentFile.path}`);
            }

            // Update Metrics
            document.getElementById("metric-sessions").textContent = "1";
            document.getElementById("metric-files").textContent = step;
            document.getElementById("metric-quarantine").textContent = mockFiles.filter(f => f.action === "QUARANTINE" && mockFiles.indexOf(f) < step).length;
            document.getElementById("metric-blocked").textContent = mockFiles.filter(f => f.action === "BLOCK" && mockFiles.indexOf(f) < step).length;

            if (step >= totalSteps) {
                clearInterval(interval);

                // Stage 9: SQLite WAL Audit Log
                setTimeout(() => {
                    updateStageStepper(9);
                    isDemoRunning = false;
                    if (btnRunDemo) {
                        btnRunDemo.disabled = false;
                        btnRunDemo.textContent = "▶️ EXECUTE 9-STAGE SCAN";
                    }
                    statusText.textContent = "✅ Stage 09 Complete - Ledger cryptographically sealed in SQLite WAL database";
                    if (scanBadge) {
                        scanBadge.textContent = "AUDIT COMPLETE // ARMED";
                        scanBadge.className = "scan-state-badge";
                        scanBadge.style.background = "rgba(0, 255, 157, 0.15)";
                        scanBadge.style.color = "var(--emerald-neon)";
                        scanBadge.style.border = "1px solid var(--emerald-neon)";
                    }
                    appendLog("info", "[STAGE 9: WAL] Logging Engine: Session audit ledger committed. fsync() flushed to SQLite WAL.");

                    // Add to audit list
                    const auditEntry = document.createElement("div");
                    auditEntry.className = "audit-item";
                    auditEntry.innerHTML = `<span class="badge info">SESSION</span> <span>[Session #GW-9041] 9-Stage Pipeline Completed: 4 file objects examined (2 ALLOW, 1 QUARANTINE, 1 BLOCK)</span>`;
                    auditList.prepend(auditEntry);
                }, 900);
            }
        }, 1100);
    }

    // =========================================================================
    // PROJECT M DEVICE SCANNER & PAIR REQUEST
    // =========================================================================
    const btnScanProjectM = document.getElementById("btn-scan-project-m");
    const pairBanner = document.getElementById("project-m-pair-banner");
    const pairText = document.getElementById("project-m-pair-text");
    const btnAcceptPair = document.getElementById("btn-accept-pair");
    const btnDismissPair = document.getElementById("btn-dismiss-pair");
    const sidebarConnStatus = document.getElementById("sidebar-conn-status");
    let detectedProjectMHost = null;
    let isProjectMConnected = false;

    function isProjectMDevice(dev) {
        const name = (dev.name || "").toLowerCase();
        return name.includes("scannerpi") || name.includes("scanner-pi") || name.includes("scanner pi");
    }

    function setConnectedState(connected, label = "") {
        isProjectMConnected = connected;
        if (btnScanProjectM) {
            btnScanProjectM.disabled = false;
            btnScanProjectM.textContent = connected ? "⏏️ EJECT / DISCONNECT" : "🔍 START SCANNING";
        }
        if (sidebarConnStatus) {
            sidebarConnStatus.innerHTML = connected
                ? `PAIRED: <strong>${label || "PROJECT M"}</strong>`
                : `SYSTEM: <strong>ARMED // ONLINE</strong>`;
        }
    }

    async function scanForProjectM() {
        if (isProjectMConnected) {
            if (gatewayWs) {
                try { gatewayWs.close(); } catch (_) {}
                gatewayWs = null;
            }
            gatewayBaseUrl = null;
            detectedProjectMHost = null;
            setConnectedState(false);
            setAuditDisconnectedState();
            appendLog("info", "[DISCONNECT] Ejected and disconnected from Project M.");
            return;
        }

        if (btnScanProjectM) {
            btnScanProjectM.disabled = true;
            btnScanProjectM.textContent = "⏳ SCANNING...";
        }
        appendLog("info", "[SCAN] Scanning WiFi and Wired interfaces for 'scannerPi'...");

        let found = null;
        try {
            const resp = await fetch("/api/v1/network/devices");
            if (resp.ok) {
                const payload = await resp.json();
                const devs = payload.devices || [];
                found = devs.find((d) => isProjectMDevice(d)) || devs.find((d) => d.is_raspberry_pi);
            }
        } catch (_) {}

        if (btnScanProjectM) {
            btnScanProjectM.disabled = false;
            btnScanProjectM.textContent = "🔍 START SCANNING";
        }

        if (found) {
            detectedProjectMHost = `${found.ip}:8000`;
            const label = found.name && found.name !== found.ip ? `${found.name} (${found.ip})` : found.ip;
            if (pairText) pairText.textContent = `Device '${label}' detected — Pair request sent!`;
            if (pairBanner) pairBanner.classList.remove("hidden");
            appendLog("success", `[PAIR REQUEST] Sent pair request to ${label}`);
        } else {
            appendLog("warning", "[SCAN] No device named 'scannerPi' found on WiFi/Wired yet.");
        }
    }

    if (btnScanProjectM) {
        btnScanProjectM.addEventListener("click", scanForProjectM);
    }
    if (btnAcceptPair) {
        btnAcceptPair.addEventListener("click", () => {
            if (detectedProjectMHost) {
                connectWebSocketAndSync(`http://${detectedProjectMHost}`);
                setConnectedState(true, detectedProjectMHost);
            }
            if (pairBanner) pairBanner.classList.add("hidden");
        });
    }
    if (btnDismissPair) {
        btnDismissPair.addEventListener("click", () => {
            if (pairBanner) pairBanner.classList.add("hidden");
        });
    }

    // Expose demo scan runner globally for testing/simulation
    window.runFullDemoScan = runFullDemoScan;

    function addQuarantineRow(file) {
        const quarantineTable = document.getElementById("quarantine-table-body");
        const qRow = document.createElement("tr");
        qRow.innerHTML = `
            <td><code>${file.path.split('/').pop()}</code></td>
            <td>${file.reason}</td>
            <td><strong>${file.tts}</strong></td>
            <td><code>/mnt/quarantine/${file.hash.substring(0, 12)}_${file.path.split('/').pop()}</code></td>
        `;
        quarantineTable.appendChild(qRow);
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
});

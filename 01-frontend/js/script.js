// ==========================================
// EcoTrack Frontend - Upgraded Full-Stack UI
// ==========================================

const API_BASE =
    window.location.origin.startsWith("http://localhost:5000") ||
    window.location.origin.startsWith("http://127.0.0.1:5000")
        ? window.location.origin
        : "http://localhost:5000";

let authToken = localStorage.getItem("ecotrack_token") || null;
let currentUser = null;
let allCategories = [];
let allReports = [];
let pickerMap = null;
let pickerMarker = null;
let areaChart = null;
let categoryChart = null;
let trendChart = null;
let socket = null;

// ==========================================
// HELPERS (XSS-safe + Toast + API Fetch)
// ==========================================
function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4200);
}

async function apiFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    if (options.body && !(options.body instanceof FormData) && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
}

function resolveMediaUrl(url) {
    if (!url) return "";
    return url.startsWith("http") ? url : `${API_BASE}${url}`;
}

function formatDate(val) {
    if (!val) return "-";
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? escapeHtml(val) : d.toLocaleDateString();
}

// ==========================================
// AUTH & RBAC UI
// ==========================================
function updateRoleUI() {
    const isLoggedIn = Boolean(currentUser);
    document.getElementById("openAuthBtn").classList.toggle("hidden", isLoggedIn);
    document.getElementById("userInfo").classList.toggle("hidden", !isLoggedIn);
    document.getElementById("notifBellBtn").classList.toggle("hidden", !isLoggedIn);
    document.getElementById("reportAuthHint").classList.toggle("hidden", isLoggedIn);

    if (isLoggedIn) {
        document.getElementById("userName").textContent = currentUser.name;
        document.getElementById("userRoleBadge").textContent = currentUser.role;
        const ptsBadge = document.getElementById("userPointsBadge");
        ptsBadge.classList.toggle("hidden", currentUser.role !== "citizen");
        ptsBadge.textContent = `${currentUser.eco_points || 0} pts`;
    }

    document.querySelectorAll(".auth-required").forEach((el) => {
        el.classList.toggle("hidden", !isLoggedIn);
    });

    const role = currentUser?.role || "guest";
    document.querySelectorAll(".role-admin").forEach((el) => {
        const allowBoth = el.classList.contains("role-collector");
        const visible = role === "admin" || (allowBoth && role === "collector");
        el.classList.toggle("hidden", !visible);
    });
    document.querySelectorAll(".role-collector").forEach((el) => {
        if (!el.classList.contains("role-admin")) {
            el.classList.toggle("hidden", role !== "collector");
        }
    });
}

async function restoreSession() {
    if (!authToken) {
        currentUser = null;
        updateRoleUI();
        return;
    }
    try {
        const data = await apiFetch("/api/auth/me");
        currentUser = data.user;
        connectSocket();
    } catch {
        authToken = null;
        currentUser = null;
        localStorage.removeItem("ecotrack_token");
    }
    updateRoleUI();
}

function connectSocket() {
    if (typeof io === "undefined" || !authToken) return;
    if (socket) socket.disconnect();
    socket = io(API_BASE);
    socket.on("connect", () => {
        socket.emit("authenticate", authToken);
    });
    socket.on("notification", (notif) => {
        showToast(`${notif.title}: ${notif.message}`, notif.type || "info");
        loadNotifications();
        if (notif.title.toLowerCase().includes("eco-points")) {
            restoreSession();
        }
    });
    socket.on("data_updated", () => {
        refreshAllData();
    });
}

// ==========================================
// MAPS (Leaflet.js)
// ==========================================
function initMaps() {
    if (typeof L === "undefined") return;

    const defaultCenter = [13.0827, 80.2707]; // Chennai default

    pickerMap = L.map("pickerMap").setView(defaultCenter, 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(pickerMap);

    pickerMap.on("click", (e) => {
        setPickerCoords(e.latlng.lat, e.latlng.lng);
    });
}

function setPickerCoords(lat, lng) {
    document.getElementById("latitude").value = lat.toFixed(6);
    document.getElementById("longitude").value = lng.toFixed(6);
    if (!pickerMap) return;
    if (pickerMarker) {
        pickerMarker.setLatLng([lat, lng]);
    } else {
        pickerMarker = L.marker([lat, lng]).addTo(pickerMap);
    }
    pickerMap.setView([lat, lng], 14);
}

// ==========================================
// DASHBOARD & ANALYTICS (Chart.js)
// ==========================================
async function loadDashboard() {
    try {
        const data = await apiFetch("/api/dashboard/summary");
        document.getElementById("totalReports").textContent = data.total_reports;
        document.getElementById("collectedReports").textContent = data.collected_reports || 0;
        document.getElementById("totalPickups").textContent = data.total_pickups;
        document.getElementById("totalWaste").textContent = `${data.total_waste_kg} kg`;
        document.getElementById("totalComplaints").textContent = data.total_complaints;
    } catch (err) {
        console.warn("Dashboard error:", err.message);
    }
}

async function loadAnalytics() {
    if (typeof Chart === "undefined") return;
    try {
        const data = await apiFetch("/api/dashboard/analytics");

        // Area Bar Chart
        const areaLabels = data.by_area.map((x) => x.area);
        const areaValues = data.by_area.map((x) => Number(x.total_kg));
        if (areaChart) areaChart.destroy();
        areaChart = new Chart(document.getElementById("areaChart"), {
            type: "bar",
            data: {
                labels: areaLabels.length ? areaLabels : ["No data"],
                datasets: [{ label: "Collected (kg)", data: areaValues.length ? areaValues : [0], backgroundColor: "#1f7a4c", borderRadius: 6 }]
            },
            options: { responsive: true, plugins: { legend: { display: false } } }
        });

        // Category Doughnut Chart
        const catLabels = data.by_category.map((x) => x.category_name);
        const catValues = data.by_category.map((x) => Number(x.report_count));
        if (categoryChart) categoryChart.destroy();
        categoryChart = new Chart(document.getElementById("categoryChart"), {
            type: "doughnut",
            data: {
                labels: catLabels,
                datasets: [{
                    data: catValues,
                    backgroundColor: ["#1f7a4c", "#2563eb", "#f59e0b", "#10b981", "#8b5cf6", "#ef4444"]
                }]
            },
            options: { responsive: true }
        });

        // Monthly Trends Line Chart
        const mLabels = data.monthly_trends.map((x) => x.month);
        const mReports = data.monthly_trends.map((x) => Number(x.report_count));
        const mKg = data.monthly_trends.map((x) => Number(x.total_kg));
        if (trendChart) trendChart.destroy();
        trendChart = new Chart(document.getElementById("trendChart"), {
            type: "line",
            data: {
                labels: mLabels.length ? mLabels : ["No data"],
                datasets: [
                    { label: "Reports", data: mReports.length ? mReports : [0], borderColor: "#2563eb", backgroundColor: "rgba(37,99,235,0.12)", fill: true, tension: 0.3 },
                    { label: "Waste Collected (kg)", data: mKg.length ? mKg : [0], borderColor: "#1f7a4c", backgroundColor: "rgba(31,122,76,0.12)", fill: true, tension: 0.3 }
                ]
            },
            options: { responsive: true }
        });
    } catch (err) {
        console.warn("Analytics error:", err.message);
    }
}

async function loadLeaderboard() {
    try {
        const leaders = await apiFetch("/api/dashboard/leaderboard");
        const tbody = document.getElementById("leaderboardTable");
        tbody.innerHTML = "";
        if (!leaders.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="muted">No citizens ranked yet.</td></tr>`;
            return;
        }
        const medals = ["🥇", "🥈", "🥉"];
        leaders.forEach((u, i) => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong>${medals[i] || `#${i + 1}`}</strong></td>
                <td>${escapeHtml(u.name)}</td>
                <td>${escapeHtml(u.reports_count)}</td>
                <td>${escapeHtml(u.collected_count)}</td>
                <td><strong>${escapeHtml(u.eco_points)} pts</strong></td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.warn("Leaderboard error:", err.message);
    }
}

async function exportCsv() {
    try {
        const res = await fetch(`${API_BASE}/api/dashboard/export/csv`, {
            headers: { Authorization: `Bearer ${authToken}` }
        });
        if (!res.ok) throw new Error("Failed to export CSV");
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "ecotrack-reports.csv";
        a.click();
        URL.revokeObjectURL(url);
        showToast("CSV report downloaded!", "success");
    } catch (err) {
        showToast(err.message, "error");
    }
}

// ==========================================
// CATEGORIES & DROPDOWNS
// ==========================================
async function loadCategories() {
    try {
        allCategories = await apiFetch("/api/categories");
        ["category_id", "edit_category_id"].forEach((id) => {
            const select = document.getElementById(id);
            select.innerHTML = `<option value="">Select Waste Category...</option>`;
            allCategories.forEach((cat) => {
                const opt = document.createElement("option");
                opt.value = cat.category_id;
                opt.textContent = cat.points_reward
                    ? `${cat.category_name} (+${cat.points_reward} pts)`
                    : cat.category_name;
                select.appendChild(opt);
            });
        });
    } catch (err) {
        console.warn("Categories error:", err.message);
    }
}

async function loadCollectorsDropdown() {
    if (!currentUser || currentUser.role !== "admin") return;
    try {
        const collectors = await apiFetch("/api/auth/collectors");
        const select = document.getElementById("collector_id");
        select.innerHTML = `<option value="">Select Collector...</option>`;
        collectors.forEach((c) => {
            const opt = document.createElement("option");
            opt.value = c.user_id;
            opt.textContent = `${c.name} (${c.email})`;
            select.appendChild(opt);
        });
    } catch (err) {
        console.warn("Collectors dropdown error:", err.message);
    }
}

// ==========================================
// WASTE REPORTS
// ==========================================
async function loadReports() {
    const tbody = document.getElementById("reportsTable");
    if (!currentUser) {
        tbody.innerHTML = `<tr><td colspan="7" class="muted">Log in to view waste reports.</td></tr>`;
        return;
    }
    try {
        allReports = await apiFetch("/api/reports");
        tbody.innerHTML = "";

        // Populate pending report dropdown for Admin pickup scheduling
        const reportSelect = document.getElementById("report_id");
        if (reportSelect) {
            reportSelect.innerHTML = `<option value="">Select Pending Report...</option>`;
            allReports
                .filter((r) => r.status === "pending")
                .forEach((r) => {
                    const opt = document.createElement("option");
                    opt.value = r.report_id;
                    opt.textContent = `#${r.report_id} - ${r.category_name} (${r.area || r.address})`;
                    reportSelect.appendChild(opt);
                });
        }

        if (!allReports.length) {
            tbody.innerHTML = `<tr><td colspan="7" class="muted">No waste reports yet.</td></tr>`;
            return;
        }

        allReports.forEach((r) => {
            const imgCell = r.image_url
                ? `<a href="${escapeHtml(resolveMediaUrl(r.image_url))}" target="_blank" rel="noopener"><img class="thumb" src="${escapeHtml(resolveMediaUrl(r.image_url))}" alt="Waste"></a>`
                : `<span class="muted">—</span>`;

            const canChangeStatus = currentUser.role === "admin" || currentUser.role === "collector";
            const statusControl = canChangeStatus
                ? `<select id="status-${r.report_id}">
                    <option value="pending" ${r.status === "pending" ? "selected" : ""}>Pending</option>
                    <option value="assigned" ${r.status === "assigned" ? "selected" : ""}>Assigned</option>
                    <option value="collected" ${r.status === "collected" ? "selected" : ""}>Collected</option>
                    <option value="rejected" ${r.status === "rejected" ? "selected" : ""}>Rejected</option>
                   </select>
                   <button class="btn-primary btn-sm" onclick="updateReportStatus(${r.report_id})">Update</button>`
                : "";

            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>#${escapeHtml(r.report_id)}</td>
                <td>${imgCell}</td>
                <td>${escapeHtml(r.category_name)}</td>
                <td>${escapeHtml(r.description)}</td>
                <td>${escapeHtml(r.area ? `${r.area}, ` : "")}${escapeHtml(r.address)}</td>
                <td><span class="status-badge status-${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td>
                <td>
                    <div class="action-group">
                        ${statusControl}
                        <button class="btn-secondary btn-sm" onclick="openEditModal(${r.report_id})">Edit</button>
                        <button class="btn-danger btn-sm" onclick="deleteReport(${r.report_id})">Delete</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        showToast(err.message, "error");
    }
}

async function updateReportStatus(id) {
    const status = document.getElementById(`status-${id}`).value;
    try {
        await apiFetch(`/api/reports/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ status })
        });
        showToast("Report status updated!", "success");
        refreshAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}

function openEditModal(id) {
    const r = allReports.find((item) => item.report_id === id);
    if (!r) return;
    document.getElementById("edit_report_id").value = r.report_id;
    document.getElementById("edit_category_id").value = r.category_id;
    document.getElementById("edit_description").value = r.description;
    document.getElementById("edit_address").value = r.address;
    document.getElementById("edit_area").value = r.area || "";
    document.getElementById("edit_latitude").value = r.latitude ?? "";
    document.getElementById("edit_longitude").value = r.longitude ?? "";
    document.getElementById("editReportModal").classList.remove("hidden");
}

async function deleteReport(id) {
    if (!confirm("Delete this waste report?")) return;
    try {
        await apiFetch(`/api/reports/${id}`, { method: "DELETE" });
        showToast("Waste report deleted!", "success");
        refreshAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}

// ==========================================
// COMPLAINTS
// ==========================================
async function loadComplaints() {
    const tbody = document.getElementById("complaintsTable");
    if (!currentUser) {
        tbody.innerHTML = `<tr><td colspan="5" class="muted">Log in to view complaints.</td></tr>`;
        return;
    }
    try {
        const complaints = await apiFetch("/api/complaints");
        tbody.innerHTML = "";
        if (!complaints.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="muted">No complaints found.</td></tr>`;
            return;
        }
        complaints.forEach((c) => {
            const adminControl =
                currentUser.role === "admin"
                    ? `<select id="complaint-status-${c.complaint_id}">
                        <option value="open" ${c.status === "open" ? "selected" : ""}>Open</option>
                        <option value="in_progress" ${c.status === "in_progress" ? "selected" : ""}>In Progress</option>
                        <option value="resolved" ${c.status === "resolved" ? "selected" : ""}>Resolved</option>
                        <option value="rejected" ${c.status === "rejected" ? "selected" : ""}>Rejected</option>
                       </select>
                       <button class="btn-primary btn-sm" onclick="updateComplaintStatus(${c.complaint_id})">Update</button>`
                    : "";

            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>#${escapeHtml(c.complaint_id)}</td>
                <td>${escapeHtml(c.complaint_text)}</td>
                <td>${escapeHtml(c.address)}</td>
                <td><span class="status-badge status-${escapeHtml(c.status)}">${escapeHtml(c.status)}</span></td>
                <td>
                    <div class="action-group">
                        ${adminControl}
                        <button class="btn-danger btn-sm" onclick="deleteComplaint(${c.complaint_id})">Delete</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.warn("Complaints error:", err.message);
    }
}

async function updateComplaintStatus(id) {
    const status = document.getElementById(`complaint-status-${id}`).value;
    try {
        await apiFetch(`/api/complaints/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ status })
        });
        showToast("Complaint status updated!", "success");
        loadComplaints();
    } catch (err) {
        showToast(err.message, "error");
    }
}

async function deleteComplaint(id) {
    if (!confirm("Delete this complaint?")) return;
    try {
        await apiFetch(`/api/complaints/${id}`, { method: "DELETE" });
        showToast("Complaint deleted!", "success");
        refreshAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}

// ==========================================
// PICKUPS (Admin & Collector)
// ==========================================
async function loadPickups() {
    if (!currentUser || currentUser.role === "citizen") return;
    const tbody = document.getElementById("pickupsTable");
    try {
        const pickups = await apiFetch("/api/pickups");
        tbody.innerHTML = "";

        const pickupSelect = document.getElementById("pickup_id");
        if (pickupSelect) {
            pickupSelect.innerHTML = `<option value="">Select Pickup Schedule...</option>`;
            pickups
                .filter((p) => p.status !== "completed" && p.status !== "cancelled")
                .forEach((p) => {
                    const opt = document.createElement("option");
                    opt.value = p.pickup_id;
                    opt.textContent = `Pickup #${p.pickup_id} (Report #${p.report_id} - ${p.area || p.address || ""})`;
                    pickupSelect.appendChild(opt);
                });
        }

        if (!pickups.length) {
            tbody.innerHTML = `<tr><td colspan="7" class="muted">No pickups scheduled.</td></tr>`;
            return;
        }
        pickups.forEach((p) => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>#${escapeHtml(p.pickup_id)}</td>
                <td>#${escapeHtml(p.report_id)}</td>
                <td>${escapeHtml(p.area || "")} ${escapeHtml(p.address || "")}</td>
                <td>${escapeHtml(p.collector_name)}</td>
                <td>${formatDate(p.pickup_date)}</td>
                <td><span class="status-badge status-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
                <td>
                    <div class="action-group">
                        <select id="pickup-status-${p.pickup_id}">
                            <option value="scheduled" ${p.status === "scheduled" ? "selected" : ""}>Scheduled</option>
                            <option value="in_progress" ${p.status === "in_progress" ? "selected" : ""}>In Progress</option>
                            <option value="completed" ${p.status === "completed" ? "selected" : ""}>Completed</option>
                            <option value="cancelled" ${p.status === "cancelled" ? "selected" : ""}>Cancelled</option>
                        </select>
                        <button class="btn-primary btn-sm" onclick="updatePickupStatus(${p.pickup_id})">Update</button>
                        ${currentUser.role === "admin" ? `<button class="btn-danger btn-sm" onclick="deletePickup(${p.pickup_id})">Delete</button>` : ""}
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.warn("Pickups error:", err.message);
    }
}

async function updatePickupStatus(id) {
    const status = document.getElementById(`pickup-status-${id}`).value;
    try {
        await apiFetch(`/api/pickups/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ status })
        });
        showToast("Pickup status updated!", "success");
        refreshAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}

async function deletePickup(id) {
    if (!confirm("Delete this pickup schedule?")) return;
    try {
        await apiFetch(`/api/pickups/${id}`, { method: "DELETE" });
        showToast("Pickup deleted!", "success");
        refreshAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}

// ==========================================
// COLLECTIONS (Admin & Collector)
// ==========================================
async function loadCollections() {
    if (!currentUser || currentUser.role === "citizen") return;
    const tbody = document.getElementById("collectionsTable");
    try {
        const collections = await apiFetch("/api/collections");
        tbody.innerHTML = "";
        if (!collections.length) {
            tbody.innerHTML = `<tr><td colspan="8" class="muted">No collection records yet.</td></tr>`;
            return;
        }
        collections.forEach((col) => {
            const proofCell = col.proof_image_url
                ? `<a href="${escapeHtml(resolveMediaUrl(col.proof_image_url))}" target="_blank" rel="noopener"><img class="thumb" src="${escapeHtml(resolveMediaUrl(col.proof_image_url))}" alt="Proof"></a>`
                : `<span class="muted">—</span>`;

            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>#${escapeHtml(col.collection_id)}</td>
                <td>#${escapeHtml(col.pickup_id)}</td>
                <td>${proofCell}</td>
                <td>${escapeHtml(col.collector_name || "-")}</td>
                <td><strong>${escapeHtml(col.quantity_kg)} kg</strong></td>
                <td>${escapeHtml(col.remarks || "-")}</td>
                <td>${formatDate(col.collected_at)}</td>
                <td>
                    ${currentUser.role === "admin" ? `<button class="btn-danger btn-sm" onclick="deleteCollection(${col.collection_id})">Delete</button>` : `<span class="muted">Verified</span>`}
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.warn("Collections error:", err.message);
    }
}

async function deleteCollection(id) {
    if (!confirm("Delete this collection record?")) return;
    try {
        await apiFetch(`/api/collections/${id}`, { method: "DELETE" });
        showToast("Collection record deleted!", "success");
        refreshAllData();
    } catch (err) {
        showToast(err.message, "error");
    }
}

// ==========================================
// NOTIFICATIONS
// ==========================================
async function loadNotifications() {
    if (!currentUser) return;
    try {
        const notifs = await apiFetch("/api/notifications");
        const unread = notifs.filter((n) => !n.is_read).length;
        const badge = document.getElementById("notifBadge");
        badge.textContent = unread;
        badge.classList.toggle("hidden", unread === 0);

        const list = document.getElementById("notifList");
        list.innerHTML = "";
        if (!notifs.length) {
            list.innerHTML = `<p class="muted" style="padding:10px">No notifications yet.</p>`;
            return;
        }
        notifs.forEach((n) => {
            const div = document.createElement("div");
            div.className = `notif-item ${n.is_read ? "" : "unread"}`;
            div.innerHTML = `
                <strong>${escapeHtml(n.title)}</strong>
                <div>${escapeHtml(n.message)}</div>
                <small>${formatDate(n.created_at)}</small>
            `;
            div.addEventListener("click", async () => {
                if (!n.is_read) {
                    await apiFetch(`/api/notifications/${n.notification_id}/read`, { method: "PUT" });
                    loadNotifications();
                }
            });
            list.appendChild(div);
        });
    } catch (err) {
        console.warn("Notifications error:", err.message);
    }
}

// ==========================================
// REFRESH ALL DATA
// ==========================================
async function refreshAllData() {
    await Promise.all([
        loadDashboard(),
        loadAnalytics(),
        loadLeaderboard(),
        loadCategories()
    ]);
    if (currentUser) {
        await Promise.all([
            loadReports(),
            loadComplaints(),
            loadPickups(),
            loadCollections(),
            loadCollectorsDropdown(),
            loadNotifications()
        ]);
    } else {
        loadReports();
        loadComplaints();
    }
}

// ==========================================
// EVENT LISTENERS
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
    initMaps();

    // Auth modal controls
    const authModal = document.getElementById("authModal");
    document.getElementById("openAuthBtn").addEventListener("click", () => authModal.classList.remove("hidden"));
    document.getElementById("closeAuthModal").addEventListener("click", () => authModal.classList.add("hidden"));

    document.getElementById("loginTab").addEventListener("click", () => {
        document.getElementById("loginTab").classList.add("active");
        document.getElementById("registerTab").classList.remove("active");
        document.getElementById("loginForm").classList.remove("hidden");
        document.getElementById("registerForm").classList.add("hidden");
    });
    document.getElementById("registerTab").addEventListener("click", () => {
        document.getElementById("registerTab").classList.add("active");
        document.getElementById("loginTab").classList.remove("active");
        document.getElementById("registerForm").classList.remove("hidden");
        document.getElementById("loginForm").classList.add("hidden");
    });

    // Login
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            const data = await apiFetch("/api/auth/login", {
                method: "POST",
                body: JSON.stringify({
                    email: document.getElementById("loginEmail").value,
                    password: document.getElementById("loginPassword").value
                })
            });
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem("ecotrack_token", authToken);
            authModal.classList.add("hidden");
            updateRoleUI();
            connectSocket();
            showToast(`Welcome back, ${currentUser.name}!`, "success");
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // Register
    document.getElementById("registerForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            const data = await apiFetch("/api/auth/register", {
                method: "POST",
                body: JSON.stringify({
                    name: document.getElementById("registerName").value,
                    email: document.getElementById("registerEmail").value,
                    password: document.getElementById("registerPassword").value,
                    role: document.getElementById("registerRole").value
                })
            });
            authToken = data.token;
            currentUser = data.user;
            localStorage.setItem("ecotrack_token", authToken);
            authModal.classList.add("hidden");
            updateRoleUI();
            connectSocket();
            showToast(`Account created as ${currentUser.role}!`, "success");
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // Logout
    document.getElementById("logoutBtn").addEventListener("click", () => {
        authToken = null;
        currentUser = null;
        localStorage.removeItem("ecotrack_token");
        if (socket) socket.disconnect();
        document.getElementById("notifPanel").classList.add("hidden");
        updateRoleUI();
        showToast("Logged out successfully.", "info");
        refreshAllData();
    });

    // Notifications toggle
    document.getElementById("notifBellBtn").addEventListener("click", () => {
        document.getElementById("notifPanel").classList.toggle("hidden");
    });
    document.getElementById("markAllReadBtn").addEventListener("click", async () => {
        await apiFetch("/api/notifications/read-all", { method: "PUT" });
        loadNotifications();
    });

    // CSV Export
    document.getElementById("exportCsvBtn").addEventListener("click", exportCsv);

    // Geolocation button
    document.getElementById("useLocationBtn").addEventListener("click", () => {
        if (!navigator.geolocation) {
            showToast("Geolocation is not supported in this browser.", "warning");
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setPickerCoords(pos.coords.latitude, pos.coords.longitude);
                showToast("Location pinned on map!", "success");
            },
            () => showToast("Could not get location. Click on the map instead.", "warning")
        );
    });

    // Submit Waste Report (multipart/form-data)
    document.getElementById("reportForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append("category_id", document.getElementById("category_id").value);
        formData.append("description", document.getElementById("description").value);
        formData.append("address", document.getElementById("address").value);
        formData.append("area", document.getElementById("area").value);
        formData.append("latitude", document.getElementById("latitude").value);
        formData.append("longitude", document.getElementById("longitude").value);
        const fileInput = document.getElementById("report_image");
        if (fileInput.files[0]) formData.append("image", fileInput.files[0]);

        try {
            await apiFetch("/api/reports", { method: "POST", body: formData });
            showToast("Waste report submitted!", "success");
            e.target.reset();
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // Edit Report Modal
    document.getElementById("closeEditModal").addEventListener("click", () => {
        document.getElementById("editReportModal").classList.add("hidden");
    });
    document.getElementById("editReportForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const id = document.getElementById("edit_report_id").value;
        try {
            await apiFetch(`/api/reports/edit/${id}`, {
                method: "PUT",
                body: JSON.stringify({
                    category_id: document.getElementById("edit_category_id").value,
                    description: document.getElementById("edit_description").value,
                    address: document.getElementById("edit_address").value,
                    area: document.getElementById("edit_area").value,
                    latitude: document.getElementById("edit_latitude").value,
                    longitude: document.getElementById("edit_longitude").value
                })
            });
            document.getElementById("editReportModal").classList.add("hidden");
            showToast("Report updated!", "success");
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // Submit Complaint
    document.getElementById("complaintForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await apiFetch("/api/complaints", {
                method: "POST",
                body: JSON.stringify({
                    complaint_text: document.getElementById("complaint_text").value,
                    address: document.getElementById("complaint_address").value
                })
            });
            showToast("Complaint submitted!", "success");
            e.target.reset();
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // Schedule Pickup
    document.getElementById("pickupForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await apiFetch("/api/pickups", {
                method: "POST",
                body: JSON.stringify({
                    report_id: document.getElementById("report_id").value,
                    collector_id: document.getElementById("collector_id").value,
                    pickup_date: document.getElementById("pickup_date").value
                })
            });
            showToast("Pickup scheduled & report assigned!", "success");
            e.target.reset();
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // Add Collection Record (with proof photo)
    document.getElementById("collectionForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append("pickup_id", document.getElementById("pickup_id").value);
        formData.append("quantity_kg", document.getElementById("quantity_kg").value);
        formData.append("remarks", document.getElementById("remarks").value);
        const proofInput = document.getElementById("proof_image");
        if (proofInput.files[0]) formData.append("proof_image", proofInput.files[0]);

        try {
            const data = await apiFetch("/api/collections", { method: "POST", body: formData });
            showToast(data.message || "Collection recorded!", "success");
            e.target.reset();
            refreshAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    await restoreSession();
    await refreshAllData();
});

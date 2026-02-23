/* ============================================
   ReceiptVault CFO Suite - Application Logic
   Complete with: Auth, CFO Dashboard, Local Scanner,
   Advanced Search, Approvals, Audit Trail
   ============================================ */

(function () {
    'use strict';

    // ── State ──────────────────────────────────────────────
    const DB_KEY = 'receiptvault_data';
    const AUTH_KEY = 'receiptvault_auth';
    const AUDIT_KEY = 'receiptvault_audit';

    let state = loadState();
    let currentUser = loadAuth();
    let auditLog = loadAudit();

    function defaultState() {
        return {
            receipts: [], invoices: [], approvals: [],
            budgets: {
                engineering: 120000, marketing: 95000, sales: 80000,
                operations: 65000, hr: 45000, finance: 55000, executive: 40000
            },
            nextId: 1
        };
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(DB_KEY);
            if (raw) {
                const s = JSON.parse(raw);
                if (!s.approvals) s.approvals = [];
                if (!s.budgets) s.budgets = defaultState().budgets;
                return s;
            }
        } catch (_) {}
        return defaultState();
    }

    function saveState() {
        localStorage.setItem(DB_KEY, JSON.stringify(state));
        updateStorageIndicator();
    }

    function loadAuth() {
        try {
            const raw = localStorage.getItem(AUTH_KEY);
            if (raw) return JSON.parse(raw);
        } catch (_) {}
        return null;
    }

    function saveAuth() {
        localStorage.setItem(AUTH_KEY, JSON.stringify(currentUser));
    }

    function loadAudit() {
        try {
            const raw = localStorage.getItem(AUDIT_KEY);
            if (raw) return JSON.parse(raw);
        } catch (_) {}
        return [];
    }

    function saveAudit() {
        localStorage.setItem(AUDIT_KEY, JSON.stringify(auditLog));
    }

    // ── Helpers ────────────────────────────────────────────
    const $ = (s, p) => (p || document).querySelector(s);
    const $$ = (s, p) => [...(p || document).querySelectorAll(s)];
    function uid() { return state.nextId++; }

    function fmt(n) {
        return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function fmtShort(n) {
        if (n >= 1000000) return '$' + (n / 1000000).toFixed(1) + 'M';
        if (n >= 1000) return '$' + (n / 1000).toFixed(1) + 'K';
        return '$' + Number(n).toFixed(0);
    }

    function fmtDate(d) {
        const dt = new Date(d);
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function fmtTimestamp(d) {
        const dt = new Date(d);
        return dt.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function categoryLabel(slug) {
        const map = {
            'office-supplies': 'Office Supplies', 'software': 'Software & SaaS',
            'travel': 'Travel', 'meals': 'Meals & Entertainment',
            'equipment': 'Equipment', 'marketing': 'Marketing',
            'utilities': 'Utilities', 'professional-services': 'Professional Services',
            'shipping': 'Shipping', 'other': 'Other'
        };
        return map[slug] || slug;
    }

    function deptLabel(slug) {
        const map = {
            engineering: 'Engineering', marketing: 'Marketing', sales: 'Sales',
            operations: 'Operations', hr: 'Human Resources', finance: 'Finance', executive: 'Executive'
        };
        return map[slug] || slug;
    }

    function daysAgo(n) {
        const d = new Date();
        d.setDate(d.getDate() - n);
        return d.toISOString().split('T')[0];
    }

    function toast(message, type = 'success') {
        const container = $('#toast-container');
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.textContent = message;
        container.appendChild(el);
        setTimeout(() => { el.remove(); }, 3500);
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function addAuditEntry(action, details, amount) {
        auditLog.unshift({
            timestamp: new Date().toISOString(),
            user: currentUser ? currentUser.name : 'System',
            role: currentUser ? currentUser.role : 'system',
            action: action,
            details: details,
            amount: amount || null
        });
        if (auditLog.length > 500) auditLog.length = 500;
        saveAudit();
    }

    // ── Role Hierarchy ────────────────────────────────────
    const ROLE_LEVELS = { cfo: 4, 'finance-manager': 3, accountant: 2, employee: 1 };

    function hasMinRole(requiredRole) {
        if (!currentUser) return false;
        return (ROLE_LEVELS[currentUser.role] || 0) >= (ROLE_LEVELS[requiredRole] || 0);
    }

    function applyRoleVisibility() {
        $$('[data-min-role]').forEach(el => {
            const req = el.dataset.minRole;
            if (!hasMinRole(req)) {
                el.style.display = 'none';
            } else {
                el.style.display = '';
            }
        });
    }

    // ── Authentication ────────────────────────────────────
    function initAuth() {
        if (currentUser) {
            showApp();
            return;
        }
        showLogin();
    }

    function showLogin() {
        $('#login-screen').style.display = 'flex';
        $('#app-container').style.display = 'none';

        // pwa-auth integration
        const pwaAuth = $('#pwa-auth');
        if (pwaAuth) {
            pwaAuth.addEventListener('signin-completed', function (e) {
                const detail = e.detail;
                if (detail && !detail.error) {
                    currentUser = {
                        name: detail.name || detail.email || 'User',
                        email: detail.email || '',
                        role: 'cfo',
                        imageUrl: detail.imageUrl || null,
                        provider: detail.provider || 'OAuth',
                        loginTime: new Date().toISOString()
                    };
                    saveAuth();
                    addAuditEntry('login', `Signed in via ${detail.provider}`, null);
                    showApp();
                    toast(`Welcome, ${currentUser.name}!`);
                } else {
                    toast('Sign-in failed. Try demo access below.', 'error');
                }
            });
        }

        // Demo role buttons
        $$('.role-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                currentUser = {
                    name: btn.dataset.name,
                    email: btn.dataset.name.toLowerCase().replace(' ', '.') + '@company.com',
                    role: btn.dataset.role,
                    imageUrl: null,
                    provider: 'Demo',
                    loginTime: new Date().toISOString()
                };
                saveAuth();
                addAuditEntry('login', `Demo login as ${deptLabel(btn.dataset.role) || btn.dataset.role}`, null);
                showApp();
                toast(`Welcome, ${currentUser.name}! Role: ${currentUser.role.toUpperCase()}`);
            });
        });
    }

    function showApp() {
        $('#login-screen').style.display = 'none';
        $('#app-container').style.display = 'flex';

        // Update user profile in sidebar
        if (currentUser) {
            $('#user-name').textContent = currentUser.name;
            const badge = $('#user-role-badge');
            badge.textContent = currentUser.role.replace('-', ' ');
            badge.className = 'user-role-badge ' + currentUser.role;
            const avatar = $('#user-avatar');
            if (currentUser.imageUrl) {
                avatar.innerHTML = `<img src="${escapeHtml(currentUser.imageUrl)}" alt="">`;
            } else {
                avatar.textContent = currentUser.name.split(' ').map(w => w[0]).join('').substring(0, 2);
            }
        }

        applyRoleVisibility();
        updateStorageIndicator();
        refreshDashboard();
        updateApprovalBadge();
    }

    // Logout
    if ($('#btn-logout')) {
        $('#btn-logout').addEventListener('click', () => {
            addAuditEntry('login', 'Signed out', null);
            currentUser = null;
            localStorage.removeItem(AUTH_KEY);
            showLogin();
        });
    }

    // ── Navigation ─────────────────────────────────────────
    function navigate(page) {
        $$('.page').forEach(p => p.classList.remove('active'));
        $$('.nav-link').forEach(l => l.classList.remove('active'));
        const target = $(`#page-${page}`);
        const link = $(`.nav-link[data-page="${page}"]`);
        if (target) target.classList.add('active');
        if (link) link.classList.add('active');

        if (page === 'dashboard') refreshDashboard();
        if (page === 'cfo') refreshCFO();
        if (page === 'receipts') renderReceipts();
        if (page === 'invoices') renderInvoices();
        if (page === 'approvals') renderApprovals();
        if (page === 'audit') renderAudit();
    }

    $$('.nav-link').forEach(link => {
        link.addEventListener('click', e => {
            e.preventDefault();
            navigate(link.dataset.page);
        });
    });

    $$('[data-page]').forEach(link => {
        if (!link.classList.contains('nav-link')) {
            link.addEventListener('click', e => {
                e.preventDefault();
                navigate(link.dataset.page);
            });
        }
    });

    // ── Storage Indicator ──────────────────────────────────
    function updateStorageIndicator() {
        const totalItems = state.receipts.length + state.invoices.length;
        const el = $('#storage-count');
        if (el) el.textContent = `${totalItems} items`;
        const fill = $('#storage-fill');
        if (fill) fill.style.width = Math.min(totalItems / 200 * 100, 100) + '%';
    }

    // ── Dashboard ──────────────────────────────────────────
    let spendingChart, categoryChart, vendorChart, monthlyChart;

    const chartColors = [
        '#D4A27F', '#6B8AE0', '#E0976B', '#7BC08C', '#9B7BE0',
        '#E07B6B', '#4ECDC4', '#FFD166', '#95A5A6', '#F093B0'
    ];

    function getFilteredData(days) {
        const cutoff = days === 'all' ? null : new Date(daysAgo(Number(days)));
        const all = [...state.receipts];
        if (!cutoff) return all;
        return all.filter(r => new Date(r.date) >= cutoff);
    }

    function refreshDashboard() {
        const periodEl = $('#dashboard-period');
        if (!periodEl) return;
        const period = periodEl.value;
        const data = getFilteredData(period);

        const total = data.reduce((s, r) => s + Number(r.amount), 0);
        const pendingInv = state.invoices.filter(i => i.status === 'pending' || i.status === 'overdue');
        const pendingTotal = pendingInv.reduce((s, i) => s + Number(i.amount), 0);
        const avg = data.length ? total / data.length : 0;

        $('#stat-total-spending').textContent = fmt(total);
        $('#stat-total-receipts').textContent = data.length;
        $('#stat-pending-invoices').textContent = pendingInv.length;
        $('#stat-pending-amount').textContent = fmt(pendingTotal) + ' due';
        $('#stat-avg-transaction').textContent = fmt(avg);

        buildSpendingTimeChart(data);
        buildCategoryChart(data);
        buildVendorChart(data);
        buildMonthlyChart();
        buildRecentActivity();
    }

    function buildSpendingTimeChart(data) {
        const grouped = {};
        data.forEach(r => { grouped[r.date] = (grouped[r.date] || 0) + Number(r.amount); });
        const sorted = Object.entries(grouped).sort((a, b) => a[0].localeCompare(b[0]));
        const labels = sorted.map(e => fmtDate(e[0]));
        const values = sorted.map(e => e[1]);

        const ctx = $('#chart-spending-time');
        if (spendingChart) spendingChart.destroy();
        const chartType = $('.chart-toggle.active')?.dataset.chartType || 'line';

        spendingChart = new Chart(ctx, {
            type: chartType,
            data: {
                labels,
                datasets: [{
                    label: 'Spending', data: values,
                    borderColor: '#D4A27F',
                    backgroundColor: chartType === 'line' ? 'rgba(212,162,127,0.1)' : 'rgba(212,162,127,0.6)',
                    fill: chartType === 'line', tension: 0.4,
                    pointRadius: chartType === 'line' ? 3 : 0,
                    pointBackgroundColor: '#D4A27F', borderWidth: 2,
                    borderRadius: chartType === 'bar' ? 4 : 0,
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt(c.parsed.y) } } },
                scales: {
                    x: { grid: { display: false }, ticks: { maxTicksLimit: 10, font: { size: 11 } } },
                    y: { grid: { color: '#F0EAE3' }, ticks: { callback: v => '$' + v.toLocaleString(), font: { size: 11 } } }
                }
            }
        });
    }

    function buildCategoryChart(data) {
        const grouped = {};
        data.forEach(r => { grouped[r.category] = (grouped[r.category] || 0) + Number(r.amount); });
        const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1]);

        const ctx = $('#chart-category');
        if (categoryChart) categoryChart.destroy();
        categoryChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: sorted.map(e => categoryLabel(e[0])),
                datasets: [{ data: sorted.map(e => e[1]), backgroundColor: chartColors.slice(0, sorted.length), borderWidth: 2, borderColor: '#fff' }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'right', labels: { font: { size: 11 }, padding: 10, usePointStyle: true, pointStyleWidth: 10 } },
                    tooltip: { callbacks: { label: c => `${c.label}: ${fmt(c.parsed)}` } }
                },
                cutout: '60%'
            }
        });
    }

    function buildVendorChart(data) {
        const grouped = {};
        data.forEach(r => { grouped[r.vendor] = (grouped[r.vendor] || 0) + Number(r.amount); });
        const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1]).slice(0, 8);

        const ctx = $('#chart-vendors');
        if (vendorChart) vendorChart.destroy();
        vendorChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: sorted.map(e => e[0]),
                datasets: [{ label: 'Spending', data: sorted.map(e => e[1]), backgroundColor: chartColors.slice(0, sorted.length).map(c => c + 'CC'), borderRadius: 5, borderSkipped: false }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, indexAxis: 'y',
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt(c.parsed.x) } } },
                scales: {
                    x: { grid: { color: '#F0EAE3' }, ticks: { callback: v => '$' + v.toLocaleString(), font: { size: 11 } } },
                    y: { grid: { display: false }, ticks: { font: { size: 11 } } }
                }
            }
        });
    }

    function buildMonthlyChart() {
        const months = {};
        state.receipts.forEach(r => { const m = r.date.substring(0, 7); months[m] = (months[m] || 0) + Number(r.amount); });
        const sorted = Object.entries(months).sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
        const labels = sorted.map(e => { const [y, m] = e[0].split('-'); return new Date(y, m - 1).toLocaleDateString('en-US', { month: 'short', year: '2-digit' }); });

        const ctx = $('#chart-monthly');
        if (monthlyChart) monthlyChart.destroy();
        monthlyChart = new Chart(ctx, {
            type: 'bar',
            data: { labels, datasets: [{ label: 'Monthly', data: sorted.map(e => e[1]), backgroundColor: '#6B8AE0AA', borderRadius: 5, borderSkipped: false }] },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt(c.parsed.y) } } },
                scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
                    y: { grid: { color: '#F0EAE3' }, ticks: { callback: v => '$' + v.toLocaleString(), font: { size: 11 } } }
                }
            }
        });
    }

    function buildRecentActivity() {
        const list = $('#recent-activity-list');
        const all = [...state.receipts, ...state.invoices].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);

        if (!all.length) {
            list.innerHTML = '<div class="empty-state small">No recent activity. Load sample data to get started.</div>';
            return;
        }

        list.innerHTML = all.map(item => {
            const isInvoice = !!item.invoiceNumber;
            const icon = isInvoice ? '📄' : '🧾';
            const bgColor = isInvoice ? 'var(--orange-light)' : 'var(--blue-light)';
            return `<div class="activity-item">
                <div class="activity-icon" style="background:${bgColor}">${icon}</div>
                <div class="activity-details">
                    <strong>${escapeHtml(item.vendor)}</strong>
                    <span>${fmtDate(item.date)} · ${categoryLabel(item.category)}</span>
                </div>
                <div class="activity-amount">${fmt(item.amount)}</div>
            </div>`;
        }).join('');
    }

    $$('.chart-toggle').forEach(btn => {
        btn.addEventListener('click', () => {
            $$('.chart-toggle').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            refreshDashboard();
        });
    });

    if ($('#dashboard-period')) $('#dashboard-period').addEventListener('change', refreshDashboard);

    // ── CFO Command Center ─────────────────────────────────
    let cashflowChart, yoyChart;

    function refreshCFO() {
        const totalExpenses = state.receipts.reduce((s, r) => s + Number(r.amount), 0);
        const totalRevenue = totalExpenses * 2.4;
        const netMargin = totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue * 100) : 0;
        const months = {};
        state.receipts.forEach(r => { const m = r.date.substring(0, 7); months[m] = (months[m] || 0) + Number(r.amount); });
        const monthlyValues = Object.values(months);
        const burnRate = monthlyValues.length ? monthlyValues.reduce((a, b) => a + b, 0) / monthlyValues.length : 0;
        const cashOnHand = 2500000;
        const runway = burnRate > 0 ? (cashOnHand / burnRate) : 0;

        $('#cfo-revenue').textContent = fmtShort(totalRevenue);
        $('#cfo-revenue-delta').textContent = '+12.3% YoY';
        $('#cfo-revenue-delta').className = 'cfo-kpi-delta positive';
        $('#cfo-expenses').textContent = fmtShort(totalExpenses);
        $('#cfo-expenses-delta').textContent = '+8.1% YoY';
        $('#cfo-expenses-delta').className = 'cfo-kpi-delta negative';
        $('#cfo-net-margin').textContent = netMargin.toFixed(1) + '%';
        $('#cfo-margin-delta').textContent = '+2.1pp';
        $('#cfo-margin-delta').className = 'cfo-kpi-delta positive';
        $('#cfo-burn-rate').textContent = fmtShort(burnRate) + '/mo';
        $('#cfo-burn-delta').textContent = burnRate > 0 ? '-3.2% MoM' : '--';
        $('#cfo-burn-delta').className = 'cfo-kpi-delta positive';
        $('#cfo-runway').textContent = runway > 0 ? runway.toFixed(1) + ' mo' : '-- mo';
        $('#cfo-runway-delta').textContent = runway > 24 ? 'Healthy' : runway > 12 ? 'Adequate' : 'Low';
        $('#cfo-runway-delta').className = 'cfo-kpi-delta ' + (runway > 18 ? 'positive' : 'negative');

        buildBudgetBars();
        buildDeptTable();
        buildTaxCategories();
        buildVendorAnalysis();
        buildCashflowChart();
        buildYoYChart();
    }

    function buildBudgetBars() {
        const container = $('#cfo-budget-bars');
        if (!container) return;

        const deptSpend = {};
        state.receipts.forEach(r => {
            const dept = r.department || 'operations';
            deptSpend[dept] = (deptSpend[dept] || 0) + Number(r.amount);
        });

        container.innerHTML = Object.entries(state.budgets).map(([dept, budget]) => {
            const spent = deptSpend[dept] || 0;
            const pct = budget > 0 ? (spent / budget * 100) : 0;
            const clampedPct = Math.min(pct, 100);
            const cls = pct > 90 ? 'over' : pct > 70 ? 'warning' : 'under';
            return `<div class="budget-bar-row">
                <span class="budget-dept-name">${deptLabel(dept)}</span>
                <div class="budget-bar-track">
                    <div class="budget-bar-fill ${cls}" style="width:${clampedPct}%"></div>
                    <span class="budget-bar-label">${pct.toFixed(0)}%</span>
                </div>
                <span class="budget-amounts"><strong>${fmtShort(spent)}</strong> / ${fmtShort(budget)}</span>
            </div>`;
        }).join('');
    }

    function buildDeptTable() {
        const tbody = $('#dept-tbody');
        if (!tbody) return;

        const deptSpend = {};
        state.receipts.forEach(r => {
            const dept = r.department || 'operations';
            deptSpend[dept] = (deptSpend[dept] || 0) + Number(r.amount);
        });

        tbody.innerHTML = Object.entries(state.budgets).map(([dept, budget]) => {
            const spent = deptSpend[dept] || 0;
            const remaining = budget - spent;
            const pct = budget > 0 ? (spent / budget * 100) : 0;
            const color = pct > 90 ? 'var(--red)' : pct > 70 ? 'var(--orange)' : 'var(--green)';
            return `<tr>
                <td><strong>${deptLabel(dept)}</strong></td>
                <td>${fmt(budget)}</td>
                <td>${fmt(spent)}</td>
                <td style="color:${remaining >= 0 ? 'var(--green)' : 'var(--red)'}">${fmt(remaining)}</td>
                <td><span style="color:${color};font-weight:600">${pct.toFixed(1)}%</span></td>
            </tr>`;
        }).join('');
    }

    function buildTaxCategories() {
        const taxMap = {
            'office-supplies': { label: 'Office Supplies (100% deductible)', rate: 1.0 },
            'software': { label: 'Software & SaaS (100% deductible)', rate: 1.0 },
            'travel': { label: 'Business Travel (100% deductible)', rate: 1.0 },
            'meals': { label: 'Meals & Entertainment (50% deductible)', rate: 0.5 },
            'equipment': { label: 'Equipment (Sect. 179 / Depreciation)', rate: 1.0 },
            'marketing': { label: 'Marketing & Advertising (100%)', rate: 1.0 },
            'utilities': { label: 'Utilities & Rent (100%)', rate: 1.0 },
            'professional-services': { label: 'Professional Services (100%)', rate: 1.0 },
            'shipping': { label: 'Shipping & Postage (100%)', rate: 1.0 }
        };

        const byCat = {};
        state.receipts.forEach(r => { byCat[r.category] = (byCat[r.category] || 0) + Number(r.amount); });

        const list = $('#tax-categories-list');
        if (!list) return;

        let totalDeductible = 0;
        list.innerHTML = Object.entries(taxMap).map(([cat, info]) => {
            const amount = byCat[cat] || 0;
            const deductible = amount * info.rate;
            totalDeductible += deductible;
            if (amount === 0) return '';
            return `<div class="tax-item">
                <span class="tax-item-name">${info.label}</span>
                <span class="tax-item-amount">${fmt(deductible)}</span>
            </div>`;
        }).filter(Boolean).join('');

        $('#tax-deductible').textContent = fmt(totalDeductible);
        $('#tax-savings').textContent = fmt(totalDeductible * 0.25);
    }

    function buildVendorAnalysis() {
        const tbody = $('#vendor-analysis-tbody');
        if (!tbody) return;

        const vendors = {};
        const totalSpend = state.receipts.reduce((s, r) => s + Number(r.amount), 0);
        state.receipts.forEach(r => {
            if (!vendors[r.vendor]) vendors[r.vendor] = { total: 0, count: 0 };
            vendors[r.vendor].total += Number(r.amount);
            vendors[r.vendor].count++;
        });

        const sorted = Object.entries(vendors).sort((a, b) => b[1].total - a[1].total).slice(0, 10);
        const terms = ['Net 30', 'Net 15', 'Net 60', 'Due on Receipt', 'Net 45'];

        tbody.innerHTML = sorted.map(([vendor, data]) => {
            const pctOfTotal = totalSpend > 0 ? (data.total / totalSpend * 100) : 0;
            const risk = pctOfTotal > 20 ? 'high' : pctOfTotal > 10 ? 'medium' : 'low';
            const term = terms[Math.floor(Math.random() * terms.length)];
            return `<tr>
                <td><strong>${escapeHtml(vendor)}</strong></td>
                <td class="amount">${fmt(data.total)}</td>
                <td>${data.count}</td>
                <td class="amount">${fmt(data.total / data.count)}</td>
                <td>${term}</td>
                <td>${pctOfTotal.toFixed(1)}%</td>
                <td><span class="risk-badge ${risk}">${risk}</span></td>
            </tr>`;
        }).join('');
    }

    function buildCashflowChart() {
        const ctx = $('#chart-cashflow');
        if (!ctx) return;
        if (cashflowChart) cashflowChart.destroy();

        const monthLabels = [];
        const inflows = [];
        const outflows = [];
        const netCash = [];
        let running = 2500000;

        for (let i = -6; i <= 6; i++) {
            const d = new Date();
            d.setMonth(d.getMonth() + i);
            monthLabels.push(d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }));

            const monthKey = d.toISOString().substring(0, 7);
            const monthExpenses = state.receipts.filter(r => r.date.startsWith(monthKey)).reduce((s, r) => s + Number(r.amount), 0);

            const inf = i <= 0 ? (monthExpenses * 2.4 || 50000 + Math.random() * 30000) : (55000 + Math.random() * 35000);
            const outf = i <= 0 ? (monthExpenses || 30000 + Math.random() * 20000) : (35000 + Math.random() * 25000);

            inflows.push(inf);
            outflows.push(outf);
            running += inf - outf;
            netCash.push(running);
        }

        cashflowChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: monthLabels,
                datasets: [
                    { label: 'Cash Balance', data: netCash, borderColor: '#D4A27F', backgroundColor: 'rgba(212,162,127,0.1)', fill: true, tension: 0.4, borderWidth: 2, pointRadius: 3 },
                    { label: 'Inflows', data: inflows, borderColor: '#7BC08C', borderDash: [5, 5], tension: 0.4, borderWidth: 1.5, pointRadius: 0 },
                    { label: 'Outflows', data: outflows, borderColor: '#E07B6B', borderDash: [5, 5], tension: 0.4, borderWidth: 1.5, pointRadius: 0 }
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { font: { size: 11 }, usePointStyle: true } }, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + fmtShort(c.parsed.y) } } },
                scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
                    y: { grid: { color: '#F0EAE3' }, ticks: { callback: v => fmtShort(v), font: { size: 11 } } }
                }
            }
        });
    }

    function buildYoYChart() {
        const ctx = $('#chart-yoy');
        if (!ctx) return;
        if (yoyChart) yoyChart.destroy();

        const cats = ['Software', 'Travel', 'Equipment', 'Marketing', 'Utilities', 'Services'];
        const thisYear = cats.map(() => Math.random() * 40000 + 5000);
        const lastYear = thisYear.map(v => v * (0.7 + Math.random() * 0.5));

        yoyChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: cats,
                datasets: [
                    { label: 'FY 2026', data: thisYear, backgroundColor: '#D4A27FAA', borderRadius: 4 },
                    { label: 'FY 2025', data: lastYear, backgroundColor: '#6B8AE066', borderRadius: 4 }
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { font: { size: 11 }, usePointStyle: true } }, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + fmtShort(c.parsed.y) } } },
                scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
                    y: { grid: { color: '#F0EAE3' }, ticks: { callback: v => fmtShort(v), font: { size: 11 } } }
                }
            }
        });
    }

    // ── Upload & Scan ──────────────────────────────────────
    const dropZone = $('#drop-zone');
    const fileInput = $('#file-input');
    const scanQueue = $('#scan-queue');
    const scanQueueList = $('#scan-queue-list');
    let pendingScans = [];

    if ($('#btn-browse-files')) $('#btn-browse-files').addEventListener('click', () => fileInput.click());
    if ($('#btn-quick-upload')) $('#btn-quick-upload').addEventListener('click', () => { navigate('upload'); fileInput.click(); });
    if (dropZone) {
        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
        dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('drag-over'); handleFiles(e.dataTransfer.files); });
    }
    if (fileInput) fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });

    function handleFiles(files) {
        if (!files.length) return;
        for (const file of files) {
            pendingScans.push({ id: uid(), filename: file.name, size: (file.size / 1024).toFixed(1) + ' KB', type: file.type, status: 'pending', extractedData: null });
        }
        if (scanQueue) scanQueue.style.display = 'block';
        renderScanQueue();
        toast(`${files.length} file(s) added to scan queue`, 'info');
    }

    function renderScanQueue() {
        if (!scanQueueList) return;
        scanQueueList.innerHTML = pendingScans.map(s => `
            <div class="scan-item" data-scan-id="${s.id}">
                <div class="scan-item-info"><div class="filename">${escapeHtml(s.filename)}</div><div class="file-meta">${s.size} · ${s.type || 'unknown'}</div></div>
                <span class="scan-status ${s.status}">${s.status}</span>
                <button class="btn btn-sm btn-primary scan-process-btn" ${s.status !== 'pending' ? 'disabled' : ''}>${s.status === 'done' ? 'Done' : 'Process'}</button>
            </div>`).join('');

        $$('.scan-process-btn').forEach((btn, idx) => {
            btn.addEventListener('click', () => processFile(pendingScans[idx]));
        });
    }

    function processFile(scan) {
        scan.status = 'processing';
        renderScanQueue();
        setTimeout(() => {
            const extracted = simulateExtraction(scan.filename);
            scan.extractedData = extracted;
            scan.status = 'done';
            renderScanQueue();
            const receipt = { id: uid(), date: extracted.date, vendor: extracted.vendor, category: extracted.category, amount: extracted.amount, description: extracted.description, department: extracted.department, source: 'upload', filename: scan.filename };
            state.receipts.push(receipt);
            saveState();
            addAuditEntry('create', `Uploaded: ${extracted.vendor}`, extracted.amount);
            toast(`Extracted: ${extracted.vendor} - ${fmt(extracted.amount)}`);
        }, 800 + Math.random() * 1200);
    }

    if ($('#btn-process-all')) {
        $('#btn-process-all').addEventListener('click', () => {
            pendingScans.filter(s => s.status === 'pending').forEach((s, i) => { setTimeout(() => processFile(s), i * 600); });
        });
    }

    function simulateExtraction(filename) {
        const vendors = ['Amazon Business', 'Staples', 'Office Depot', 'FedEx', 'Google Workspace', 'Adobe Creative Cloud', 'Slack', 'Zoom', 'Microsoft 365', 'Uber for Business', 'Delta Airlines', 'Hilton Hotels'];
        const categories = ['office-supplies', 'software', 'travel', 'meals', 'equipment', 'marketing', 'utilities', 'professional-services', 'shipping'];
        const depts = ['engineering', 'marketing', 'sales', 'operations', 'hr', 'finance'];
        return {
            vendor: vendors[Math.floor(Math.random() * vendors.length)],
            category: categories[Math.floor(Math.random() * categories.length)],
            amount: parseFloat((Math.random() * 500 + 10).toFixed(2)),
            date: daysAgo(Math.floor(Math.random() * 60)),
            description: `Extracted from ${filename}`,
            department: depts[Math.floor(Math.random() * depts.length)]
        };
    }

    // ── Manual Entry ───────────────────────────────────────
    const entryType = $('#entry-type');
    const invoiceFields = $('#invoice-fields');

    if (entryType) entryType.addEventListener('change', () => { invoiceFields.style.display = entryType.value === 'invoice' ? 'flex' : 'none'; });

    const entryDate = $('#entry-date');
    if (entryDate) entryDate.value = new Date().toISOString().split('T')[0];

    const manualForm = $('#manual-entry-form');
    if (manualForm) {
        manualForm.addEventListener('submit', e => {
            e.preventDefault();
            const type = entryType.value;
            const entry = {
                id: uid(),
                date: $('#entry-date').value,
                vendor: $('#entry-vendor').value,
                category: $('#entry-category').value,
                amount: parseFloat($('#entry-amount').value),
                description: $('#entry-description').value,
                department: $('#entry-department') ? $('#entry-department').value : 'operations',
                source: 'manual',
            };

            if (type === 'invoice') {
                entry.invoiceNumber = $('#entry-invoice-num').value || `INV-${String(entry.id).padStart(4, '0')}`;
                entry.dueDate = $('#entry-due-date').value || entry.date;
                entry.status = $('#entry-status').value;
                state.invoices.push(entry);
            } else {
                state.receipts.push(entry);
                if (entry.amount >= 500) {
                    state.approvals.push({
                        id: uid(), receiptId: entry.id, vendor: entry.vendor, amount: entry.amount,
                        category: entry.category, department: entry.department, date: entry.date,
                        submittedBy: currentUser ? currentUser.name : 'Unknown',
                        status: 'pending', submittedAt: new Date().toISOString()
                    });
                    updateApprovalBadge();
                }
            }

            saveState();
            addAuditEntry('create', `${type}: ${entry.vendor}`, entry.amount);
            toast(`${type === 'invoice' ? 'Invoice' : 'Receipt'} added: ${entry.vendor}`);
            e.target.reset();
            if (entryDate) entryDate.value = new Date().toISOString().split('T')[0];
            invoiceFields.style.display = 'none';
            entryType.value = 'receipt';
        });
    }

    // ── Receipts Table ─────────────────────────────────────
    function renderReceipts() {
        const filterEl = $('#receipt-filter-category');
        const sortEl = $('#receipt-sort');
        const searchEl = $('#global-search');
        if (!filterEl) return;

        const filter = filterEl.value;
        const sort = sortEl.value;
        const search = searchEl ? searchEl.value.toLowerCase() : '';

        let data = [...state.receipts];
        if (filter !== 'all') data = data.filter(r => r.category === filter);
        if (search) data = data.filter(r => r.vendor.toLowerCase().includes(search) || (r.description || '').toLowerCase().includes(search) || r.category.toLowerCase().includes(search));

        switch (sort) {
            case 'date-desc': data.sort((a, b) => b.date.localeCompare(a.date)); break;
            case 'date-asc': data.sort((a, b) => a.date.localeCompare(b.date)); break;
            case 'amount-desc': data.sort((a, b) => b.amount - a.amount); break;
            case 'amount-asc': data.sort((a, b) => a.amount - b.amount); break;
            case 'vendor-asc': data.sort((a, b) => a.vendor.localeCompare(b.vendor)); break;
        }

        const tbody = $('#receipts-tbody');
        const empty = $('#receipts-empty');

        if (!data.length) {
            tbody.innerHTML = '';
            empty.style.display = 'block';
            $('#receipts-count').textContent = '0 receipts';
            $('#receipts-total').textContent = 'Total: $0.00';
            return;
        }

        empty.style.display = 'none';
        const total = data.reduce((s, r) => s + r.amount, 0);
        $('#receipts-count').textContent = `${data.length} receipts`;
        $('#receipts-total').textContent = `Total: ${fmt(total)}`;

        tbody.innerHTML = data.map(r => `
            <tr data-id="${r.id}">
                <td><input type="checkbox" class="receipt-check" value="${r.id}"></td>
                <td>${fmtDate(r.date)}</td>
                <td><strong>${escapeHtml(r.vendor)}</strong></td>
                <td><span class="category-badge ${r.category}">${categoryLabel(r.category)}</span></td>
                <td><span class="dept-badge">${deptLabel(r.department || 'operations')}</span></td>
                <td class="amount">${fmt(r.amount)}</td>
                <td><span class="source-badge ${r.source}">${r.source}</span></td>
                <td>
                    <button class="action-btn view-btn" title="View" data-id="${r.id}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></button>
                    <button class="action-btn delete delete-receipt-btn" title="Delete" data-id="${r.id}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                </td>
            </tr>`).join('');

        $$('.view-btn').forEach(btn => { btn.addEventListener('click', () => showReceiptDetail(Number(btn.dataset.id))); });
        $$('.delete-receipt-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const r = state.receipts.find(r => r.id === Number(btn.dataset.id));
                state.receipts = state.receipts.filter(r => r.id !== Number(btn.dataset.id));
                saveState();
                if (r) addAuditEntry('delete', `Deleted: ${r.vendor}`, r.amount);
                renderReceipts();
                toast('Receipt deleted');
            });
        });
    }

    function showReceiptDetail(id) {
        const r = state.receipts.find(r => r.id === id);
        if (!r) return;
        $('#modal-title').textContent = 'Receipt Details';
        $('#modal-body').innerHTML = `
            <div class="detail-row"><span class="detail-label">Vendor</span><span class="detail-value">${escapeHtml(r.vendor)}</span></div>
            <div class="detail-row"><span class="detail-label">Date</span><span class="detail-value">${fmtDate(r.date)}</span></div>
            <div class="detail-row"><span class="detail-label">Amount</span><span class="detail-value amount">${fmt(r.amount)}</span></div>
            <div class="detail-row"><span class="detail-label">Category</span><span class="detail-value"><span class="category-badge ${r.category}">${categoryLabel(r.category)}</span></span></div>
            <div class="detail-row"><span class="detail-label">Department</span><span class="detail-value">${deptLabel(r.department || 'operations')}</span></div>
            <div class="detail-row"><span class="detail-label">Source</span><span class="detail-value"><span class="source-badge ${r.source}">${r.source}</span></span></div>
            ${r.description ? `<div class="detail-row"><span class="detail-label">Notes</span><span class="detail-value">${escapeHtml(r.description)}</span></div>` : ''}
            ${r.filename ? `<div class="detail-row"><span class="detail-label">File</span><span class="detail-value">${escapeHtml(r.filename)}</span></div>` : ''}`;
        $('#modal-footer').innerHTML = '<button class="btn btn-secondary modal-close-btn">Close</button>';
        $('#modal-overlay').classList.add('active');
        $('.modal-close-btn').addEventListener('click', closeModal);
    }

    if ($('#receipt-filter-category')) $('#receipt-filter-category').addEventListener('change', renderReceipts);
    if ($('#receipt-sort')) $('#receipt-sort').addEventListener('change', renderReceipts);
    if ($('#select-all-receipts')) $('#select-all-receipts').addEventListener('change', e => { $$('.receipt-check').forEach(c => c.checked = e.target.checked); });

    // ── Invoices ───────────────────────────────────────────
    function renderInvoices() {
        const filterEl = $('#invoice-filter-status');
        const sortEl = $('#invoice-sort');
        if (!filterEl) return;

        let data = [...state.invoices];
        if (filterEl.value !== 'all') data = data.filter(i => i.status === filterEl.value);

        switch (sortEl.value) {
            case 'due-date-asc': data.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '')); break;
            case 'due-date-desc': data.sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || '')); break;
            case 'amount-desc': data.sort((a, b) => b.amount - a.amount); break;
            case 'amount-asc': data.sort((a, b) => a.amount - b.amount); break;
        }

        const container = $('#invoice-cards');
        const empty = $('#invoices-empty');

        if (!data.length) { container.innerHTML = ''; empty.style.display = 'block'; return; }
        empty.style.display = 'none';

        container.innerHTML = data.map(inv => `
            <div class="invoice-card" data-id="${inv.id}">
                <div class="invoice-card-header">
                    <span class="invoice-number">${escapeHtml(inv.invoiceNumber || 'N/A')}</span>
                    <span class="invoice-status ${inv.status}">${inv.status}</span>
                </div>
                <div class="invoice-vendor">${escapeHtml(inv.vendor)}</div>
                <div class="invoice-meta"><span>Issued: ${fmtDate(inv.date)}</span><span>Due: ${inv.dueDate ? fmtDate(inv.dueDate) : 'N/A'}</span></div>
                <div class="invoice-amount">${fmt(inv.amount)}</div>
                <div class="invoice-actions">
                    ${inv.status !== 'paid' ? `<button class="btn btn-sm btn-primary mark-paid-btn" data-id="${inv.id}">Mark Paid</button>` : ''}
                    <button class="btn btn-sm btn-ghost delete-invoice-btn" data-id="${inv.id}">Delete</button>
                </div>
            </div>`).join('');

        $$('.mark-paid-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const inv = state.invoices.find(i => i.id === Number(btn.dataset.id));
                if (inv) { inv.status = 'paid'; saveState(); addAuditEntry('approve', `Paid: ${inv.vendor}`, inv.amount); renderInvoices(); toast('Invoice marked as paid'); }
            });
        });

        $$('.delete-invoice-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const inv = state.invoices.find(i => i.id === Number(btn.dataset.id));
                state.invoices = state.invoices.filter(i => i.id !== Number(btn.dataset.id));
                saveState();
                if (inv) addAuditEntry('delete', `Deleted invoice: ${inv.vendor}`, inv.amount);
                renderInvoices();
                toast('Invoice deleted');
            });
        });
    }

    if ($('#invoice-filter-status')) $('#invoice-filter-status').addEventListener('change', renderInvoices);
    if ($('#invoice-sort')) $('#invoice-sort').addEventListener('change', renderInvoices);

    // ── Local Scanner ──────────────────────────────────────
    if ($('#btn-scan-folder')) {
        $('#btn-scan-folder').addEventListener('click', async () => {
            if (!window.showDirectoryPicker) {
                toast('File System Access API not supported. Use Chrome or Edge.', 'error');
                return;
            }

            try {
                const dirHandle = await window.showDirectoryPicker();
                const progress = $('#scan-progress');
                const progressFill = $('#scan-progress-fill');
                const progressText = $('#scan-progress-text');
                const results = $('#local-scan-results');

                progress.style.display = 'block';
                progressText.textContent = 'Scanning...';
                progressFill.style.width = '10%';

                const extensions = [];
                if ($('#scan-receipts').checked) extensions.push('.pdf', '.jpg', '.jpeg', '.png');
                if ($('#scan-spreadsheets').checked) extensions.push('.csv', '.xlsx', '.xls');
                if ($('#scan-text').checked) extensions.push('.txt', '.rtf');

                const recursive = $('#scan-recursive').checked;
                const files = [];

                async function scanDir(handle, path) {
                    for await (const entry of handle.values()) {
                        if (entry.kind === 'file') {
                            const name = entry.name.toLowerCase();
                            if (extensions.some(ext => name.endsWith(ext))) {
                                files.push({ name: entry.name, path: path + '/' + entry.name, handle: entry });
                            }
                        } else if (entry.kind === 'directory' && recursive) {
                            await scanDir(entry, path + '/' + entry.name);
                        }
                    }
                }

                await scanDir(dirHandle, dirHandle.name);

                progressFill.style.width = '100%';
                progressText.textContent = `Found ${files.length} files`;

                if (!files.length) {
                    results.innerHTML = '<div class="empty-state small"><p>No matching files found in this directory.</p></div>';
                    addAuditEntry('create', `Local scan: ${dirHandle.name} (0 files)`, null);
                    return;
                }

                const fileIcons = { pdf: '📄', jpg: '🖼', jpeg: '🖼', png: '🖼', csv: '📊', xlsx: '📊', xls: '📊', txt: '📝', rtf: '📝' };

                results.innerHTML = `<div style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center">
                    <span style="font-size:13px;color:var(--claude-text-light)">${files.length} files found in <strong>${escapeHtml(dirHandle.name)}</strong></span>
                    <button class="btn btn-sm btn-primary" id="btn-import-scanned">Import All as Receipts</button>
                </div>` +
                files.map(f => {
                    const ext = f.name.split('.').pop().toLowerCase();
                    const icon = fileIcons[ext] || '📁';
                    return `<div class="scan-result-item">
                        <div class="scan-result-icon">${icon}</div>
                        <div class="scan-result-info"><div class="filename">${escapeHtml(f.name)}</div><div class="filepath">${escapeHtml(f.path)}</div></div>
                    </div>`;
                }).join('');

                addAuditEntry('create', `Local scan: ${dirHandle.name} (${files.length} files)`, null);

                const importBtn = $('#btn-import-scanned');
                if (importBtn) {
                    importBtn.addEventListener('click', () => {
                        files.forEach(f => {
                            const extracted = simulateExtraction(f.name);
                            state.receipts.push({ id: uid(), date: extracted.date, vendor: extracted.vendor, category: extracted.category, amount: extracted.amount, description: `Scanned from ${f.path}`, department: extracted.department, source: 'local-scan', filename: f.name });
                        });
                        saveState();
                        addAuditEntry('create', `Imported ${files.length} files from local scan`, null);
                        toast(`Imported ${files.length} files as receipts`);
                        importBtn.disabled = true;
                        importBtn.textContent = 'Imported';
                    });
                }
            } catch (err) {
                if (err.name !== 'AbortError') {
                    toast('Error scanning: ' + err.message, 'error');
                }
            }
        });
    }

    // ── Advanced Search ────────────────────────────────────
    if ($('#adv-search-btn')) {
        $('#adv-search-btn').addEventListener('click', performAdvancedSearch);
    }

    if ($('#adv-search-clear')) {
        $('#adv-search-clear').addEventListener('click', () => {
            $('#adv-search-query').value = '';
            $('#adv-search-type').value = 'all';
            $('#adv-date-from').value = '';
            $('#adv-date-to').value = '';
            $('#adv-amount-min').value = '';
            $('#adv-amount-max').value = '';
            $('#adv-search-category').value = 'all';
            $('#adv-search-dept').value = 'all';
            $('#adv-search-source').value = 'all';
            $('#search-results-card').style.display = 'none';
        });
    }

    function performAdvancedSearch() {
        const query = ($('#adv-search-query').value || '').toLowerCase();
        const type = $('#adv-search-type').value;
        const dateFrom = $('#adv-date-from').value;
        const dateTo = $('#adv-date-to').value;
        const amountMin = parseFloat($('#adv-amount-min').value) || 0;
        const amountMax = parseFloat($('#adv-amount-max').value) || Infinity;
        const category = $('#adv-search-category').value;
        const dept = $('#adv-search-dept').value;
        const source = $('#adv-search-source').value;

        let results = [];

        if (type === 'all' || type === 'receipt') {
            state.receipts.forEach(r => {
                results.push({ ...r, _type: 'receipt' });
            });
        }

        if (type === 'all' || type === 'invoice') {
            state.invoices.forEach(inv => {
                results.push({ ...inv, _type: 'invoice' });
            });
        }

        if (query) results = results.filter(r => r.vendor.toLowerCase().includes(query) || (r.description || '').toLowerCase().includes(query) || (r.invoiceNumber || '').toLowerCase().includes(query));
        if (dateFrom) results = results.filter(r => r.date >= dateFrom);
        if (dateTo) results = results.filter(r => r.date <= dateTo);
        results = results.filter(r => r.amount >= amountMin && r.amount <= amountMax);
        if (category !== 'all') results = results.filter(r => r.category === category);
        if (dept !== 'all') results = results.filter(r => (r.department || 'operations') === dept);
        if (source !== 'all') results = results.filter(r => r.source === source);

        results.sort((a, b) => b.date.localeCompare(a.date));

        const card = $('#search-results-card');
        card.style.display = 'block';
        const total = results.reduce((s, r) => s + Number(r.amount), 0);
        $('#search-result-count').textContent = `(${results.length} results)`;
        $('#search-result-total').textContent = fmt(total);

        const list = $('#search-results-list');
        if (!results.length) {
            list.innerHTML = '<div class="empty-state small"><p>No results match your filters.</p></div>';
            return;
        }

        list.innerHTML = results.slice(0, 50).map(r => `
            <div class="search-result-row">
                <span class="search-result-type ${r._type}">${r._type}</span>
                <div class="search-result-details">
                    <strong>${escapeHtml(r.vendor)}</strong>
                    <span>${fmtDate(r.date)} · ${categoryLabel(r.category)} · ${deptLabel(r.department || 'operations')}</span>
                </div>
                <div class="search-result-amount">${fmt(r.amount)}</div>
            </div>`).join('');
    }

    // ── Email Scraper ──────────────────────────────────────
    if ($('#btn-connect-email')) {
        $('#btn-connect-email').addEventListener('click', () => {
            if (!$('#email-address').value) { toast('Please enter an email address', 'error'); return; }
            toast('Simulating email connection...', 'info');
            setTimeout(() => {
                const results = generateEmailResults();
                $('#email-results').style.display = 'block';
                $('#email-results-list').innerHTML = results.map((r, i) => `
                    <div class="email-result-item" data-index="${i}">
                        <input type="checkbox" class="email-check" checked>
                        <div class="email-result-info"><div class="vendor">${escapeHtml(r.vendor)}</div><div class="meta">${fmtDate(r.date)} · ${categoryLabel(r.category)} · ${r.subject}</div></div>
                        <div class="email-result-amount">${fmt(r.amount)}</div>
                    </div>`).join('');
                window._emailResults = results;
                toast(`Found ${results.length} receipts in inbox`);
            }, 1500);
        });
    }

    function generateEmailResults() {
        const templates = [
            { vendor: 'Amazon Web Services', category: 'software', subject: 'Monthly AWS Invoice' },
            { vendor: 'Google Workspace', category: 'software', subject: 'G Suite Payment Receipt' },
            { vendor: 'Slack Technologies', category: 'software', subject: 'Slack Pro Plan Receipt' },
            { vendor: 'Adobe Inc.', category: 'software', subject: 'Creative Cloud Subscription' },
            { vendor: 'Zoom Video', category: 'software', subject: 'Zoom Business License' },
            { vendor: 'Microsoft', category: 'software', subject: 'Office 365 Business Premium' },
            { vendor: 'GitHub', category: 'software', subject: 'GitHub Team Plan' },
            { vendor: 'Stripe', category: 'professional-services', subject: 'Processing Fees' },
            { vendor: 'Uber for Business', category: 'travel', subject: 'Business Trip Receipt' },
            { vendor: 'Delta Air Lines', category: 'travel', subject: 'E-Ticket Confirmation' },
            { vendor: 'FedEx', category: 'shipping', subject: 'Shipping Invoice' },
            { vendor: 'Mailchimp', category: 'marketing', subject: 'Email Marketing Plan' },
        ];
        const count = 8 + Math.floor(Math.random() * 5);
        return Array.from({ length: count }, () => {
            const t = templates[Math.floor(Math.random() * templates.length)];
            return { ...t, amount: parseFloat((Math.random() * 800 + 20).toFixed(2)), date: daysAgo(Math.floor(Math.random() * 90)) };
        });
    }

    if ($('#btn-import-all')) {
        $('#btn-import-all').addEventListener('click', () => {
            const results = window._emailResults || [];
            const checks = $$('.email-check');
            let imported = 0;
            const depts = ['engineering', 'marketing', 'sales', 'operations', 'finance'];
            results.forEach((r, i) => {
                if (checks[i] && checks[i].checked) {
                    state.receipts.push({ id: uid(), date: r.date, vendor: r.vendor, category: r.category, amount: r.amount, description: r.subject, department: depts[Math.floor(Math.random() * depts.length)], source: 'email' });
                    imported++;
                }
            });
            saveState();
            addAuditEntry('create', `Imported ${imported} from email`, null);
            toast(`Imported ${imported} receipts from email`);
            $('#email-results').style.display = 'none';
        });
    }

    // ── Approvals ──────────────────────────────────────────
    function updateApprovalBadge() {
        const pending = state.approvals.filter(a => a.status === 'pending').length;
        const badge = $('#approval-badge');
        if (badge) {
            badge.textContent = pending;
            badge.style.display = pending > 0 ? 'inline-block' : 'none';
        }
    }

    function renderApprovals() {
        const filter = $('#approval-filter') ? $('#approval-filter').value : 'pending';
        let data = [...state.approvals];
        if (filter !== 'all') data = data.filter(a => a.status === filter);

        const pending = state.approvals.filter(a => a.status === 'pending');
        const approved = state.approvals.filter(a => a.status === 'approved');
        const rejected = state.approvals.filter(a => a.status === 'rejected');

        $('#approval-pending-count').textContent = pending.length;
        $('#approval-approved-count').textContent = approved.length;
        $('#approval-rejected-count').textContent = rejected.length;
        $('#approval-total-pending').textContent = fmtShort(pending.reduce((s, a) => s + a.amount, 0));

        const list = $('#approval-list');
        const empty = $('#approvals-empty');

        if (!data.length) { list.innerHTML = ''; empty.style.display = 'block'; return; }
        empty.style.display = 'none';

        list.innerHTML = data.map(a => {
            const urgency = a.amount >= 1000 ? 'urgent' : 'normal';
            const isPending = a.status === 'pending';
            return `<div class="approval-card ${urgency}">
                <div class="approval-card-amount">${fmt(a.amount)}</div>
                <div class="approval-card-info">
                    <strong>${escapeHtml(a.vendor)}</strong>
                    <span>${categoryLabel(a.category)} · ${deptLabel(a.department || 'operations')} · Submitted by ${escapeHtml(a.submittedBy)}</span>
                </div>
                <div class="approval-card-meta">${fmtDate(a.date)}<br><span class="approval-status-badge ${a.status}">${a.status}</span></div>
                <div class="approval-actions">
                    ${isPending && hasMinRole('finance-manager') ? `<button class="btn btn-sm btn-success approve-btn" data-id="${a.id}">Approve</button><button class="btn btn-sm btn-danger reject-btn" data-id="${a.id}">Reject</button>` : ''}
                </div>
            </div>`;
        }).join('');

        $$('.approve-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const a = state.approvals.find(x => x.id === Number(btn.dataset.id));
                if (a) { a.status = 'approved'; a.reviewedBy = currentUser ? currentUser.name : 'Unknown'; a.reviewedAt = new Date().toISOString(); saveState(); addAuditEntry('approve', `Approved: ${a.vendor}`, a.amount); updateApprovalBadge(); renderApprovals(); toast('Approved'); }
            });
        });

        $$('.reject-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const a = state.approvals.find(x => x.id === Number(btn.dataset.id));
                if (a) { a.status = 'rejected'; a.reviewedBy = currentUser ? currentUser.name : 'Unknown'; a.reviewedAt = new Date().toISOString(); saveState(); addAuditEntry('reject', `Rejected: ${a.vendor}`, a.amount); updateApprovalBadge(); renderApprovals(); toast('Rejected'); }
            });
        });
    }

    if ($('#approval-filter')) $('#approval-filter').addEventListener('change', renderApprovals);

    // ── Audit Trail ────────────────────────────────────────
    function renderAudit() {
        const filter = $('#audit-filter') ? $('#audit-filter').value : 'all';
        let data = [...auditLog];
        if (filter !== 'all') data = data.filter(a => a.action === filter);

        const tbody = $('#audit-tbody');
        if (!tbody) return;

        if (!data.length) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--claude-text-light);padding:40px">No audit entries.</td></tr>';
            return;
        }

        tbody.innerHTML = data.slice(0, 100).map(a => `
            <tr>
                <td style="white-space:nowrap">${fmtTimestamp(a.timestamp)}</td>
                <td><strong>${escapeHtml(a.user)}</strong></td>
                <td><span class="user-role-badge ${a.role}" style="color:var(--claude-text)">${a.role}</span></td>
                <td><span class="audit-action-badge ${a.action}">${a.action}</span></td>
                <td>${escapeHtml(a.details)}</td>
                <td class="amount">${a.amount ? fmt(a.amount) : '--'}</td>
            </tr>`).join('');
    }

    if ($('#audit-filter')) $('#audit-filter').addEventListener('change', renderAudit);

    // ── Export ──────────────────────────────────────────────
    function buildCSV() {
        const headers = ['ID', 'Type', 'Date', 'Vendor', 'Category', 'Department', 'Amount', 'Description', 'Source', 'Invoice #', 'Due Date', 'Status'];
        const rows = [headers.join(',')];
        state.receipts.forEach(r => { rows.push([r.id, 'Receipt', r.date, `"${r.vendor}"`, categoryLabel(r.category), deptLabel(r.department || 'operations'), r.amount, `"${(r.description || '').replace(/"/g, '""')}"`, r.source, '', '', ''].join(',')); });
        state.invoices.forEach(inv => { rows.push([inv.id, 'Invoice', inv.date, `"${inv.vendor}"`, categoryLabel(inv.category), deptLabel(inv.department || 'operations'), inv.amount, `"${(inv.description || '').replace(/"/g, '""')}"`, inv.source, inv.invoiceNumber || '', inv.dueDate || '', inv.status || ''].join(',')); });
        return rows.join('\n');
    }

    function buildJSON() { return JSON.stringify({ receipts: state.receipts, invoices: state.invoices, budgets: state.budgets, approvals: state.approvals }, null, 2); }

    function buildReport() {
        const all = [...state.receipts];
        const total = all.reduce((s, r) => s + r.amount, 0);
        const byCategory = {}, byVendor = {}, byMonth = {}, byDept = {};
        all.forEach(r => {
            byCategory[r.category] = (byCategory[r.category] || 0) + r.amount;
            byVendor[r.vendor] = (byVendor[r.vendor] || 0) + r.amount;
            const m = r.date.substring(0, 7); byMonth[m] = (byMonth[m] || 0) + r.amount;
            const dept = r.department || 'operations'; byDept[dept] = (byDept[dept] || 0) + r.amount;
        });

        let report = '════════════════════════════════════════════════════\n';
        report +=    '       RECEIPTVAULT CFO FINANCIAL REPORT\n';
        report +=    '════════════════════════════════════════════════════\n\n';
        report += `Generated: ${new Date().toLocaleString()}\n`;
        report += `Prepared for: ${currentUser ? currentUser.name + ' (' + currentUser.role + ')' : 'N/A'}\n\n`;
        report += `Total Receipts: ${all.length}\n`;
        report += `Total Invoices: ${state.invoices.length}\n`;
        report += `Total Spending: ${fmt(total)}\n`;
        report += `Average Transaction: ${fmt(all.length ? total / all.length : 0)}\n\n`;

        report += '── DEPARTMENT BUDGETS ──────────────────────────────\n';
        Object.entries(state.budgets).forEach(([dept, budget]) => {
            const spent = byDept[dept] || 0;
            const pct = budget > 0 ? (spent / budget * 100).toFixed(1) : '0.0';
            report += `  ${deptLabel(dept).padEnd(20)} Budget: ${fmt(budget).padStart(12)}  Spent: ${fmt(spent).padStart(12)}  (${pct}%)\n`;
        });

        report += '\n── BY CATEGORY ────────────────────────────────────\n';
        Object.entries(byCategory).sort((a, b) => b[1] - a[1]).forEach(([cat, amt]) => {
            report += `  ${categoryLabel(cat).padEnd(25)} ${fmt(amt).padStart(12)}  (${((amt / total) * 100).toFixed(1)}%)\n`;
        });

        report += '\n── TOP VENDORS ────────────────────────────────────\n';
        Object.entries(byVendor).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([v, amt]) => {
            report += `  ${v.padEnd(30)} ${fmt(amt).padStart(12)}\n`;
        });

        report += '\n── MONTHLY TREND ──────────────────────────────────\n';
        Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).forEach(([m, amt]) => {
            const bar = '█'.repeat(Math.min(Math.round(amt / (total / Math.max(Object.keys(byMonth).length, 1)) * 15), 40));
            report += `  ${m}  ${fmt(amt).padStart(12)}  ${bar}\n`;
        });

        if (state.invoices.length) {
            report += '\n── INVOICES SUMMARY ───────────────────────────────\n';
            const paid = state.invoices.filter(i => i.status === 'paid');
            const pending = state.invoices.filter(i => i.status === 'pending');
            const overdue = state.invoices.filter(i => i.status === 'overdue');
            report += `  Paid:    ${paid.length} (${fmt(paid.reduce((s, i) => s + i.amount, 0))})\n`;
            report += `  Pending: ${pending.length} (${fmt(pending.reduce((s, i) => s + i.amount, 0))})\n`;
            report += `  Overdue: ${overdue.length} (${fmt(overdue.reduce((s, i) => s + i.amount, 0))})\n`;
        }

        report += '\n════════════════════════════════════════════════════\n';
        return report;
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click();
        setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
    }

    if ($('#btn-export-csv')) $('#btn-export-csv').addEventListener('click', () => {
        if (!state.receipts.length && !state.invoices.length) { toast('No data to export', 'error'); return; }
        downloadBlob(new Blob([buildCSV()], { type: 'text/csv' }), 'receiptvault-export.csv');
        addAuditEntry('export', 'CSV export', null); toast('CSV downloaded');
    });

    if ($('#btn-export-json')) $('#btn-export-json').addEventListener('click', () => {
        if (!state.receipts.length && !state.invoices.length) { toast('No data to export', 'error'); return; }
        downloadBlob(new Blob([buildJSON()], { type: 'application/json' }), 'receiptvault-export.json');
        addAuditEntry('export', 'JSON export', null); toast('JSON downloaded');
    });

    if ($('#btn-export-report')) $('#btn-export-report').addEventListener('click', () => {
        if (!state.receipts.length && !state.invoices.length) { toast('No data to export', 'error'); return; }
        const report = buildReport();
        const preview = $('#export-preview');
        if (preview) { preview.style.display = 'block'; $('#export-preview-content').textContent = report; }
        downloadBlob(new Blob([report], { type: 'text/plain' }), 'receiptvault-cfo-report.txt');
        addAuditEntry('export', 'CFO report generated', null); toast('Report generated and downloaded');
    });

    if ($('#btn-close-preview')) $('#btn-close-preview').addEventListener('click', () => { $('#export-preview').style.display = 'none'; });

    // ZIP Export
    if ($('#btn-export-zip')) {
        $('#btn-export-zip').addEventListener('click', async () => {
            if (!state.receipts.length && !state.invoices.length) { toast('No data to export', 'error'); return; }
            toast('Building ZIP package...', 'info');
            try {
                const zip = new JSZip();
                const root = zip.folder('receiptvault-export');
                if ($('#exp-include-csv').checked) root.file('summary.csv', buildCSV());
                if ($('#exp-include-json').checked) root.file('data.json', buildJSON());
                if ($('#exp-include-receipts').checked && state.receipts.length) {
                    const rf = root.folder('receipts');
                    const byCategory = {};
                    state.receipts.forEach(r => { if (!byCategory[r.category]) byCategory[r.category] = []; byCategory[r.category].push(r); });
                    Object.entries(byCategory).forEach(([cat, items]) => {
                        const cf = rf.folder(categoryLabel(cat));
                        items.forEach(r => {
                            cf.file(`receipt-${r.id}-${r.vendor.replace(/[^a-zA-Z0-9]/g, '_')}.txt`,
                                [`Receipt #${r.id}`, `Vendor: ${r.vendor}`, `Date: ${r.date}`, `Amount: ${fmt(r.amount)}`, `Category: ${categoryLabel(r.category)}`, `Department: ${deptLabel(r.department || 'operations')}`, `Source: ${r.source}`, r.description ? `Notes: ${r.description}` : ''].filter(Boolean).join('\n'));
                        });
                    });
                }
                if ($('#exp-include-invoices').checked && state.invoices.length) {
                    const invf = root.folder('invoices');
                    state.invoices.forEach(inv => {
                        invf.file(`${inv.invoiceNumber || 'invoice-' + inv.id}.txt`,
                            [`Invoice: ${inv.invoiceNumber || 'N/A'}`, `Vendor: ${inv.vendor}`, `Date: ${inv.date}`, `Due: ${inv.dueDate || 'N/A'}`, `Amount: ${fmt(inv.amount)}`, `Status: ${inv.status}`, inv.description ? `Notes: ${inv.description}` : ''].filter(Boolean).join('\n'));
                    });
                }
                root.file('cfo-report.txt', buildReport());
                const blob = await zip.generateAsync({ type: 'blob' });
                downloadBlob(blob, 'receiptvault-export.zip');
                addAuditEntry('export', 'ZIP export', null); toast('ZIP package downloaded');
            } catch (err) { toast('Error creating ZIP: ' + err.message, 'error'); }
        });
    }

    // ── Search (global) ────────────────────────────────────
    let searchTimer;
    if ($('#global-search')) {
        $('#global-search').addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                const page = $('.page.active')?.id;
                if (page === 'page-receipts') renderReceipts();
            }, 300);
        });
    }

    // ── Modal ──────────────────────────────────────────────
    function closeModal() { $('#modal-overlay').classList.remove('active'); }
    if ($('#modal-close')) $('#modal-close').addEventListener('click', closeModal);
    if ($('#modal-overlay')) $('#modal-overlay').addEventListener('click', e => { if (e.target === $('#modal-overlay')) closeModal(); });

    // ── Sample Data ────────────────────────────────────────
    if ($('#btn-load-sample')) {
        $('#btn-load-sample').addEventListener('click', loadSampleData);
    }

    function loadSampleData() {
        const vendors = [
            { name: 'Amazon Business', cat: 'office-supplies', dept: 'operations' },
            { name: 'Staples', cat: 'office-supplies', dept: 'operations' },
            { name: 'Google Workspace', cat: 'software', dept: 'engineering' },
            { name: 'Adobe Creative Cloud', cat: 'software', dept: 'marketing' },
            { name: 'Slack', cat: 'software', dept: 'engineering' },
            { name: 'Zoom', cat: 'software', dept: 'operations' },
            { name: 'Microsoft 365', cat: 'software', dept: 'engineering' },
            { name: 'GitHub Team', cat: 'software', dept: 'engineering' },
            { name: 'AWS', cat: 'software', dept: 'engineering' },
            { name: 'Delta Airlines', cat: 'travel', dept: 'sales' },
            { name: 'Hilton Hotels', cat: 'travel', dept: 'sales' },
            { name: 'Uber for Business', cat: 'travel', dept: 'sales' },
            { name: 'Chipotle', cat: 'meals', dept: 'hr' },
            { name: 'DoorDash', cat: 'meals', dept: 'engineering' },
            { name: 'Dell Technologies', cat: 'equipment', dept: 'engineering' },
            { name: 'Apple', cat: 'equipment', dept: 'executive' },
            { name: 'Google Ads', cat: 'marketing', dept: 'marketing' },
            { name: 'Meta Ads', cat: 'marketing', dept: 'marketing' },
            { name: 'Mailchimp', cat: 'marketing', dept: 'marketing' },
            { name: 'Comcast Business', cat: 'utilities', dept: 'operations' },
            { name: 'FedEx', cat: 'shipping', dept: 'operations' },
            { name: 'Deloitte Consulting', cat: 'professional-services', dept: 'finance' },
            { name: 'Baker McKenzie LLP', cat: 'professional-services', dept: 'executive' },
        ];

        const amountRanges = {
            'office-supplies': [15, 250], 'software': [10, 500], 'travel': [80, 1200],
            'meals': [12, 85], 'equipment': [100, 3000], 'marketing': [50, 2000],
            'utilities': [60, 350], 'professional-services': [200, 5000], 'shipping': [8, 150],
        };

        for (let i = 0; i < 60; i++) {
            const v = vendors[Math.floor(Math.random() * vendors.length)];
            const range = amountRanges[v.cat];
            const amount = parseFloat((Math.random() * (range[1] - range[0]) + range[0]).toFixed(2));
            state.receipts.push({ id: uid(), date: daysAgo(Math.floor(Math.random() * 180)), vendor: v.name, category: v.cat, amount, description: '', department: v.dept, source: ['manual', 'upload', 'email'][Math.floor(Math.random() * 3)] });
        }

        const invoiceVendors = [
            { name: 'AWS', cat: 'software', desc: 'Cloud infrastructure', dept: 'engineering' },
            { name: 'Deloitte Consulting', cat: 'professional-services', desc: 'Q4 Advisory', dept: 'finance' },
            { name: 'Google Ads', cat: 'marketing', desc: 'Ad campaign', dept: 'marketing' },
            { name: 'WeWork', cat: 'utilities', desc: 'Co-working rent', dept: 'operations' },
            { name: 'Baker McKenzie LLP', cat: 'professional-services', desc: 'Legal retainer', dept: 'executive' },
            { name: 'Comcast Business', cat: 'utilities', desc: 'Internet & phone', dept: 'operations' },
            { name: 'Meta Ads', cat: 'marketing', desc: 'Social campaign', dept: 'marketing' },
            { name: 'Dell Technologies', cat: 'equipment', desc: 'Laptop fleet', dept: 'engineering' },
        ];

        const statuses = ['paid', 'pending', 'pending', 'overdue', 'paid', 'paid', 'pending', 'overdue'];
        invoiceVendors.forEach((v, i) => {
            const range = amountRanges[v.cat];
            const amount = parseFloat((Math.random() * (range[1] - range[0]) + range[0] + 500).toFixed(2));
            state.invoices.push({ id: uid(), invoiceNumber: `INV-2026-${String(i + 1).padStart(3, '0')}`, date: daysAgo(Math.floor(Math.random() * 60) + 10), dueDate: daysAgo(-Math.floor(Math.random() * 30)), vendor: v.name, category: v.cat, amount, description: v.desc, status: statuses[i], department: v.dept, source: 'manual' });
        });

        // Generate approval items for high-value receipts
        state.receipts.filter(r => r.amount >= 500 && state.approvals.length < 12).forEach(r => {
            state.approvals.push({
                id: uid(), receiptId: r.id, vendor: r.vendor, amount: r.amount,
                category: r.category, department: r.department, date: r.date,
                submittedBy: ['Alex Thompson', 'Emily Park', 'James Rodriguez'][Math.floor(Math.random() * 3)],
                status: ['pending', 'pending', 'approved', 'rejected'][Math.floor(Math.random() * 4)],
                submittedAt: new Date(r.date).toISOString()
            });
        });

        saveState();
        addAuditEntry('create', 'Sample data loaded', null);
        updateApprovalBadge();
        refreshDashboard();
        toast('Sample data loaded - 60 receipts, 8 invoices, approval items');
    }

    // ── Init ───────────────────────────────────────────────
    initAuth();

})();

/* ============================================
   ReceiptVault - Application Logic
   ============================================ */

(function () {
    'use strict';

    // ── State ──────────────────────────────────────────────
    const DB_KEY = 'receiptvault_data';
    let state = loadState();

    function defaultState() {
        return { receipts: [], invoices: [], nextId: 1 };
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(DB_KEY);
            if (raw) return JSON.parse(raw);
        } catch (_) {}
        return defaultState();
    }

    function saveState() {
        localStorage.setItem(DB_KEY, JSON.stringify(state));
        updateStorageIndicator();
    }

    // ── Helpers ────────────────────────────────────────────
    const $ = (s, p) => (p || document).querySelector(s);
    const $$ = (s, p) => [...(p || document).querySelectorAll(s)];

    function uid() { return state.nextId++; }

    function fmt(n) {
        return '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function fmtDate(d) {
        const dt = new Date(d);
        return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function categoryLabel(slug) {
        const map = {
            'office-supplies': 'Office Supplies',
            'software': 'Software & SaaS',
            'travel': 'Travel',
            'meals': 'Meals & Entertainment',
            'equipment': 'Equipment',
            'marketing': 'Marketing',
            'utilities': 'Utilities',
            'professional-services': 'Professional Services',
            'shipping': 'Shipping',
            'other': 'Other'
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

    // ── Navigation ─────────────────────────────────────────
    function navigate(page) {
        $$('.page').forEach(p => p.classList.remove('active'));
        $$('.nav-link').forEach(l => l.classList.remove('active'));
        const target = $(`#page-${page}`);
        const link = $(`.nav-link[data-page="${page}"]`);
        if (target) target.classList.add('active');
        if (link) link.classList.add('active');

        if (page === 'dashboard') refreshDashboard();
        if (page === 'receipts') renderReceipts();
        if (page === 'invoices') renderInvoices();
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
        $('#storage-count').textContent = `${totalItems} items`;
        const pct = Math.min(totalItems / 200 * 100, 100);
        $('#storage-fill').style.width = pct + '%';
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
        const period = $('#dashboard-period').value;
        const data = getFilteredData(period);

        // Stats
        const total = data.reduce((s, r) => s + Number(r.amount), 0);
        const pendingInv = state.invoices.filter(i => i.status === 'pending' || i.status === 'overdue');
        const pendingTotal = pendingInv.reduce((s, i) => s + Number(i.amount), 0);
        const avg = data.length ? total / data.length : 0;

        $('#stat-total-spending').textContent = fmt(total);
        $('#stat-total-receipts').textContent = data.length;
        $('#stat-pending-invoices').textContent = pendingInv.length;
        $('#stat-pending-amount').textContent = fmt(pendingTotal) + ' due';
        $('#stat-avg-transaction').textContent = fmt(avg);

        // Spending over time chart
        buildSpendingTimeChart(data);
        buildCategoryChart(data);
        buildVendorChart(data);
        buildMonthlyChart();
        buildRecentActivity();
    }

    function buildSpendingTimeChart(data) {
        const grouped = {};
        data.forEach(r => {
            const d = r.date;
            grouped[d] = (grouped[d] || 0) + Number(r.amount);
        });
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
                    label: 'Spending',
                    data: values,
                    borderColor: '#D4A27F',
                    backgroundColor: chartType === 'line' ? 'rgba(212,162,127,0.1)' : 'rgba(212,162,127,0.6)',
                    fill: chartType === 'line',
                    tension: 0.4,
                    pointRadius: chartType === 'line' ? 3 : 0,
                    pointBackgroundColor: '#D4A27F',
                    borderWidth: 2,
                    borderRadius: chartType === 'bar' ? 4 : 0,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: ctx => fmt(ctx.parsed.y)
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { maxTicksLimit: 10, font: { size: 11 } }
                    },
                    y: {
                        grid: { color: '#F0EAE3' },
                        ticks: {
                            callback: v => '$' + v.toLocaleString(),
                            font: { size: 11 }
                        }
                    }
                }
            }
        });
    }

    function buildCategoryChart(data) {
        const grouped = {};
        data.forEach(r => {
            grouped[r.category] = (grouped[r.category] || 0) + Number(r.amount);
        });
        const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1]);
        const labels = sorted.map(e => categoryLabel(e[0]));
        const values = sorted.map(e => e[1]);

        const ctx = $('#chart-category');
        if (categoryChart) categoryChart.destroy();
        categoryChart = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: values,
                    backgroundColor: chartColors.slice(0, labels.length),
                    borderWidth: 2,
                    borderColor: '#fff',
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { font: { size: 11 }, padding: 10, usePointStyle: true, pointStyleWidth: 10 }
                    },
                    tooltip: {
                        callbacks: { label: ctx => `${ctx.label}: ${fmt(ctx.parsed)}` }
                    }
                },
                cutout: '60%'
            }
        });
    }

    function buildVendorChart(data) {
        const grouped = {};
        data.forEach(r => {
            grouped[r.vendor] = (grouped[r.vendor] || 0) + Number(r.amount);
        });
        const sorted = Object.entries(grouped).sort((a, b) => b[1] - a[1]).slice(0, 8);
        const labels = sorted.map(e => e[0]);
        const values = sorted.map(e => e[1]);

        const ctx = $('#chart-vendors');
        if (vendorChart) vendorChart.destroy();
        vendorChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Spending',
                    data: values,
                    backgroundColor: chartColors.slice(0, labels.length).map(c => c + 'CC'),
                    borderRadius: 5,
                    borderSkipped: false,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: ctx => fmt(ctx.parsed.x) } }
                },
                scales: {
                    x: {
                        grid: { color: '#F0EAE3' },
                        ticks: { callback: v => '$' + v.toLocaleString(), font: { size: 11 } }
                    },
                    y: {
                        grid: { display: false },
                        ticks: { font: { size: 11 } }
                    }
                }
            }
        });
    }

    function buildMonthlyChart() {
        const months = {};
        state.receipts.forEach(r => {
            const m = r.date.substring(0, 7); // YYYY-MM
            months[m] = (months[m] || 0) + Number(r.amount);
        });
        const sorted = Object.entries(months).sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
        const labels = sorted.map(e => {
            const [y, m] = e[0].split('-');
            return new Date(y, m - 1).toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
        });
        const values = sorted.map(e => e[1]);

        const ctx = $('#chart-monthly');
        if (monthlyChart) monthlyChart.destroy();
        monthlyChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels,
                datasets: [{
                    label: 'Monthly Spending',
                    data: values,
                    backgroundColor: '#6B8AE0AA',
                    borderRadius: 5,
                    borderSkipped: false,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: ctx => fmt(ctx.parsed.y) } }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { font: { size: 11 } } },
                    y: {
                        grid: { color: '#F0EAE3' },
                        ticks: { callback: v => '$' + v.toLocaleString(), font: { size: 11 } }
                    }
                }
            }
        });
    }

    function buildRecentActivity() {
        const list = $('#recent-activity-list');
        const all = [...state.receipts, ...state.invoices]
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 8);

        if (!all.length) {
            list.innerHTML = '<div class="empty-state small">No recent activity. Upload receipts or add entries to get started.</div>';
            return;
        }

        list.innerHTML = all.map(item => {
            const isInvoice = !!item.invoiceNumber;
            const icon = isInvoice ? '📄' : '🧾';
            const bgColor = isInvoice ? 'var(--orange-light)' : 'var(--blue-light)';
            return `
                <div class="activity-item">
                    <div class="activity-icon" style="background:${bgColor}">${icon}</div>
                    <div class="activity-details">
                        <strong>${item.vendor}</strong>
                        <span>${fmtDate(item.date)} &middot; ${categoryLabel(item.category)}</span>
                    </div>
                    <div class="activity-amount">${fmt(item.amount)}</div>
                </div>`;
        }).join('');
    }

    // Chart toggle
    $$('.chart-toggle').forEach(btn => {
        btn.addEventListener('click', () => {
            $$('.chart-toggle').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            refreshDashboard();
        });
    });

    $('#dashboard-period').addEventListener('change', refreshDashboard);

    // ── Upload & Scan ──────────────────────────────────────
    const dropZone = $('#drop-zone');
    const fileInput = $('#file-input');
    const scanQueue = $('#scan-queue');
    const scanQueueList = $('#scan-queue-list');
    let pendingScans = [];

    $('#btn-browse-files').addEventListener('click', () => fileInput.click());
    $('#btn-quick-upload').addEventListener('click', () => {
        navigate('upload');
        fileInput.click();
    });

    dropZone.addEventListener('click', () => fileInput.click());

    dropZone.addEventListener('dragover', e => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
    });

    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove('drag-over');
    });

    dropZone.addEventListener('drop', e => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', () => {
        handleFiles(fileInput.files);
        fileInput.value = '';
    });

    function handleFiles(files) {
        if (!files.length) return;

        for (const file of files) {
            const scan = {
                id: uid(),
                filename: file.name,
                size: (file.size / 1024).toFixed(1) + ' KB',
                type: file.type,
                status: 'pending',
                extractedData: null
            };
            pendingScans.push(scan);
        }

        scanQueue.style.display = 'block';
        renderScanQueue();
        toast(`${files.length} file(s) added to scan queue`, 'info');
    }

    function renderScanQueue() {
        scanQueueList.innerHTML = pendingScans.map(s => `
            <div class="scan-item" data-scan-id="${s.id}">
                <div class="scan-item-info">
                    <div class="filename">${s.filename}</div>
                    <div class="file-meta">${s.size} &middot; ${s.type || 'unknown'}</div>
                </div>
                <span class="scan-status ${s.status}">${s.status}</span>
                <button class="btn btn-sm btn-primary scan-process-btn" ${s.status !== 'pending' ? 'disabled' : ''}>
                    ${s.status === 'done' ? 'Done' : 'Process'}
                </button>
            </div>
        `).join('');

        // Individual process buttons
        $$('.scan-process-btn').forEach((btn, idx) => {
            btn.addEventListener('click', () => processFile(pendingScans[idx]));
        });
    }

    function processFile(scan) {
        scan.status = 'processing';
        renderScanQueue();

        setTimeout(() => {
            // Simulate OCR / parsing extraction
            const extracted = simulateExtraction(scan.filename);
            scan.extractedData = extracted;
            scan.status = 'done';
            renderScanQueue();

            // Add to receipts
            const receipt = {
                id: uid(),
                date: extracted.date,
                vendor: extracted.vendor,
                category: extracted.category,
                amount: extracted.amount,
                description: extracted.description,
                source: 'upload',
                filename: scan.filename,
            };
            state.receipts.push(receipt);
            saveState();
            toast(`Extracted: ${extracted.vendor} - ${fmt(extracted.amount)}`);
        }, 800 + Math.random() * 1200);
    }

    $('#btn-process-all').addEventListener('click', () => {
        const pending = pendingScans.filter(s => s.status === 'pending');
        pending.forEach((s, i) => {
            setTimeout(() => processFile(s), i * 600);
        });
    });

    function simulateExtraction(filename) {
        const vendors = ['Amazon Business', 'Staples', 'Office Depot', 'FedEx', 'UPS',
            'Google Workspace', 'Adobe Creative Cloud', 'Slack Technologies',
            'Zoom Video', 'Microsoft 365', 'Uber for Business', 'Delta Airlines',
            'Hilton Hotels', 'WeWork', 'Costco Business'];
        const categories = ['office-supplies', 'software', 'travel', 'meals', 'equipment',
            'marketing', 'utilities', 'professional-services', 'shipping'];

        const vendor = vendors[Math.floor(Math.random() * vendors.length)];
        const category = categories[Math.floor(Math.random() * categories.length)];
        const amount = (Math.random() * 500 + 10).toFixed(2);
        const daysBack = Math.floor(Math.random() * 60);

        return {
            vendor,
            category,
            amount: parseFloat(amount),
            date: daysAgo(daysBack),
            description: `Extracted from ${filename}`,
        };
    }

    // ── Manual Entry ───────────────────────────────────────
    const entryType = $('#entry-type');
    const invoiceFields = $('#invoice-fields');

    entryType.addEventListener('change', () => {
        invoiceFields.style.display = entryType.value === 'invoice' ? 'flex' : 'none';
    });

    // Set default date to today
    $('#entry-date').value = new Date().toISOString().split('T')[0];

    $('#manual-entry-form').addEventListener('submit', e => {
        e.preventDefault();
        const type = entryType.value;

        const entry = {
            id: uid(),
            date: $('#entry-date').value,
            vendor: $('#entry-vendor').value,
            category: $('#entry-category').value,
            amount: parseFloat($('#entry-amount').value),
            description: $('#entry-description').value,
            source: 'manual',
        };

        if (type === 'invoice') {
            entry.invoiceNumber = $('#entry-invoice-num').value || `INV-${String(entry.id).padStart(4, '0')}`;
            entry.dueDate = $('#entry-due-date').value || entry.date;
            entry.status = $('#entry-status').value;
            state.invoices.push(entry);
        } else {
            state.receipts.push(entry);
        }

        saveState();
        toast(`${type === 'invoice' ? 'Invoice' : 'Receipt'} added: ${entry.vendor}`);
        e.target.reset();
        $('#entry-date').value = new Date().toISOString().split('T')[0];
        invoiceFields.style.display = 'none';
        entryType.value = 'receipt';
    });

    // ── Receipts Table ─────────────────────────────────────
    function renderReceipts() {
        const filter = $('#receipt-filter-category').value;
        const sort = $('#receipt-sort').value;
        const search = $('#global-search').value.toLowerCase();

        let data = [...state.receipts];

        // Filter
        if (filter !== 'all') data = data.filter(r => r.category === filter);

        // Search
        if (search) {
            data = data.filter(r =>
                r.vendor.toLowerCase().includes(search) ||
                (r.description || '').toLowerCase().includes(search) ||
                r.category.toLowerCase().includes(search)
            );
        }

        // Sort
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
                <td class="amount">${fmt(r.amount)}</td>
                <td><span class="source-badge ${r.source}">${r.source}</span></td>
                <td>
                    <button class="action-btn view-btn" title="View details" data-id="${r.id}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    </button>
                    <button class="action-btn delete delete-receipt-btn" title="Delete" data-id="${r.id}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                </td>
            </tr>
        `).join('');

        // View buttons
        $$('.view-btn').forEach(btn => {
            btn.addEventListener('click', () => showReceiptDetail(Number(btn.dataset.id)));
        });

        // Delete buttons
        $$('.delete-receipt-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                state.receipts = state.receipts.filter(r => r.id !== Number(btn.dataset.id));
                saveState();
                renderReceipts();
                toast('Receipt deleted');
            });
        });
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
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
            <div class="detail-row"><span class="detail-label">Source</span><span class="detail-value"><span class="source-badge ${r.source}">${r.source}</span></span></div>
            ${r.description ? `<div class="detail-row"><span class="detail-label">Notes</span><span class="detail-value">${escapeHtml(r.description)}</span></div>` : ''}
            ${r.filename ? `<div class="detail-row"><span class="detail-label">File</span><span class="detail-value">${escapeHtml(r.filename)}</span></div>` : ''}
        `;
        $('#modal-footer').innerHTML = '<button class="btn btn-secondary modal-close-btn">Close</button>';
        $('#modal-overlay').classList.add('active');

        $('.modal-close-btn').addEventListener('click', closeModal);
    }

    $('#receipt-filter-category').addEventListener('change', renderReceipts);
    $('#receipt-sort').addEventListener('change', renderReceipts);
    $('#select-all-receipts').addEventListener('change', e => {
        $$('.receipt-check').forEach(c => c.checked = e.target.checked);
    });

    // ── Invoices ───────────────────────────────────────────
    function renderInvoices() {
        const filter = $('#invoice-filter-status').value;
        const sort = $('#invoice-sort').value;

        let data = [...state.invoices];

        if (filter !== 'all') data = data.filter(i => i.status === filter);

        switch (sort) {
            case 'due-date-asc': data.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '')); break;
            case 'due-date-desc': data.sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || '')); break;
            case 'amount-desc': data.sort((a, b) => b.amount - a.amount); break;
            case 'amount-asc': data.sort((a, b) => a.amount - b.amount); break;
        }

        const container = $('#invoice-cards');
        const empty = $('#invoices-empty');

        if (!data.length) {
            container.innerHTML = '';
            empty.style.display = 'block';
            return;
        }

        empty.style.display = 'none';

        container.innerHTML = data.map(inv => `
            <div class="invoice-card" data-id="${inv.id}">
                <div class="invoice-card-header">
                    <span class="invoice-number">${escapeHtml(inv.invoiceNumber || 'N/A')}</span>
                    <span class="invoice-status ${inv.status}">${inv.status}</span>
                </div>
                <div class="invoice-vendor">${escapeHtml(inv.vendor)}</div>
                <div class="invoice-meta">
                    <span>Issued: ${fmtDate(inv.date)}</span>
                    <span>Due: ${inv.dueDate ? fmtDate(inv.dueDate) : 'N/A'}</span>
                </div>
                <div class="invoice-amount">${fmt(inv.amount)}</div>
                <div class="invoice-actions">
                    ${inv.status !== 'paid' ? `<button class="btn btn-sm btn-primary mark-paid-btn" data-id="${inv.id}">Mark Paid</button>` : ''}
                    <button class="btn btn-sm btn-ghost delete-invoice-btn" data-id="${inv.id}">Delete</button>
                </div>
            </div>
        `).join('');

        $$('.mark-paid-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const inv = state.invoices.find(i => i.id === Number(btn.dataset.id));
                if (inv) {
                    inv.status = 'paid';
                    saveState();
                    renderInvoices();
                    toast('Invoice marked as paid');
                }
            });
        });

        $$('.delete-invoice-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                state.invoices = state.invoices.filter(i => i.id !== Number(btn.dataset.id));
                saveState();
                renderInvoices();
                toast('Invoice deleted');
            });
        });
    }

    $('#invoice-filter-status').addEventListener('change', renderInvoices);
    $('#invoice-sort').addEventListener('change', renderInvoices);

    // ── Email Scraper ──────────────────────────────────────
    $('#btn-connect-email').addEventListener('click', () => {
        const email = $('#email-address').value;
        if (!email) {
            toast('Please enter an email address', 'error');
            return;
        }

        toast('Simulating email connection...', 'info');

        setTimeout(() => {
            const results = generateEmailResults();
            const container = $('#email-results');
            const list = $('#email-results-list');

            container.style.display = 'block';

            list.innerHTML = results.map((r, i) => `
                <div class="email-result-item" data-index="${i}">
                    <input type="checkbox" class="email-check" checked>
                    <div class="email-result-info">
                        <div class="vendor">${escapeHtml(r.vendor)}</div>
                        <div class="meta">${fmtDate(r.date)} &middot; ${categoryLabel(r.category)} &middot; ${r.subject}</div>
                    </div>
                    <div class="email-result-amount">${fmt(r.amount)}</div>
                </div>
            `).join('');

            window._emailResults = results;
            toast(`Found ${results.length} receipts in inbox`);
        }, 1500);
    });

    function generateEmailResults() {
        const templates = [
            { vendor: 'Amazon Web Services', category: 'software', subject: 'Monthly AWS Invoice' },
            { vendor: 'Google Workspace', category: 'software', subject: 'G Suite Payment Receipt' },
            { vendor: 'Slack Technologies', category: 'software', subject: 'Slack Pro Plan Receipt' },
            { vendor: 'Adobe Inc.', category: 'software', subject: 'Creative Cloud Subscription' },
            { vendor: 'Zoom Video Communications', category: 'software', subject: 'Zoom Business License' },
            { vendor: 'Microsoft', category: 'software', subject: 'Office 365 Business Premium' },
            { vendor: 'Dropbox', category: 'software', subject: 'Dropbox Business Advanced' },
            { vendor: 'GitHub', category: 'software', subject: 'GitHub Team Plan' },
            { vendor: 'Stripe', category: 'professional-services', subject: 'Processing Fees Statement' },
            { vendor: 'Uber for Business', category: 'travel', subject: 'Business Trip Receipt' },
            { vendor: 'Delta Air Lines', category: 'travel', subject: 'E-Ticket Confirmation' },
            { vendor: 'Hilton Hotels', category: 'travel', subject: 'Hotel Booking Receipt' },
            { vendor: 'FedEx', category: 'shipping', subject: 'Shipping Invoice' },
            { vendor: 'Mailchimp', category: 'marketing', subject: 'Email Marketing Plan' },
            { vendor: 'HubSpot', category: 'marketing', subject: 'CRM Professional Receipt' },
        ];

        const count = 8 + Math.floor(Math.random() * 7);
        const results = [];

        for (let i = 0; i < count; i++) {
            const t = templates[Math.floor(Math.random() * templates.length)];
            results.push({
                ...t,
                amount: parseFloat((Math.random() * 800 + 20).toFixed(2)),
                date: daysAgo(Math.floor(Math.random() * 90)),
            });
        }
        return results;
    }

    $('#btn-import-all').addEventListener('click', () => {
        const results = window._emailResults || [];
        const checks = $$('.email-check');
        let imported = 0;

        results.forEach((r, i) => {
            if (checks[i] && checks[i].checked) {
                state.receipts.push({
                    id: uid(),
                    date: r.date,
                    vendor: r.vendor,
                    category: r.category,
                    amount: r.amount,
                    description: r.subject,
                    source: 'email',
                });
                imported++;
            }
        });

        saveState();
        toast(`Imported ${imported} receipts from email`);
        $('#email-results').style.display = 'none';
    });

    // ── Export ──────────────────────────────────────────────
    function buildCSV() {
        const headers = ['ID', 'Type', 'Date', 'Vendor', 'Category', 'Amount', 'Description', 'Source', 'Invoice #', 'Due Date', 'Status'];
        const rows = [headers.join(',')];

        state.receipts.forEach(r => {
            rows.push([
                r.id, 'Receipt', r.date, `"${r.vendor}"`, categoryLabel(r.category),
                r.amount, `"${(r.description || '').replace(/"/g, '""')}"`, r.source, '', '', ''
            ].join(','));
        });

        state.invoices.forEach(inv => {
            rows.push([
                inv.id, 'Invoice', inv.date, `"${inv.vendor}"`, categoryLabel(inv.category),
                inv.amount, `"${(inv.description || '').replace(/"/g, '""')}"`, inv.source,
                inv.invoiceNumber || '', inv.dueDate || '', inv.status || ''
            ].join(','));
        });

        return rows.join('\n');
    }

    function buildJSON() {
        return JSON.stringify({ receipts: state.receipts, invoices: state.invoices }, null, 2);
    }

    function buildReport() {
        const all = [...state.receipts];
        const total = all.reduce((s, r) => s + r.amount, 0);
        const byCategory = {};
        const byVendor = {};
        const byMonth = {};

        all.forEach(r => {
            byCategory[r.category] = (byCategory[r.category] || 0) + r.amount;
            byVendor[r.vendor] = (byVendor[r.vendor] || 0) + r.amount;
            const m = r.date.substring(0, 7);
            byMonth[m] = (byMonth[m] || 0) + r.amount;
        });

        let report = '═══════════════════════════════════════════════\n';
        report +=    '       RECEIPTVAULT - SPENDING REPORT\n';
        report +=    '═══════════════════════════════════════════════\n\n';
        report += `Generated: ${new Date().toLocaleString()}\n`;
        report += `Total Receipts: ${all.length}\n`;
        report += `Total Invoices: ${state.invoices.length}\n`;
        report += `Total Spending: ${fmt(total)}\n`;
        report += `Average Transaction: ${fmt(all.length ? total / all.length : 0)}\n\n`;

        report += '── BY CATEGORY ────────────────────────────────\n';
        Object.entries(byCategory)
            .sort((a, b) => b[1] - a[1])
            .forEach(([cat, amt]) => {
                const pct = ((amt / total) * 100).toFixed(1);
                report += `  ${categoryLabel(cat).padEnd(25)} ${fmt(amt).padStart(12)}  (${pct}%)\n`;
            });

        report += '\n── TOP VENDORS ────────────────────────────────\n';
        Object.entries(byVendor)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .forEach(([v, amt]) => {
                report += `  ${v.padEnd(30)} ${fmt(amt).padStart(12)}\n`;
            });

        report += '\n── MONTHLY TREND ──────────────────────────────\n';
        Object.entries(byMonth)
            .sort((a, b) => a[0].localeCompare(b[0]))
            .forEach(([m, amt]) => {
                const bar = '█'.repeat(Math.round(amt / (total / Object.keys(byMonth).length) * 15));
                report += `  ${m}  ${fmt(amt).padStart(12)}  ${bar}\n`;
            });

        if (state.invoices.length) {
            report += '\n── INVOICES SUMMARY ───────────────────────────\n';
            const paid = state.invoices.filter(i => i.status === 'paid');
            const pending = state.invoices.filter(i => i.status === 'pending');
            const overdue = state.invoices.filter(i => i.status === 'overdue');
            report += `  Paid:    ${paid.length} (${fmt(paid.reduce((s, i) => s + i.amount, 0))})\n`;
            report += `  Pending: ${pending.length} (${fmt(pending.reduce((s, i) => s + i.amount, 0))})\n`;
            report += `  Overdue: ${overdue.length} (${fmt(overdue.reduce((s, i) => s + i.amount, 0))})\n`;
        }

        report += '\n═══════════════════════════════════════════════\n';
        return report;
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
    }

    $('#btn-export-csv').addEventListener('click', () => {
        if (!state.receipts.length && !state.invoices.length) {
            toast('No data to export', 'error');
            return;
        }
        const csv = buildCSV();
        downloadBlob(new Blob([csv], { type: 'text/csv' }), 'receiptvault-export.csv');
        toast('CSV downloaded');
    });

    $('#btn-export-json').addEventListener('click', () => {
        if (!state.receipts.length && !state.invoices.length) {
            toast('No data to export', 'error');
            return;
        }
        const json = buildJSON();
        downloadBlob(new Blob([json], { type: 'application/json' }), 'receiptvault-export.json');
        toast('JSON downloaded');
    });

    $('#btn-export-report').addEventListener('click', () => {
        if (!state.receipts.length && !state.invoices.length) {
            toast('No data to export', 'error');
            return;
        }
        const report = buildReport();
        const preview = $('#export-preview');
        preview.style.display = 'block';
        $('#export-preview-content').textContent = report;
        downloadBlob(new Blob([report], { type: 'text/plain' }), 'receiptvault-report.txt');
        toast('Report generated and downloaded');
    });

    $('#btn-close-preview').addEventListener('click', () => {
        $('#export-preview').style.display = 'none';
    });

    // ZIP Export
    $('#btn-export-zip').addEventListener('click', async () => {
        if (!state.receipts.length && !state.invoices.length) {
            toast('No data to export', 'error');
            return;
        }

        toast('Building ZIP package...', 'info');

        try {
            const zip = new JSZip();

            // Root folder
            const root = zip.folder('receiptvault-export');

            // CSV
            if ($('#exp-include-csv').checked) {
                root.file('summary.csv', buildCSV());
            }

            // JSON
            if ($('#exp-include-json').checked) {
                root.file('data.json', buildJSON());
            }

            // Receipts folder
            if ($('#exp-include-receipts').checked && state.receipts.length) {
                const receiptsFolder = root.folder('receipts');

                // Group by category
                const byCategory = {};
                state.receipts.forEach(r => {
                    if (!byCategory[r.category]) byCategory[r.category] = [];
                    byCategory[r.category].push(r);
                });

                Object.entries(byCategory).forEach(([cat, items]) => {
                    const catFolder = receiptsFolder.folder(categoryLabel(cat));
                    items.forEach(r => {
                        const content = [
                            `Receipt #${r.id}`,
                            `Vendor: ${r.vendor}`,
                            `Date: ${r.date}`,
                            `Amount: ${fmt(r.amount)}`,
                            `Category: ${categoryLabel(r.category)}`,
                            `Source: ${r.source}`,
                            r.description ? `Notes: ${r.description}` : '',
                            r.filename ? `Original File: ${r.filename}` : '',
                        ].filter(Boolean).join('\n');
                        catFolder.file(`receipt-${r.id}-${r.vendor.replace(/[^a-zA-Z0-9]/g, '_')}.txt`, content);
                    });
                });
            }

            // Invoices folder
            if ($('#exp-include-invoices').checked && state.invoices.length) {
                const invoicesFolder = root.folder('invoices');
                state.invoices.forEach(inv => {
                    const content = [
                        `Invoice: ${inv.invoiceNumber || 'N/A'}`,
                        `Vendor: ${inv.vendor}`,
                        `Date: ${inv.date}`,
                        `Due Date: ${inv.dueDate || 'N/A'}`,
                        `Amount: ${fmt(inv.amount)}`,
                        `Status: ${inv.status}`,
                        `Category: ${categoryLabel(inv.category)}`,
                        inv.description ? `Notes: ${inv.description}` : '',
                    ].filter(Boolean).join('\n');
                    invoicesFolder.file(`${inv.invoiceNumber || 'invoice-' + inv.id}.txt`, content);
                });
            }

            // Report
            root.file('spending-report.txt', buildReport());

            const blob = await zip.generateAsync({ type: 'blob' });
            downloadBlob(blob, 'receiptvault-export.zip');
            toast('ZIP package downloaded');
        } catch (err) {
            toast('Error creating ZIP: ' + err.message, 'error');
        }
    });

    // ── Search ─────────────────────────────────────────────
    let searchTimer;
    $('#global-search').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            const page = $('.page.active')?.id;
            if (page === 'page-receipts') renderReceipts();
        }, 300);
    });

    // ── Modal ──────────────────────────────────────────────
    function closeModal() {
        $('#modal-overlay').classList.remove('active');
    }

    $('#modal-close').addEventListener('click', closeModal);
    $('#modal-overlay').addEventListener('click', e => {
        if (e.target === $('#modal-overlay')) closeModal();
    });

    // ── Sample Data ────────────────────────────────────────
    $('#btn-load-sample').addEventListener('click', loadSampleData);

    function loadSampleData() {
        const vendors = [
            { name: 'Amazon Business', cat: 'office-supplies' },
            { name: 'Staples', cat: 'office-supplies' },
            { name: 'Office Depot', cat: 'office-supplies' },
            { name: 'Google Workspace', cat: 'software' },
            { name: 'Adobe Creative Cloud', cat: 'software' },
            { name: 'Slack', cat: 'software' },
            { name: 'Zoom', cat: 'software' },
            { name: 'Microsoft 365', cat: 'software' },
            { name: 'GitHub Team', cat: 'software' },
            { name: 'AWS', cat: 'software' },
            { name: 'Delta Airlines', cat: 'travel' },
            { name: 'United Airlines', cat: 'travel' },
            { name: 'Hilton Hotels', cat: 'travel' },
            { name: 'Marriott', cat: 'travel' },
            { name: 'Uber for Business', cat: 'travel' },
            { name: 'Lyft Business', cat: 'travel' },
            { name: 'Chipotle', cat: 'meals' },
            { name: 'Sweetgreen', cat: 'meals' },
            { name: 'DoorDash', cat: 'meals' },
            { name: 'Grubhub', cat: 'meals' },
            { name: 'Dell Technologies', cat: 'equipment' },
            { name: 'Apple', cat: 'equipment' },
            { name: 'Best Buy Business', cat: 'equipment' },
            { name: 'Google Ads', cat: 'marketing' },
            { name: 'Meta Ads', cat: 'marketing' },
            { name: 'Mailchimp', cat: 'marketing' },
            { name: 'Comcast Business', cat: 'utilities' },
            { name: 'Verizon Business', cat: 'utilities' },
            { name: 'FedEx', cat: 'shipping' },
            { name: 'UPS', cat: 'shipping' },
            { name: 'USPS', cat: 'shipping' },
            { name: 'Deloitte Consulting', cat: 'professional-services' },
            { name: 'Baker McKenzie LLP', cat: 'professional-services' },
        ];

        const amountRanges = {
            'office-supplies': [15, 250],
            'software': [10, 500],
            'travel': [80, 1200],
            'meals': [12, 85],
            'equipment': [100, 3000],
            'marketing': [50, 2000],
            'utilities': [60, 350],
            'professional-services': [200, 5000],
            'shipping': [8, 150],
        };

        // Generate 60 receipts over last 180 days
        for (let i = 0; i < 60; i++) {
            const v = vendors[Math.floor(Math.random() * vendors.length)];
            const range = amountRanges[v.cat];
            const amount = (Math.random() * (range[1] - range[0]) + range[0]).toFixed(2);
            state.receipts.push({
                id: uid(),
                date: daysAgo(Math.floor(Math.random() * 180)),
                vendor: v.name,
                category: v.cat,
                amount: parseFloat(amount),
                description: '',
                source: ['manual', 'upload', 'email'][Math.floor(Math.random() * 3)],
            });
        }

        // Generate 8 invoices
        const invoiceVendors = [
            { name: 'AWS', cat: 'software', desc: 'Cloud infrastructure' },
            { name: 'Deloitte Consulting', cat: 'professional-services', desc: 'Q4 Advisory Services' },
            { name: 'Google Ads', cat: 'marketing', desc: 'Ad campaign Jan-Feb' },
            { name: 'WeWork', cat: 'utilities', desc: 'Co-working space rent' },
            { name: 'Baker McKenzie LLP', cat: 'professional-services', desc: 'Legal retainer' },
            { name: 'Comcast Business', cat: 'utilities', desc: 'Internet & phone' },
            { name: 'Meta Ads', cat: 'marketing', desc: 'Social media campaign' },
            { name: 'Dell Technologies', cat: 'equipment', desc: 'Laptop fleet lease' },
        ];

        const statuses = ['paid', 'pending', 'pending', 'overdue', 'paid', 'paid', 'pending', 'overdue'];

        invoiceVendors.forEach((v, i) => {
            const range = amountRanges[v.cat];
            const amount = (Math.random() * (range[1] - range[0]) + range[0] + 500).toFixed(2);
            state.invoices.push({
                id: uid(),
                invoiceNumber: `INV-2026-${String(i + 1).padStart(3, '0')}`,
                date: daysAgo(Math.floor(Math.random() * 60) + 10),
                dueDate: daysAgo(-Math.floor(Math.random() * 30)),
                vendor: v.name,
                category: v.cat,
                amount: parseFloat(amount),
                description: v.desc,
                status: statuses[i],
                source: 'manual',
            });
        });

        saveState();
        refreshDashboard();
        toast('Sample data loaded — 60 receipts & 8 invoices');
    }

    // ── Init ───────────────────────────────────────────────
    updateStorageIndicator();
    refreshDashboard();

})();

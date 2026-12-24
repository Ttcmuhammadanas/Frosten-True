let allStores = [];

// Load data on page load
document.addEventListener('DOMContentLoaded', () => {
  fetchStores();
});

// ==========================================
// 1. MODAL HELPERS
// ==========================================
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('active');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('active');
}

function openprofile() {
  openModal('profileModal');
}

// ==========================================
// 2. ADMIN MANAGEMENT
// ==========================================
async function submitNewAdmin(e) {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn ? submitBtn.innerText : 'CREATE ADMIN';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerText = 'Creating...';
  }

  const payload = {
    name: document.getElementById('adminName').value,
    email: document.getElementById('adminEmail').value,
    password: document.getElementById('adminPassword').value,
    role: document.getElementById('adminRole').value
  };

  try {
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (res.ok) {
      alert(data.message || 'New admin added successfully!');
      document.getElementById('addAdminForm').reset();
      closeModal('addAdminModal');
    } else {
      alert(data.error || 'Failed to add admin');
    }
  } catch (err) {
    console.error('Add Admin Error:', err);
    alert('Network error while adding admin');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerText = originalText;
    }
  }
}

// ==========================================
// 3. FETCH & RENDER STORES
// ==========================================
async function fetchStores() {
  try {
    const res = await fetch('/api/stores');

    if (res.redirected) {
      window.location.href = res.url;
      return;
    }

    const data = await res.json();

    if (!res.ok || !Array.isArray(data)) {
      console.error('API Error:', data);
      alert(data.error || 'Google Sheet-ൽ നിന്ന് ഡാറ്റ ലോഡ് ചെയ്യാൻ സാധിച്ചില്ല. ടെർമിനൽ പരിശോധിക്കുക.');
      allStores = [];
      renderDashboard(allStores);
      return;
    }

    allStores = data;
    renderDashboard(allStores);
  } catch (err) {
    console.error('Fetch Error:', err);
    allStores = [];
    renderDashboard(allStores);
  }
}

function renderDashboard(stores) {
  const totalStores = stores.length;
  const totalPieces = stores.reduce((sum, s) => sum + (Number(s.pieces) || 0), 0);
  const totalBilled = stores.reduce((sum, s) => sum + (Number(s.totalPrice) || 0), 0);
  const totalPaid = stores.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);
  const totalPending = stores.reduce((sum, s) => sum + (Number(s.pendingAmount) || 0), 0);

  document.getElementById('kpiStores').innerText = totalStores;
  document.getElementById('kpiPieces').innerText = `${totalPieces} pcs`;
  document.getElementById('kpiTotal').innerText = `₹${totalBilled.toLocaleString('en-IN')}`;
  document.getElementById('kpiPaid').innerText = `₹${totalPaid.toLocaleString('en-IN')}`;
  document.getElementById('kpiPending').innerText = `₹${totalPending.toLocaleString('en-IN')}`;

  const grid = document.getElementById('storesGrid');
  if (stores.length === 0) {
    grid.innerHTML = `<p style="color:#64748b;">No stores found. Click "+ Add New Store" to begin.</p>`;
    return;
  }

  grid.innerHTML = stores.map(store => {
    const pendingAmt = Number(store.pendingAmount) || 0;
    const isCleared = pendingAmt <= 0;
    return `
      <div class="store-card">
        <div>
          <div class="store-header">
            <div>
              <div class="store-title">${store.name}</div>
              <div class="store-meta">Owner: ${store.owner} • ${store.location}</div>
            </div>
            <span class="badge ${isCleared ? 'badge-cleared' : 'badge-pending'}">
              ${isCleared ? 'Cleared' : 'Pending'}
            </span>
          </div>

          <!-- Separated 4-Way Breakdown -->
          <div class="metrics-box">
            <div class="metric-item">
              <span>Supplied Pieces</span>
              <strong>${Number(store.pieces) || 0} pcs</strong>
            </div>
            <div class="metric-item">
              <span>Total Price</span>
              <strong>₹${(Number(store.totalPrice) || 0).toLocaleString('en-IN')}</strong>
            </div>
            <div class="metric-item paid">
              <span>Paid Amount</span>
              <strong>₹${(Number(store.paidAmount) || 0).toLocaleString('en-IN')}</strong>
            </div>
            <div class="metric-item pending">
              <span>Pending Balance</span>
              <strong>₹${pendingAmt.toLocaleString('en-IN')}</strong>
            </div>
          </div>
        </div>

        <div class="card-actions" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <!-- Add Pieces (SUPPLY) -->
         
<button
  class="btn-sm"
  title="Add Pieces / Pending"
  aria-label="Add Pieces"
  onclick="openTransactionModal(${store.id}, 'SUPPLY')"
  style="display: inline-flex; align-items: center; justify-content: center; padding: 0.5rem;"
>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
              <line x1="12" y1="22.08" x2="12" y2="12"></line>
            </svg>
          </button>

          <!-- Record Paid (PAYMENT) -->
          <button
            class="btn-sm"
            title="Record Payment"
            aria-label="Record Payment"
            onclick="openTransactionModal(${store.id}, 'PAYMENT')"
            style="display: inline-flex; align-items: center; justify-content: center; padding: 0.5rem; color: #16a34a;"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="5" width="20" height="14" rx="2"></rect>
              <line x1="2" y1="10" x2="22" y2="10"></line>
            </svg>
          </button>

          <!-- View Statement -->
          <button
            class="btn-sm"
            title="View Statement"
            aria-label="View Statement"
            onclick="viewLedger(${store.id})"
            style="display: inline-flex; align-items: center; justify-content: center; padding: 0.5rem;"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
            </svg>
          </button>

          <!-- Delete -->
          <button
            class="btn-sm"
            title="Delete Store"
            aria-label="Delete Store"
            onclick="deleteStore(${store.id})"
            style="display: inline-flex; align-items: center; justify-content: center; padding: 0.5rem; color: #dc2626;"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
              <path d="M10 11v6"></path>
              <path d="M14 11v6"></path>
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
            </svg>
          </button>

          <!-- Send Statement via WhatsApp -->
          <button
            class="btn-whatsapp"
            title="Send Statement via WhatsApp"
            aria-label="Send Statement via WhatsApp"
            onclick="sendWhatsApp(${store.id})"
            style="display: inline-flex; align-items: center; justify-content: center; padding: 0.5rem; margin-left: auto;"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
            </svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// 4. Search Filter
function filterStores() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  const filtered = allStores.filter(s =>
    s.name.toLowerCase().includes(q) ||
    s.owner.toLowerCase().includes(q) ||
    s.location.toLowerCase().includes(q)
  );
  renderDashboard(filtered);
}

// ==========================================
// 5. STORE CRUD & TRANSACTIONS
// ==========================================
const addStoreForm = document.getElementById('addStoreForm');
if (addStoreForm) {
  addStoreForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.innerText : 'Save';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerText = 'Saving...';
    }

    try {
      const formData = new FormData(e.target);
      const payload = Object.fromEntries(formData.entries());

      const res = await fetch('/api/stores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      if (!res.ok) {
        alert(result.error || 'സ്റ്റോർ സേവ് ചെയ്യുന്നതിൽ പിശകുണ്ടായി!');
        return;
      }

      e.target.reset();
      closeModal('addStoreModal');
      await fetchStores();
    } catch (err) {
      console.error('Add Store Error:', err);
      alert('സെർവറുമായി ബന്ധപ്പെടാൻ സാധിച്ചില്ല.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerText = originalText;
      }
    }
  });
}

function openTransactionModal(storeId, type) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  // പഴയ വിവരങ്ങൾ ക്ലിയർ ചെയ്യുന്നു
  const form = document.getElementById('transactionForm');
  if (form) form.reset();

  document.getElementById('txStoreId').value = storeId;
  document.getElementById('txType').value = type;

  const modalTitle = document.getElementById('txModalTitle');
  if (modalTitle) {
    modalTitle.innerText =
      type === 'SUPPLY' ? `Add Supplied Pieces / Payment - ${store.name}` : `Record Payment - ${store.name}`;
  }

  // Supply-യും Payment-ഉം ഒരേ മോഡലിൽ കാണിക്കണോ അതോ വേറെ വേണോ എന്ന് തീരുമാനിക്കുക:
  const supplyFields = document.getElementById('supplyFields');
  const paymentFields = document.getElementById('paymentFields');
  const pendingToggleWrap = document.getElementById('pendingToggleWrap');

  if (type === 'SUPPLY') {
    // ഒരൊറ്റ പ്ലാറ്റ്‌ഫോമിൽ Supply-യും Payment-ഉം ഒരുമിച്ച് കാണിക്കുന്നു
    if (supplyFields) supplyFields.style.display = 'block';
    if (paymentFields) paymentFields.style.display = 'block';
    if (pendingToggleWrap) pendingToggleWrap.style.display = 'flex';

    // Settings-ൽ സേവ് ചെയ്ത Pack Price ഓട്ടോമാറ്റിക്കായി നൽകുന്നു
    const savedRate = localStorage.getItem('defaultPackPrice');
    if (savedRate) {
      document.getElementById('txRate').value = savedRate;
    }
  } else {
    // Payment ബട്ടൺ അമർത്തുമ്പോൾ Payment മാത്രം കാണിക്കുന്നു
    if (supplyFields) supplyFields.style.display = 'none';
    if (pendingToggleWrap) pendingToggleWrap.style.display = 'none';
    if (paymentFields) paymentFields.style.display = 'block';
  }

  // Pending toggle റീസെറ്റ് ചെയ്യുന്നു
  const toggle = document.getElementById('pendingOnlyToggle');
  if (toggle) toggle.checked = false;
  if (typeof togglePendingOnly === 'function') togglePendingOnly();

  openModal('transactionModal');
}
function togglePendingOnly() {
  const toggle = document.getElementById('pendingOnlyToggle');
  if (!toggle) return;

  const isPendingOnly = toggle.checked;
  const piecesGroup = document.getElementById('piecesGroup');
  const rateGroup = document.getElementById('rateGroup');
  const paymentFields = document.getElementById('paymentFields');
  const pandingFields = document.getElementById('pandingFields');

  const txPieces = document.getElementById('txPieces');
  const txRate = document.getElementById('txRate');
  const txPaidAmount = document.getElementById('txPaidAmount');
  const txpanding = document.getElementById('txpanding');

  if (isPendingOnly) {
    if (piecesGroup) piecesGroup.style.display = 'none';
    if (rateGroup) rateGroup.style.display = 'none';
    if (paymentFields) paymentFields.style.display = 'none';
    if (pandingFields) pandingFields.style.display = 'block';

    if (txPieces) txPieces.value = 0;
    if (txRate) txRate.value = 0;
    if (txPaidAmount) txPaidAmount.value = 0;
    if (txpanding && !txpanding.value) txpanding.value = 0;
  } else {
    if (piecesGroup) piecesGroup.style.display = 'block';
    if (rateGroup) rateGroup.style.display = 'block';
    if (pandingFields) pandingFields.style.display = 'none';

    // Payment-ഉം Supply-യും ഒന്നിച്ച് കാണിക്കുന്ന മോഡലിൽ മാത്രമാണെങ്കിൽ paymentFields കാണിക്കുക
    const txType = document.getElementById('txType')?.value;
    if (paymentFields && (txType === 'SUPPLY' || txType === 'PAYMENT' || txType === 'BOTH')) {
      paymentFields.style.display = 'block';
    }

    if (txpanding) txpanding.value = 0;
  }
}
const transactionForm = document.getElementById('transactionForm');
if (transactionForm) {
  transactionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.innerText : 'Submit';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerText = 'Updating...';
    }

    try {
      const storeId = document.getElementById('txStoreId').value;
      const type = document.getElementById('txType')?.value || 'BOTH'; // ആവശ്യമെങ്കിൽ ഉപയോഗിക്കാൻ
      const note = document.getElementById('txNote')?.value || '';

      // ഒരൊറ്റ പൊതുവായ endpoint
      const endpoint = `/api/stores/${storeId}/transaction`;

      // Supply-യും Payment-ഉം ഒരൊറ്റ payload-ൽ
      const payload = {
        type,
        pieces: Number(document.getElementById('txPieces')?.value) || 0,
        panding: Number(document.getElementById('txpanding')?.value) || 0,
        rate: Number(document.getElementById('txRate')?.value) || 0,
        amount: Number(document.getElementById('txPaidAmount')?.value) || 0,
        method: document.getElementById('txMethod')?.value || '',
        note
      };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      if (!res.ok) {
        alert(result.error || 'അപ്‌ഡേറ്റ് ചെയ്യുന്നതിൽ പിശകുണ്ടായി!');
        return;
      }

      e.target.reset();
      closeModal('transactionModal');
      await fetchStores();
    } catch (err) {
      console.error('Transaction Error:', err);
      alert('സെർവറുമായി ബന്ധപ്പെടാൻ സാധിച്ചില്ല.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerText = originalText;
      }
    }
  });
}
// ==========================================
// 6. VIEW FULL STORE LEDGER (Download PDF ബട്ടൺ സഹിതം)
// ==========================================
let currentLedgerStore = null;

function normalizeDateForCompare(dateStr) {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parts = str.split(/[\/\-]/);
  if (parts.length === 3 && parts[2].length === 4) {
    return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
  }
  return str;
}

function viewLedger(storeId) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  currentLedgerStore = store;
  document.getElementById('ledgerStoreTitle').innerText = `${store.name} - Account Statement`;

  document.getElementById('ledgerContent').innerHTML = `
    <!-- Top Bar: Summary & Download Arrow SVG Button -->
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
      <small id="ledgerFilteredSummary" style="color: var(--muted); font-weight: 600;">Showing: 0 records</small>
      <button
        class="btn-primary"
        style="padding: 0.5rem 1rem; font-size: 0.85rem; display: inline-flex; align-items: center; gap: 6px;"
        onclick="downloadStatementPDF(${store.id})"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3v12"></path>
          <path d="M7 10l5 5 5-5"></path>
          <path d="M5 21h14"></path>
        </svg>
      </button>
    </div>

    <!-- Search & Date Filter Bar -->
    <div class="toolbar" style="margin-bottom: 12px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
      <input
        type="text"
        id="ledgerSearch"
        placeholder="Search type, note, details..."
        onkeyup="applyLedgerFilters()"
        style="flex: 1; min-width: 160px; padding: 0.55rem; border: 1px solid var(--border); border-radius: 8px;"
      >
      <input
        type="date"
        id="ledgerDateFrom"
        onchange="applyLedgerFilters()"
        title="From Date"
        style="padding: 0.55rem; border: 1px solid var(--border); border-radius: 8px;"
      >
      <input
        type="date"
        id="ledgerDateTo"
        onchange="applyLedgerFilters()"
        title="To Date"
        style="padding: 0.55rem; border: 1px solid var(--border); border-radius: 8px;"
      >
      <button class="btn-sm" onclick="clearLedgerFilters()" style="padding: 0.55rem 0.85rem;">Clear</button>
    </div>

    <!-- Scrollable Statement Table -->
    <div class="table-scroll-box" style="max-height: 360px; overflow-y: auto; overflow-x: auto; border: 1px solid var(--border); border-radius: 8px;">
      <table class="ledger-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Details</th>
            <th>Amount</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody id="ledgerTableBody">
          <tr><td colspan="5" style="text-align:center;">Loading...</td></tr>
        </tbody>
      </table>
    </div>
  `;

  applyLedgerFilters();
  openModal('ledgerModal');
}

function applyLedgerFilters() {
  if (!currentLedgerStore) return;

  const ledgerList = Array.isArray(currentLedgerStore.ledger) ? currentLedgerStore.ledger : [];
  const search = (document.getElementById('ledgerSearch')?.value || '').toLowerCase();
  const fromDate = document.getElementById('ledgerDateFrom')?.value || '';
  const toDate = document.getElementById('ledgerDateTo')?.value || '';

  const filtered = ledgerList.filter(item => {
    const pieces = Number(item.pieces) || 0;
    const rawType = String(item.type || '').trim().toUpperCase();

    const isPayment = rawType === 'PAYMENT';
    const isOldPending = rawType === 'OLD PENDING';
    const isPending = !isOldPending && (rawType === 'PENDING' || (!isPayment && pieces === 0));

    const typeLabel = isPayment ? 'payment' : (isOldPending ? 'old pending' : (isPending ? 'pending' : 'supply'));
    const detailsText = isPayment
      ? (item.method || '')
      : (isOldPending ? 'old pending balance' : (isPending ? 'pending balance' : `${pieces} pcs @ ${item.rate}`));
    const noteText = String(item.note || '').toLowerCase();

    const matchesSearch = !search ||
      typeLabel.includes(search) ||
      detailsText.toLowerCase().includes(search) ||
      noteText.includes(search);

    const itemDate = normalizeDateForCompare(item.date);
    const matchesFrom = !fromDate || (itemDate && itemDate >= fromDate);
    const matchesTo = !toDate || (itemDate && itemDate <= toDate);

    return matchesSearch && matchesFrom && matchesTo;
  });

  const tbody = document.getElementById('ledgerTableBody');
  const summary = document.getElementById('ledgerFilteredSummary');

  const totalFiltered = filtered.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  if (summary) {
    summary.innerText = `Showing: ${filtered.length} records | Total: ₹${totalFiltered.toLocaleString('en-IN')}`;
  }

  if (!tbody) return;
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No matching transactions found</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(item => {
    const pieces = Number(item.pieces) || 0;
    const rawType = String(item.type || '').trim().toUpperCase();

    const isPayment = rawType === 'PAYMENT';
    const isOldPending = rawType === 'OLD PENDING';
    const isPending = !isOldPending && (rawType === 'PENDING' || (!isPayment && pieces === 0));

    let typeLabel = 'SUPPLY';
    let typeColor = '#2563eb'; // Blue

    if (isPayment) {
      typeLabel = 'PAYMENT';
      typeColor = '#16a34a'; // Green
    } else if (isOldPending) {
      typeLabel = 'OLD PENDING';
      typeColor = '#dc2626'; // Red
    } else if (isPending) {
      typeLabel = 'PENDING';
      typeColor = '#d97706'; // Orange
    }

    let detailsText = '';
    if (isPayment) {
      detailsText = item.method || 'Payment';
    } else if (isOldPending) {
      detailsText = 'Old Pending Balance';
    } else if (isPending) {
      detailsText = 'Pending Balance';
    } else {
      detailsText = `${pieces} pcs @ ₹${item.rate}`;
    }

    return `
      <tr>
        <td>${item.date}</td>
        <td><strong style="color: ${typeColor};">${typeLabel}</strong></td>
        <td>${detailsText}</td>
        <td>₹${(Number(item.amount) || 0).toLocaleString('en-IN')}</td>
        <td>${item.note || ''}</td>
      </tr>
    `;
  }).join('');
}

function clearLedgerFilters() {
  document.getElementById('ledgerSearch').value = '';
  document.getElementById('ledgerDateFrom').value = '';
  document.getElementById('ledgerDateTo').value = '';
  applyLedgerFilters();
}

// ==========================================
// 7. FILTER ACTIVE LEDGER
// ==========================================
function getActiveLedger(ledgerList) {
  if (!Array.isArray(ledgerList) || ledgerList.length === 0) return [];

  const chronological = [...ledgerList].reverse();
  let runningBalance = 0;
  let lastClearedIndex = -1;

  chronological.forEach((item, index) => {
    const amt = Number(item.amount) || 0;
    const rawType = String(item.type || '').trim().toUpperCase();

    if (rawType === 'SUPPLY' || rawType === 'PENDING' || rawType === 'OLD PENDING') {
      runningBalance += amt;
    } else if (rawType === 'PAYMENT') {
      runningBalance -= amt;
    }

    if (runningBalance <= 0) {
      runningBalance = 0;
      lastClearedIndex = index;
    }
  });

  const activeEntries = chronological.slice(lastClearedIndex + 1);
  return activeEntries.reverse();
}

// ==========================================
// 8. DOWNLOAD PDF STATEMENT (Statement Modal-ൽ നിന്ന്)
// ==========================================
function loadLogoImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function downloadStatementPDF(storeId) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const dateStr = new Date().toLocaleDateString('en-IN');

  // --- PDF HEADER ---
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 35, 'F');

  const logoImg = await loadLogoImage('/images/logo.png');

  if (logoImg) {
    doc.addImage(logoImg, 'PNG', 14, 7, 75, 21);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('BILLING STATEMENT', 100, 20);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Date: ${dateStr}`, 100, 26);
  } else {
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('BILLING STATEMENT', 14, 18);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Date: ${dateStr}`, 14, 26);
  }

  // --- STORE DETAILS ---
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(store.name.toUpperCase(), 14, 48);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Owner: ${store.owner}`, 14, 55);
  doc.text(`Location: ${store.location || 'Kerala'}`, 14, 61);
  doc.text(`Phone: +${store.phone}`, 14, 67);

  // --- ACCOUNT SUMMARY BOX ---
  const pieces = Number(store.pieces) || 0;
  const totalPrice = Number(store.totalPrice) || 0;
  const paidAmount = Number(store.paidAmount) || 0;
  const pendingAmount = Number(store.pendingAmount) || 0;

  doc.autoTable({
    startY: 75,
    head: [['Supplied Pieces', 'Total Billed', 'Paid Amount', 'Pending Balance']],
    body: [[
      `${pieces} pcs`,
      `Rs. ${totalPrice.toLocaleString('en-IN')}`,
      `Rs. ${paidAmount.toLocaleString('en-IN')}`,
      `Rs. ${pendingAmount.toLocaleString('en-IN')}`
    ]],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 10, cellPadding: 4 }
  });

  // --- TRANSACTION LEDGER TABLE ---
  const rawLedger = Array.isArray(store.ledger) ? store.ledger : [];
  const ledgerList = getActiveLedger(rawLedger);

  if (ledgerList.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Recent Transaction History (Since Last Clearance):', 14, doc.lastAutoTable.finalY + 12);

    const tableRows = ledgerList.map(item => {
      const itemPieces = Number(item.pieces) || 0;
      const rawType = String(item.type || '').trim().toUpperCase();
      const noteText = String(item.note || '').toLowerCase();

      const isPayment = rawType === 'PAYMENT';
      const isOldPending = rawType === 'OLD PENDING' || rawType === 'OLD_PENDING' || noteText.includes('old pending');
      const isPending = !isOldPending && (rawType === 'PENDING' || (!isPayment && itemPieces === 0));

      const typeLabel = isPayment
        ? 'PAYMENT'
        : (isOldPending ? 'OLD PENDING' : (isPending ? 'PENDING' : 'SUPPLY'));

      const detailsText = isPayment
        ? (item.method || 'Payment')
        : (isOldPending ? 'Old Pending Balance' : (isPending ? 'Pending Balance' : `${itemPieces} pcs @ Rs.${item.rate}`));

      return [
        item.date || '',
        typeLabel,
        detailsText,
        `Rs. ${(Number(item.amount) || 0).toLocaleString('en-IN')}`,
        item.note || '-'
      ];
    });

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 16,
      head: [['Date', 'Type', 'Details', 'Amount', 'Note']],
      body: tableRows,
      theme: 'striped',
      headStyles: { fillColor: [71, 85, 105] },
      styles: { fontSize: 9 },
      didParseCell: function (data) {
        if (data.section === 'body' && data.column.index === 1) {
          const val = String(data.cell.raw || '').trim().toUpperCase();
          data.cell.styles.fontStyle = 'bold';
          if (val === 'PAYMENT') {
            data.cell.styles.textColor = [22, 163, 74];   // പച്ച
          } else if (val === 'OLD PENDING') {
            data.cell.styles.textColor = [220, 38, 38];   // ചുവപ്പ്
          } else if (val === 'PENDING') {
            data.cell.styles.textColor = [217, 119, 6];   // ഓറഞ്ച്
          } else if (val === 'SUPPLY') {
            data.cell.styles.textColor = [37, 99, 235];   // നീല
          }
        }
      }
    });
  } else if (pendingAmount === 0) {
    doc.setFontSize(11);
    doc.setTextColor(22, 163, 74);
    doc.setFont('helvetica', 'bold');
    doc.text('Account Status: All previous dues are cleared. Pending Balance: Rs. 0', 14, doc.lastAutoTable.finalY + 14);
  }

  // --- FOOTER ---
  const finalY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 100) + 15;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('Thank you for your business!', 14, finalY);

  const fileName = `${store.name.replace(/\s+/g, '_')}_Statement_${dateStr.replace(/\//g, '-')}.pdf`;
  doc.save(fileName);
}

function pendingAmountChange(storeid) {
  const store = allStores.find(s => Number(s.id) === Number(storeid));
  if (!store) return;
}
// ==========================================
// 9. WHATSAPP MODAL OPEN (Date Select ചെയ്യാൻ)
// ==========================================
function sendWhatsApp(storeId) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) {
    alert('സ്റ്റോർ കണ്ടെത്താനായില്ല!');
    return;
  }

  // ഇന്നത്തെ തീയതി YYYY-MM-DD ഫോർമാറ്റിൽ ഉണ്ടാക്കുന്നു
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  document.getElementById('waStoreId').value = storeId;
  document.getElementById('waTargetDate').value = todayStr; // ഡിഫോൾട്ട് ആയി ഇന്ന്
  openModal('waDateModal');
}

// ==========================================
// 9.5. CONFIRM & SEND WHATSAPP (സെലക്ട് ചെയ്ത തീയതി വെച്ച്)
// ==========================================
function confirmSendWhatsApp() {
  const storeId = document.getElementById('waStoreId').value;
  const selectedDate = document.getElementById('waTargetDate').value; // ഉദാ: "2026-12-22"

  if (!selectedDate) {
    alert('ദയവായി ഒരു തീയതി തിരഞ്ഞെടുക്കുക!');
    return;
  }

  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) {
    alert('സ്റ്റോർ കണ്ടെത്താനായില്ല!');
    return;
  }

  const pendingAmount = Number(store.pendingAmount) || 0;
  const rawLedger = Array.isArray(store.ledger) ? store.ledger : [];

  // ഫോൺ നമ്പർ ശരിയാക്കുന്നു
  let cleanPhone = String(store.phone || '').replace(/\D/g, '');
  if (cleanPhone.length === 11 && cleanPhone.startsWith('0')) {
    cleanPhone = cleanPhone.slice(1);
  }
  if (cleanPhone.length === 10) {
    cleanPhone = '91' + cleanPhone;
  }
  if (!cleanPhone) {
    alert('ഈ സ്റ്റോറിന്റെ ഫോൺ നമ്പർ നൽകിയിട്ടില്ല!');
    return;
  }

  // സെലക്ട് ചെയ്ത തീയതി (YYYY-MM-DD)
  const [selYear, selMonth, selDay] = selectedDate.split('-').map(Number);

  // മെസ്സേജിൽ കാണിക്കാനുള്ള ഭംഗിയുള്ള തീയതി (ഉദാ: 22-12-2026)
  const displayDate = `${String(selDay).padStart(2, '0')}-${String(selMonth).padStart(2, '0')}-${selYear}`;

  // ഇന്നത്തേത് ആണെങ്കിൽ "Today's", അല്ലെങ്കിൽ ആ തീയതി കാണിക്കുന്നു
  const now = new Date();
  const isToday = selYear === now.getFullYear() &&
                  selMonth === (now.getMonth() + 1) &&
                  selDay === now.getDate();
  const dateLabel = isToday ? "Today's" : `${displayDate}`;

  // ലെഡ്ജറിലെ തീയതി സെലക്ട് ചെയ്ത തീയതിയുമായി ഒത്തുനോക്കുന്നു
  const isEntryMatchingDate = (dateVal) => {
    if (!dateVal) return false;
    const rawDate = String(dateVal).trim();

    // 1. YYYY-MM-DD ഫോർമാറ്റ്
    if (rawDate.startsWith(selectedDate)) {
      return true;
    }

    // 2. DD/MM/YYYY അല്ലെങ്കിൽ DD-MM-YYYY ഫോർമാറ്റ്
    const dmyMatch = rawDate.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) {
      return Number(dmyMatch[1]) === selDay &&
             Number(dmyMatch[2]) === selMonth &&
             Number(dmyMatch[3]) === selYear;
    }

    // 3. മറ്റ് തീയതി ഫോർമാറ്റുകൾ
    const parsed = new Date(rawDate);
    if (!isNaN(parsed.getTime())) {
      return parsed.getDate() === selDay &&
             (parsed.getMonth() + 1) === selMonth &&
             parsed.getFullYear() === selYear;
    }
    return false;
  };

  // ആ തീയതിയിലെ ആകെ സപ്ലൈ പീസുകൾ
  const dayPieces = rawLedger.reduce((sum, item) => {
    const type = String(item.type || '').trim().toUpperCase();
    if (type === 'SUPPLY' && isEntryMatchingDate(item.date)) {
      return sum + (Number(item.pieces) || 0);
    }
    return sum;
  }, 0);

  // ആ തീയതിയിൽ അടച്ച ആകെ ക്യാഷ്
  const dayPaid = rawLedger.reduce((sum, item) => {
    const type = String(item.type || '').trim().toUpperCase();
    if (type === 'PAYMENT' && isEntryMatchingDate(item.date)) {
      return sum + (Number(item.amount) || 0);
    }
    return sum;
  }, 0);

  // വാട്സ്ആപ്പ് മെസ്സേജ് തയ്യാറാക്കുന്നു
  const ownerName = String(store.owner || '').trim();
  const storeName = String(store.name || '').trim();
  const statementLink = `${window.location.origin}/statement/${store.id}`;
  const shortMsg = `Hello *${ownerName}*,\nHere is the billing statement for *${storeName}*:\n\n• Date: *${displayDate}*\n• ${dateLabel} Supply Pieces: *${dayPieces}*\n• ${dateLabel} Paid Cash: *₹${dayPaid.toLocaleString('en-IN')}*\n• Pending Balance: *₹${pendingAmount.toLocaleString('en-IN')}*\n\n• View Full History & PDF:\n${statementLink}`;


  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(shortMsg)}`;

  closeModal('waDateModal');

  // Popup blocker ഒഴിവാക്കി വാട്സ്ആപ്പ് തുറക്കുന്നു
  const link = document.createElement('a');
  link.href = whatsappUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ==========================================
// 10. EDIT & DELETE STORE
// ==========================================
function updateStore(storeId) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  document.getElementById('editStoreId').value = store.id;
  document.getElementById('editStoreName').value = store.name || '';
  document.getElementById('editStoreOwner').value = store.owner || '';
  document.getElementById('editStoreLocation').value = store.location || '';
  document.getElementById('editStorePhone').value = store.phone || '';

  openModal('editStoreModal');
}

const editStoreForm = document.getElementById('editStoreForm');
if (editStoreForm) {
  editStoreForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn ? submitBtn.innerText : 'Update Store';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerText = 'Updating...';
    }

    const storeId = document.getElementById('editStoreId').value;
    const payload = {
      name: document.getElementById('editStoreName').value,
      owner: document.getElementById('editStoreOwner').value,
      location: document.getElementById('editStoreLocation').value,
      phone: document.getElementById('editStorePhone').value
    };

    try {
      const res = await fetch(`/api/stores/${storeId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      if (!res.ok) {
        alert(result.error || 'സ്റ്റോർ വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്യാൻ സാധിച്ചില്ല!');
        return;
      }

      closeModal('editStoreModal');
      await fetchStores();
    } catch (err) {
      console.error('Update Store Error:', err);
      alert('സെർവറുമായി ബന്ധപ്പെടാൻ സാധിച്ചില്ല.');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerText = originalText;
      }
    }
  });
}

async function deleteStore(storeId) {
  if (!confirm('Are you sure you want to delete this store?')) return;
  try {
    const res = await fetch(`/api/stores/${storeId}`, { method: 'DELETE' });
    if (!res.ok) {
      const result = await res.json();
      alert(result.error || 'ഡിലീറ്റ് ചെയ്യാൻ സാധിച്ചില്ല!');
      return;
    }
    await fetchStores();
  } catch (err) {
    console.error('Delete Error:', err);
  }
}

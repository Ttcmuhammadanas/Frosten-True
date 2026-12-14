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

        <div class="card-actions">
          <button class="btn-sm" onclick="openTransactionModal(${store.id}, 'SUPPLY')">+ Add Pieces</button>
          <button class="btn-sm" onclick="openTransactionModal(${store.id}, 'PAYMENT')">+ Record Paid</button>
          <button class="btn-sm" onclick="viewLedger(${store.id})">View Statement</button>
          <button class="btn-sm" style="color:#dc2626;" onclick="deleteStore(${store.id})">Delete</button>
          <button class="btn-whatsapp" href="tel:${store.whatsappNumber}" onclick="sendWhatsApp(${store.id})">
            Send Statement via WhatsApp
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
document.getElementById('addStoreForm').addEventListener('submit', async (e) => {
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

function openTransactionModal(storeId, type) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  document.getElementById('txStoreId').value = storeId;
  document.getElementById('txType').value = type;
  document.getElementById('txModalTitle').innerText =
    type === 'SUPPLY' ? `Add Supplied Pieces - ${store.name}` : `Record Payment - ${store.name}`;

  document.getElementById('supplyFields').style.display = type === 'SUPPLY' ? 'block' : 'none';
  document.getElementById('paymentFields').style.display = type === 'PAYMENT' ? 'block' : 'none';

  openModal('transactionModal');
}

document.getElementById('transactionForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn ? submitBtn.innerText : 'Submit';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerText = 'Updating...';
  }

  try {
    const storeId = document.getElementById('txStoreId').value;
    const type = document.getElementById('txType').value;
    const note = document.getElementById('txNote').value;

    const endpoint = type === 'SUPPLY'
      ? `/api/stores/${storeId}/supply`
      : `/api/stores/${storeId}/payment`;

    const payload = type === 'SUPPLY'
      ? { pieces: document.getElementById('txPieces').value, rate: document.getElementById('txRate').value, note }
      : { amount: document.getElementById('txPaidAmount').value, method: document.getElementById('txMethod').value, note };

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

// 6. View Full Store Ledger (വെബ്സൈറ്റിൽ മുഴുവൻ ഹിസ്റ്ററിയും കാണാൻ)
function viewLedger(storeId) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  document.getElementById('ledgerStoreTitle').innerText = `${store.name} - Account Statement`;
  const ledgerList = Array.isArray(store.ledger) ? store.ledger : [];

  const rows = ledgerList.map(item => `
    <tr>
      <td>${item.date}</td>
      <td><strong>${item.type}</strong></td>
      <td>${item.type === 'SUPPLY' ? `${item.pieces} pcs @ ₹${item.rate}` : item.method}</td>
      <td>₹${(Number(item.amount) || 0).toLocaleString('en-IN')}</td>
      <td>${item.note || ''}</td>
    </tr>
  `).join('');

  document.getElementById('ledgerContent').innerHTML = `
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
      <tbody>${rows || '<tr><td colspan="5" style="text-align:center;">No transactions yet</td></tr>'}</tbody>
    </table>
  `;
  openModal('ledgerModal');
}

// ==========================================
// 7. FILTER ACTIVE LEDGER (Cleared ആയതിനു ശേഷമുള്ളവ മാത്രം എടുക്കാൻ)
// ==========================================
function getActiveLedger(ledgerList) {
  if (!Array.isArray(ledgerList) || ledgerList.length === 0) return [];

  // പഴയതിൽ നിന്ന് പുതിയതിലേക്ക് (Chronological order) പരിശോധിക്കുന്നു
  const chronological = [...ledgerList].reverse();
  let runningBalance = 0;
  let lastClearedIndex = -1;

  chronological.forEach((item, index) => {
    const amt = Number(item.amount) || 0;
    if (item.type === 'SUPPLY') {
      runningBalance += amt;
    } else if (item.type === 'PAYMENT') {
      runningBalance -= amt;
    }

    // ബാലൻസ് 0 അല്ലെങ്കിൽ അതിൽ താഴെ എത്തിയ അവസാന പോയിന്റ് അടയാളപ്പെടുത്തുന്നു
    if (runningBalance <= 0) {
      runningBalance = 0;
      lastClearedIndex = index;
    }
  });

  // അവസാനമായി Cleared ആയതിനു ശേഷമുള്ള പുതിയ എൻട്രികൾ മാത്രം തിരികെ നൽകുന്നു
  const activeEntries = chronological.slice(lastClearedIndex + 1);
  return activeEntries.reverse(); // വീണ്ടും ഏറ്റവും പുതിയത് മുകളിൽ വരുന്ന രീതിയിലാക്കുന്നു
}

// ==========================================
// 8. GENERATE PDF STATEMENT & WHATSAPP SHARE
// ==========================================

// ഇമേജ് URL-നെ jsPDF-ന് ഉപയോഗിക്കാവുന്ന രീതിയിൽ ലോഡ് ചെയ്യാൻ
function loadLogoImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null); // ലോഗോ കിട്ടിയില്ലെങ്കിലും PDF മുടങ്ങാതിരിക്കാൻ
    img.src = url;
  });
}


async function sendWhatsApp(storeId) {
  const store = allStores.find(s => Number(s.id) === Number(storeId));
  if (!store) return;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const dateStr = new Date().toLocaleDateString('en-IN');

  // --- PDF HEADER ---
  // --- PDF HEADER ---
  doc.setFillColor(15, 23, 42); // Dark Executive Header
  doc.rect(0, 0, 210, 35, 'F');

  // ലോഗോ ലോഡ് ചെയ്ത് വലതുവശത്തോ ഇടതുവശത്തോ ചേർക്കുന്നു
  const logoImg = await loadLogoImage('/images/logo.png');
  
  if (logoImg) {
    // ഇടതുവശത്ത് ലോഗോയും അതിനടുത്ത് എഴുത്തും വരുന്ന രീതിയിൽ:
    doc.addImage(logoImg, 'PNG', 14, 7, 75, 21); // (image, format, x, y, width, height)

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('BILLING STATEMENT', 100, 20);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Date: ${dateStr}`, 100 , 24);
  } else {
    // ലോഗോ ലോഡ് ആയില്ലെങ്കിൽ പഴയതുപോലെ ടെക്സ്റ്റ് മാത്രം കാണിക്കും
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

  // --- TRANSACTION LEDGER TABLE (Cleared ആയതിനു ശേഷമുള്ളവ മാത്രം) ---
  const rawLedger = Array.isArray(store.ledger) ? store.ledger : [];
  const ledgerList = getActiveLedger(rawLedger);

  if (ledgerList.length > 0) {
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Recent Transaction History (Since Last Clearance):', 14, doc.lastAutoTable.finalY + 12);

    const tableRows = ledgerList.map(item => [
      item.date,
      item.type,
      item.type === 'SUPPLY' ? `${item.pieces} pcs @ Rs.${item.rate}` : (item.method || 'Payment'),
      `Rs. ${(Number(item.amount) || 0).toLocaleString('en-IN')}`,
      item.note || '-'
    ]);

    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 16,
      head: [['Date', 'Type', 'Details', 'Amount', 'Note']],
      body: tableRows,
      theme: 'striped',
      headStyles: { fillColor: [71, 85, 105] },
      styles: { fontSize: 9 }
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

  // 1. PDF ഫയൽ നേരിട്ട് ഡൗൺലോഡ് ചെയ്യുന്നു
  doc.save(fileName);

  // 2. ഫോൺ നമ്പർ ശരിയാക്കുന്നു (10 അക്കമാണെങ്കിൽ മുന്നിൽ 91 ചേർക്കുന്നു)
  let cleanPhone = String(store.phone || '').replace(/\D/g, '');
  if (cleanPhone.length === 10) {
    cleanPhone = '91' + cleanPhone;
  }

  // 3. യാതൊരു ഷെയർ മെനുവോ കൺഫർമേഷനോ ഇല്ലാതെ നേരെ ആ നമ്പറിലേക്ക് വാട്സാപ്പ് തുറക്കുന്നു
 const statementLink = `${window.location.origin}/statement/${store.id}`;
  const shortMsg = `Hello ${store.owner},\nHere is the live billing statement for *${store.name}*:\n\n• Pending Balance: *₹${pendingAmount.toLocaleString('en-IN')}*\n• View Full History & PDF: ${statementLink}`;
  
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(shortMsg)}`;
  window.location.href = whatsappUrl;
}
// ==========================================
// 9. DELETE STORE
// ==========================================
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
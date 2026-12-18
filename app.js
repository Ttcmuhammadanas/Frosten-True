const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
require('dotenv').config();

const express = require('express');
const cookieSession = require('cookie-session');
const path = require('path');
const { google } = require('googleapis');

const app = express();

const PORT = process.env.PORT || 3000;
const SPREADSHEET_ID = process.env.SPREADSHEET_ID;
const SHEET_NAME = 'stores';
const USERS_SHEET_NAME = 'users';

// Middleware
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.set('trust proxy', 1);
app.use(cookieSession({
  name: 'execbill_session',
  keys: [process.env.SESSION_SECRET || 'exec-billing-secret-key-2026'],
  maxAge: 24 * 60 * 60 * 1000
}));

// --- GOOGLE SHEETS API AUTHENTICATION ---
const auth = new google.auth.GoogleAuth({
  credentials: {
    client_email: process.env.GOOGLE_CLIENT_EMAIL,
    private_key: process.env.GOOGLE_PRIVATE_KEY ? 
    process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
  },
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

const sheets = google.sheets({ version: 'v4', auth });

// ==========================================
// 0. PWA MANIFESTS & SERVICE WORKER
// ==========================================
app.get('/manifest-admin.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.send({
    name: "ExpetBill Admin",
    short_name: "ExpetAdmin",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0f172a",
    theme_color: "#0f172a",
    icons: [
      { src: "/images/logo.png", sizes: "192x192", type: "image/png" },
      { src: "/images/logo.png", sizes: "512x512", type: "image/png" }
    ]
  });
});

app.get('/manifest-store.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.send({
    name: "ExpetBill Store Portal",
    short_name: "My Statement",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    icons: [
      { src: "/images/logo.png", sizes: "192x192", type: "image/png" },
      { src: "/images/logo.png", sizes: "512x512", type: "image/png" }
    ]
  });
});

app.get('/sw.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript');
  res.send(`
    self.addEventListener('install', (e) => self.skipWaiting());
    self.addEventListener('fetch', (e) => e.respondWith(fetch(e.request)));
  `);
});

// ==========================================
// 1. USERS / ADMIN HELPER FUNCTIONS
// ==========================================
async function ensureUsersSheet() {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${USERS_SHEET_NAME}!A1:E2`,
  });

  if (!res.data.values || res.data.values.length === 0) {
    const defaultEmail = process.env.ADMIN_EMAIL || 'admin@execbill.in';
    const defaultPass = process.env.ADMIN_PASSWORD || 'admin123';

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${USERS_SHEET_NAME}!A1:E2`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [
          ['id', 'name', 'email', 'password', 'role'],
          [Date.now(), 'Executive Admin', defaultEmail, defaultPass, 'Super Admin']
        ],
      },
    });
  }
}

async function getAllUsers() {
  await ensureUsersSheet();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${USERS_SHEET_NAME}!A2:E`,
  });

  const rows = res.data.values || [];
  return rows
    .filter(row => row[2])
    .map((row, index) => ({
      rowNumber: index + 2,
      id: Number(row[0]) || index + 1,
      name: row[1] || 'Admin',
      email: row[2].trim().toLowerCase(),
      password: row[3] || '',
      role: row[4] || 'Admin',
    }));
}

// ==========================================
// 2. STORES HELPER FUNCTIONS
// ==========================================
async function ensureHeaderRow() {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A1:J1`,
  });
  if (!res.data.values || res.data.values.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A1:J1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [['id', 'name', 'owner', 'phone', 'location', 'pieces', 'totalPrice', 'paidAmount', 'ledger', 'status']],
      },
    });
  }
}

async function getAllStores() {
  await ensureHeaderRow();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A2:J`,
  });

  const rows = res.data.values || [];
  return rows
    .filter(row => row[0])
    .map((row, index) => {
      let parsedLedger = [];
      try {
        parsedLedger = row[8] ? JSON.parse(row[8]) : [];
      } catch (e) {
        parsedLedger = [];
      }
      return {
        rowNumber: index + 2,
        id: Number(row[0]),
        name: row[1] || '',
        owner: row[2] || '',
        phone: row[3] || '',
        location: row[4] || '',
        pieces: Number(row[5]) || 0,
        totalPrice: Number(row[6]) || 0,
        paidAmount: Number(row[7]) || 0,
        ledger: parsedLedger,
        status: (row[9] || 'ACTIVE').trim().toUpperCase(),
      };
    })
    .reverse();
}

// Losses tab-il ninnu ella rows-um edukkan
async function getAllLosses() {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: 'Losses!A2:D', // A: ID, B: Date, C: Loss Amount, D: Loss Reason
  });

  const rows = res.data.values || [];
  return rows
    .filter(row => row[0])
    .map((row, index) => ({
      rowNumber: index + 2,
      id: row[0] || '',
      date: row[1] || '',
      lossAmount: Number(row[2]) || 0,
      lossReason: row[3] || '',
    }))
    .reverse(); // Puthiya loss mukalil kaanikkan
}

// Auth Middleware
function requireAuth(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  if (req.path.startsWith('/api/')) {
    return res.status(401).json({ error: 'Unauthorized. Please login again.' });
  }
  res.redirect('/login');
}

// ==========================================
// 3. AUTH & PAGE ROUTES
// ==========================================
app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.redirect('/login');
});

app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('login', { error: null });
});

app.get('/settings', requireAuth, (req, res) => {
  res.render('settings', { user: req.session.user });
});

app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const users = await getAllUsers();
    const matchedUser = users.find(
      u => u.email === email.trim().toLowerCase() && u.password === password
    );

    if (matchedUser) {
      req.session.user = {
        id: matchedUser.id,
        name: matchedUser.name,
        email: matchedUser.email,
        role: matchedUser.role
      };
      return res.redirect('/dashboard');
    }
    res.render('login', { error: 'Invalid Email or Password!' });
  } catch (error) {
    console.error('Login error:', error.message);
    res.render('login', { error: 'Database connection error. Try again.' });
  }
});

app.get('/logout', (req, res) => {
  req.session = null;
  res.redirect('/login');
});

app.get('/statement/:id', async (req, res) => {
  try {
    const targetId = String(req.params.id).trim();
    const stores = await getAllStores();
    const store = stores.find(s => String(s.id).trim() === targetId && s.status !== 'DELETED');

    if (!store) {
      return res.status(404).send('<h2 style="text-align:center;margin-top:50px;">Store Statement Not Found!</h2>');
    }

    const pendingAmount = Math.max(0, store.totalPrice - store.paidAmount);
    
    res.render('store-statement', { 
      store: { ...store, pendingAmount },
      upiId: process.env.UPI_ID || 'yourname@upi',
      upiName: process.env.UPI_NAME || 'ExecBill Enterprise'
    });
  } catch (error) {
    console.error('Customer statement error:', error.message);
    res.status(500).send('Unable to load statement right now.');
  }
});

app.get('/dashboard', requireAuth, (req, res) => {
  res.render('dashboard', { user: req.session.user });
});

// --- ADD NEW ADMIN ---
app.post('/api/users', requireAuth, async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    const users = await getAllUsers();
    const exists = users.some(u => u.email === email.trim().toLowerCase());
    if (exists) {
      return res.status(400).json({ error: 'This email is already registered!' });
    }

    const newAdmin = [
      Date.now(),
      name.trim(),
      email.trim().toLowerCase(),
      password,
      role || 'Admin'
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${USERS_SHEET_NAME}!A:E`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [newAdmin] },
    });

    res.status(201).json({ success: true, message: 'New admin added successfully!' });
  } catch (error) {
    console.error('Error adding admin:', error.message);
    res.status(500).json({ error: 'Failed to add new admin' });
  }
});

// --- CHANGE PASSWORD ---
app.post('/change-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (newPassword !== confirmPassword) {
      return res.send('<script>alert("New passwords do not match!"); window.location.href="/dashboard";</script>');
    }

    const users = await getAllUsers();
    const currentUser = users.find(u => u.email === req.session.user.email);

    if (!currentUser) {
      return res.send('<script>alert("User not found!"); window.location.href="/dashboard";</script>');
    }

    if (currentUser.password !== currentPassword) {
      return res.send('<script>alert("Current password is incorrect!"); window.location.href="/dashboard";</script>');
    }

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${USERS_SHEET_NAME}!D${currentUser.rowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[newPassword]],
      },
    });

    res.send('<script>alert("Password updated successfully!"); window.location.href="/dashboard";</script>');
  } catch (error) {
    console.error('Change password error:', error.message);
    res.send('<script>alert("Error updating password!"); window.location.href="/dashboard";</script>');
  }
});

// ==========================================
// 4. STORES REST API ROUTES
// ==========================================

// 1. GET STORES
app.get('/api/stores', requireAuth, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const includeDeleted = req.query.includeDeleted === 'true';
    const stores = await getAllStores();
    
    const filteredStores = includeDeleted 
      ? stores 
      : stores.filter(s => String(s.status || '').trim().toUpperCase() !== 'DELETED');

    const enrichedStores = filteredStores.map(s => ({
      ...s,
      pendingAmount: Math.max(0, s.totalPrice - s.paidAmount ),
    }));
    res.json(enrichedStores);
  } catch (error) {
    console.error('Error fetching stores:', error.message);
    res.status(500).json({ error: error.message || 'Failed to load stores from Google Sheet' });
  }
});

// 2. ADD NEW STORE
app.post('/api/stores', requireAuth, async (req, res) => {
  try {
    await ensureHeaderRow();
    const { name, owner, phone, location, initialPieces, ratePerPiece, initialPaid } = req.body;

    const pieces = Number(initialPieces) || 0;
    const rate = Number(ratePerPiece) || 0;
    const totalPrice = pieces * rate;
    const paidAmount = Number(initialPaid) || 0;

    const ledger = [];
    const today = new Date().toISOString().split('T')[0];

    if (pieces > 0) {
      ledger.push({
        id: Date.now(),
        date: today,
        type: 'SUPPLY',
        pieces,
        rate,
        amount: totalPrice,
        note: 'Opening Stock',
      });
    }
    if (paidAmount > 0) {
      ledger.push({
        id: Date.now() + 1,
        date: today,
        type: 'PAYMENT',
        method: 'Cash / UPI',
        amount: paidAmount,
        note: 'Initial Advance',
      });
    }

    const newStore = {
      id: Date.now(),
      name,
      owner,
      phone: phone.replace(/\D/g, ''),
      location: location || 'Kerala',
      pieces,
      totalPrice,
      paidAmount,
      ledger,
      status: 'ACTIVE'
    };

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A:J`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          newStore.id,
          newStore.name,
          newStore.owner,
          newStore.phone,
          newStore.location,
          newStore.pieces,
          newStore.totalPrice,
          newStore.paidAmount,
          JSON.stringify(newStore.ledger),
          newStore.status
        ]],
      },
    });

    res.status(201).json({ success: true, store: newStore });
  } catch (error) {
    console.error('Error adding store:', error.message);
    res.status(500).json({ error: error.message || 'Failed to save store' });
  }
});



// API Route
app.get('/api/losses', requireAuth, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const losses = await getAllLosses();
    res.json(losses);
  } catch (error) {
    console.error('Error fetching losses:', error.message);
    res.status(500).json({ error: error.message || 'Failed to load losses' });
  }
});

// 3. ADD SUPPLY PIECES
app.post('/api/stores/:id/supply', requireAuth, async (req, res) => {
  try {
    const storeId = Number(req.params.id);
    if (!Number.isFinite(storeId)) {
      return res.status(400).json({ error: 'Invalid store ID' });
    }

    const stores = await getAllStores();
    const store = stores.find((s) => Number(s.id) === storeId);
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const pieces = Number(req.body.pieces);
    const rate = Number(req.body.rate);
    const pending = Number(req.body.pending ?? req.body.panding ?? 0);

    if (!Number.isFinite(pieces) || pieces < 0 || !Number.isFinite(rate) || rate < 0) {
      return res.status(400).json({ error: 'Pieces and rate must be valid non-negative numbers' });
    }
    if (!Number.isFinite(pending) || pending < 0) {
      return res.status(400).json({ error: 'Pending amount must be a valid non-negative number' });
    }

    const amount = pieces * rate + pending;

    store.pieces = (Number(store.pieces) || 0) + pieces;
    store.totalPrice = (Number(store.totalPrice) || 0) + amount;
    store.ledger = Array.isArray(store.ledger) ? store.ledger : [];

    store.ledger.unshift({
      id: Date.now(),
      date: new Date().toISOString().split('T')[0],
      type: 'SUPPLY',
      pieces,
      rate,
      pending,
      amount,
      note: req.body.note || 'Stock Supplied',
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!F${store.rowNumber}:I${store.rowNumber}`,
      valueInputOption: 'RAW',
      requestBody: {
        values: [[store.pieces, store.totalPrice, Number(store.paidAmount) || 0, JSON.stringify(store.ledger)]],
      },
    });

    res.json({ success: true, store });
  } catch (error) {
    console.error('Error updating supply:', error.message);
    res.status(500).json({ error: error.message || 'Failed to update supply' });
  }
});

// 4. RECORD PAYMENT
app.post('/api/stores/:id/payment', requireAuth, async (req, res) => {
  try {
    const stores = await getAllStores();
    const store = stores.find(s => s.id === Number(req.params.id));
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const amount = Number(req.body.amount);
    store.paidAmount += amount;
    store.ledger.unshift({
      id: Date.now(),
      date: new Date().toISOString().split('T')[0],
      type: 'PAYMENT',
      method: req.body.method || 'UPI / GPay',
      amount,
      note: req.body.note || 'Payment Received',
    });

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!F${store.rowNumber}:I${store.rowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[store.pieces, store.totalPrice, store.paidAmount, JSON.stringify(store.ledger)]],
      },
    });

    res.json({ success: true, store });
  } catch (error) {
    console.error('Error recording payment:', error.message);
    res.status(500).json({ error: error.message || 'Failed to record payment' });
  }
});

// 5. EDIT STORE DETAILS (B: Name, C: Owner, D: Phone, E: Location)
app.put('/api/stores/:id', requireAuth, async (req, res) => {
  try {
    const storeId = String(req.params.id);
    const { name, owner, phone, location } = req.body;

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A2:E`,
    });

    const rows = response.data.values || [];
    const rowIndex = rows.findIndex(r => String(r[0]) === storeId);
    if (rowIndex === -1) return res.status(404).json({ error: 'Store not found' });

    const sheetRowNumber = rowIndex + 2;
    const cleanPhone = String(phone || '').replace(/\D/g, '');

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!B${sheetRowNumber}:E${sheetRowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[name, owner, cleanPhone, location || 'Kerala']],
      },
    });

    res.json({ success: true, message: 'Store updated successfully' });
  } catch (error) {
    console.error('Error updating store:', error.message);
    res.status(500).json({ error: error.message || 'Failed to update store' });
  }
});

// 6. DELETE STORE
app.delete('/api/stores/:id', requireAuth, async (req, res) => {
  try {
    const storeId = String(req.params.id);
    const permanent = req.query.permanent === 'true';

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A2:J`,
    });

    const rows = response.data.values || [];
    const rowIndex = rows.findIndex(r => String(r[0]) === storeId);
    if (rowIndex === -1) return res.status(404).json({ error: 'Store not found' });

    const sheetRowNumber = rowIndex + 2;

    if (permanent) {
      await sheets.spreadsheets.values.clear({
        spreadsheetId: SPREADSHEET_ID,
        range: `${SHEET_NAME}!A${sheetRowNumber}:J${sheetRowNumber}`,
      });
    } else {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `${SHEET_NAME}!J${sheetRowNumber}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [['DELETED']] },
      });
    }

    res.json({ success: true, message: 'Store removed' });
  } catch (error) {
    console.error('Error deleting store:', error.message);
    res.status(500).json({ error: error.message || 'Failed to delete store' });
  }
});

app.post('/api/loss', requireAuth, async (req, res) => {
  try {
    const { lossAmount, lossReason } = req.body;

    // Validate inputs
    if (!lossAmount || isNaN(lossAmount) || Number(lossAmount) <= 0) {
      return res.status(400).json({ error: 'Please enter a valid loss amount' });
    }

    const id = 'LOSS-' + Date.now();
    const date = new Date().toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Losses!A:D',
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          id,
          date,
          Number(lossAmount),
          lossReason ? lossReason.trim() : 'No reason specified'
        ]]
      }
    });

    res.json({ success: true, message: 'Loss recorded successfully' });
  } catch (error) {
    console.error('Error saving loss:', error);
    res.status(500).json({ error: 'Failed to save loss' });
  }
});
app.put('/api/loss/:id', async (req, res) => {
  try {
    const targetId = String(req.params.id).trim();
    const { date, lossAmount, lossReason } = req.body;

    // 1. Losses ഷീറ്റിലെ എല്ലാ ഡാറ്റയും എടുക്കുന്നു
    const readRes = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Losses!A2:D',
    });

    const rows = readRes.data.values || [];
    const rowIndex = rows.findIndex(row => String(row[0]).trim() === targetId);

    if (rowIndex === -1) {
      return res.status(404).json({ error: 'Loss record not found' });
    }

    // Google Sheet-ൽ Row 2 മുതലാണ് ഡാറ്റ തുടങ്ങുന്നത് (rowIndex + 2)
    const sheetRowNumber = rowIndex + 2;

    // 2. ആ വരി മാത്രം അപ്ഡേറ്റ് ചെയ്യുന്നു
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `Losses!A${sheetRowNumber}:D${sheetRowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [[
          targetId,
          date || rows[rowIndex][1] || '',
          Number(lossAmount) || 0,
          lossReason || ''
        ]]
      }
    });

    res.json({ message: 'Loss updated successfully' });
  } catch (err) {
    console.error('Update Loss Error:', err);
    res.status(500).json({ error: 'Failed to update loss' });
  }
});


app.listen(PORT, () => {
  console.log(`Executive Billing System running at http://localhost:${PORT}`);
});
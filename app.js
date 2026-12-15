const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
require('dotenv').config();


const express = require('express');
const cookieSession = require('cookie-session');
const path = require('path');
const { google } = require('googleapis');

const app = express(); // <-- ഇത് എപ്പോഴും app.set / app.use എന്നിവയ്ക്ക് മുകളിൽ വരണം!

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
    private_key: process.env.GOOGLE_PRIVATE_KEY ? process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
  },
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

const sheets = google.sheets({ version: 'v4', auth });

// ==========================================
// 1. USERS / ADMIN HELPER FUNCTIONS
// ==========================================

// 'users' ടാബിൽ ഹെഡറും ഡിഫോൾട്ട് അഡ്മിനും ഉണ്ടെന്ന് ഉറപ്പാക്കാൻ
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

// എല്ലാ യൂസർമാരെയും/അഡ്മിനുകളെയും എടുക്കാൻ
async function getAllUsers() {
  await ensureUsersSheet();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${USERS_SHEET_NAME}!A2:E`,
  });

  const rows = res.data.values || [];
  return rows
    .filter(row => row[2]) // email ഉള്ളവ മാത്രം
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
    range: `${SHEET_NAME}!A1:I1`,
  });
  if (!res.data.values || res.data.values.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A1:I1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [['id', 'name', 'owner', 'phone', 'location', 'pieces', 'totalPrice', 'paidAmount', 'ledger']],
      },
    });
  }
}

async function getAllStores() {
  await ensureHeaderRow();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A2:I`,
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
      };
    })
    .reverse();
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
// 3. AUTH & PROFILE ROUTES
// ==========================================

app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.redirect('/login');
});

app.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('login', { error: null });
});
// Settings പേജ് തുറക്കാൻ
app.get('/settings', requireAuth, (req, res) => {
  res.render('settings', { user: req.session.user });
});
// Login Route (Google Sheet-ലെ 'users' ടാബിൽ നിന്ന് പരിശോധിക്കുന്നു)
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

// കസ്റ്റമർക്ക് സ്വന്തം കടയുടെ ഹിസ്റ്ററി മാത്രം കാണാനുള്ള പേജ് (No Login Required)
app.get('/statement/:id', async (req, res) => {
  try {
    const targetId = String(req.params.id).trim();
    const stores = await getAllStores();
    const store = stores.find(s => String(s.id).trim() === targetId);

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

// --- NEW ROUTE 1: ADD NEW ADMIN ---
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

// --- NEW ROUTE 2: CHANGE PASSWORD ---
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

    // Google Sheet-ലെ D കോളത്തിൽ (Password) പുതിയ പാസ്‌വേഡ് അപ്ഡേറ്റ് ചെയ്യുന്നു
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

// 1. GET STORES (ഡാഷ്‌ബോർഡിൽ ACTIVE ആയവ മാത്രം, Settings-ൽ എല്ലാം)
app.get('/api/stores', requireAuth, async (req, res) => {
  try {
    const includeDeleted = req.query.includeDeleted === 'true';
    const stores = await getAllStores();
    
    const filteredStores = includeDeleted 
      ? stores 
      : stores.filter(s => s.status !== 'DELETED');

    const enrichedStores = filteredStores.map(s => ({
      ...s,
      pendingAmount: Math.max(0, s.totalPrice - s.paidAmount),
    }));
    res.json(enrichedStores);
  } catch (error) {
    console.error('Error fetching stores:', error.message);
    res.status(500).json({ error: error.message || 'Failed to load stores from Google Sheet' });
  }
});

// 2. ADD NEW STORE (Status 'ACTIVE' ആയി സേവ് ചെയ്യുന്നു)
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

app.post('/api/stores/:id/supply', requireAuth, async (req, res) => {
  try {
    const stores = await getAllStores();
    const store = stores.find(s => s.id === Number(req.params.id));
    if (!store) return res.status(404).json({ error: 'Store not found' });

    const pieces = Number(req.body.pieces);
    const rate = Number(req.body.rate);
    const amount = pieces * rate;

    store.pieces += pieces;
    store.totalPrice += amount;
    store.ledger.unshift({
      id: Date.now(),
      date: new Date().toISOString().split('T')[0],
      type: 'SUPPLY',
      pieces,
      rate,
      amount,
      note: req.body.note || 'Stock Supplied',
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
    console.error('Error updating supply:', error.message);
    res.status(500).json({ error: error.message || 'Failed to update supply' });
  }
});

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

// 3. EDIT STORE DETAILS (PUT /api/stores/:id)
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

// 4. DELETE STORE (ഡാഷ്‌ബോർഡിൽ നിന്ന് മാറ്റുമ്പോൾ 'DELETED' ആക്കുന്നു; Settings-ൽ നിന്ന് permanent=true ആയാൽ പൂർണ്ണമായി കളയുന്നു)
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

// 2. Store ഡിലീറ്റ് ചെയ്യുമ്പോൾ കണക്ക് നഷ്ടപ്പെടാതെ 'DELETED' ആക്കി മാറ്റാൻ
// (നിങ്ങളുടെ നിലവിലുള്ള app.delete('/api/stores/:id') മാറ്റി ഇത് നൽകുക)
app.delete('/api/stores/:id', requireAuth, async (req, res) => {
  try {
    const storeId = String(req.params.id);
    const permanent = req.query.permanent === 'true';

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'Stores!A2:K', // K കോളം Status ആണെന്ന് കരുതുന്നു (നിങ്ങളുടെ Status കോളത്തിന് അനുസരിച്ച് മാറ്റുക)
    });

    const rows = response.data.values || [];
    const rowIndex = rows.findIndex(r => String(r[0]) === storeId);
    if (rowIndex === -1) return res.status(404).json({ error: 'Store not found' });

    const sheetRowNumber = rowIndex + 2;

    if (permanent) {
      // പൂർണ്ണമായി കളയാൻ (Settings പേജിൽ നിന്ന് മാത്രം)
      await sheets.spreadsheets.values.clear({
        spreadsheetId: SPREADSHEET_ID,
        range: `Stores!A${sheetRowNumber}:K${sheetRowNumber}`,
      });
    } else {
      // ഡാഷ്‌ബോർഡിൽ നിന്ന് മാത്രം മറയ്ക്കാൻ (കണക്കുകൾ നിലനിൽക്കും)
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `Stores!K${sheetRowNumber}`, // Status കോളം
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [['DELETED']] },
      });
    }

    res.json({ message: 'Store removed' });
  } catch (err) {
    console.error('Delete Store Error:', err);
    res.status(500).json({ error: 'Failed to delete store' });
  }
});

app.listen(PORT, () => {
  console.log(`Executive Billing System running at http://localhost:${PORT}`);
});
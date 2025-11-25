
const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const path = require('path');
const QRCode = require('qrcode');
const expressLayouts = require('express-ejs-layouts');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// View engine and static files
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use('/public', express.static(path.join(__dirname, 'public')));

app.use(expressLayouts);
app.set('layout', 'layout');

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'kegtrace-dev-secret',
    resave: false,
    saveUninitialized: false
  })
);
//app.use(
//  session({
//    secret: 'kegtrace-secret-key',
//    resave: false,
//    saveUninitialized: false
//  })
//);

// Helpers
function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  next();
}

function requireRole(roles) {
  return (req, res, next) => {
    if (!req.session.user || !roles.includes(req.session.user.role)) {
      return res.status(403).send('Forbidden');
    }
    next();
  };
}

function generate12DigitId() {
  let id = '';
  for (let i = 0; i < 12; i++) {
    id += Math.floor(Math.random() * 10).toString();
  }
  return id;
}

// Attach current user to locals
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user;
  next();
});

// Routes
app.get('/', (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  res.redirect('/dashboard');
});

app.get('/login', (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  db.get('SELECT * FROM users WHERE email = ?', [email], (err, user) => {
    if (err) {
      console.error(err);
      return res.render('login', { error: 'Internal error' });
    }
    if (!user) {
      return res.render('login', { error: 'Invalid credentials' });
    }
    if (!bcrypt.compareSync(password, user.passwordHash)) {
      return res.render('login', { error: 'Invalid credentials' });
    }
    req.session.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId
    };
    res.redirect('/dashboard');
  });
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

app.get('/dashboard', requireLogin, (req, res) => {
  const user = req.session.user;
  if (user.role === 'SUPER_ADMIN') {
    // Load basic stats
    db.all('SELECT * FROM companies', [], (err, companies) => {
      if (err) companies = [];
      db.all('SELECT * FROM users', [], (err2, users) => {
        if (err2) users = [];
        db.all('SELECT * FROM assets', [], (err3, assets) => {
          if (err3) assets = [];
          res.render('dashboard_superadmin', { user, companies, users, assets });
        });
      });
    });
  } else if (user.role === 'ADMIN') {
    db.all('SELECT * FROM users WHERE companyId = ?', [user.companyId], (err, users) => {
      if (err) users = [];
      db.all('SELECT * FROM assets WHERE companyId = ?', [user.companyId], (err2, assets) => {
        if (err2) assets = [];
        res.render('dashboard_admin', { user, users, assets });
      });
    });
  } else if (user.role === 'TRANSPORTER') {
    db.all(
      'SELECT a.* FROM assets a ORDER BY a.lastUpdatedAt DESC LIMIT 50',
      [],
      (err, assets) => {
        if (err) assets = [];
        res.render('dashboard_transporter', { user, assets });
      }
    );
  } else if (user.role === 'END_USER') {
    db.all(
      'SELECT a.* FROM assets a ORDER BY a.lastUpdatedAt DESC LIMIT 50',
      [],
      (err, assets) => {
        if (err) assets = [];
        res.render('dashboard_enduser', { user, assets });
      }
    );
  } else {
    res.status(400).send('Unknown role');
  }
});

// --- Super Admin: company and user management ---
app.get('/companies', requireLogin, requireRole(['SUPER_ADMIN']), (req, res) => {
  db.all('SELECT * FROM companies', [], (err, companies) => {
    if (err) companies = [];
    res.render('companies', { companies });
  });
});

app.post('/companies', requireLogin, requireRole(['SUPER_ADMIN']), (req, res) => {
  const { name } = req.body;
  db.run('INSERT INTO companies (name) VALUES (?)', [name], (err) => {
    if (err) console.error(err);
    res.redirect('/companies');
  });
});

app.get('/users', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  let query = 'SELECT u.*, c.name as companyName FROM users u LEFT JOIN companies c ON c.id = u.companyId';
  let params = [];
  if (current.role === 'ADMIN') {
    query += ' WHERE u.companyId = ?';
    params.push(current.companyId);
  }
  db.all(query, params, (err, users) => {
    if (err) users = [];
    res.render('users', { users });
  });
});

app.get('/users/new', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  if (current.role === 'SUPER_ADMIN') {
    db.all('SELECT * FROM companies', [], (err, companies) => {
      if (err) companies = [];
      res.render('user_new', { companies });
    });
  } else {
    res.render('user_new_admin', { companyId: current.companyId });
  }
});

app.post('/users/new', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  const { name, email, password, role, companyId } = req.body;
  const passwordHash = bcrypt.hashSync(password, 10);

  let finalCompanyId = companyId;
  if (current.role === 'ADMIN') {
    // Admin can only create users inside their own company
    finalCompanyId = current.companyId;
  }

  // Admin is not allowed to create SUPER_ADMIN
  if (current.role === 'ADMIN' && role === 'SUPER_ADMIN') {
    return res.status(403).send('Admin cannot create Super Admin');
  }

  db.run(
    'INSERT INTO users (name, email, passwordHash, role, companyId) VALUES (?, ?, ?, ?, ?)',
    [name, email, passwordHash, role, finalCompanyId || null],
    (err) => {
      if (err) {
        console.error(err);
        return res.status(500).send('Failed to create user');
      }
      res.redirect('/users');
    }
  );
});

// --- Categories & Assets ---
app.get('/categories', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  let query =
    'SELECT pc.*, c.name as companyName FROM product_categories pc JOIN companies c ON c.id = pc.companyId';
  let params = [];
  if (current.role === 'ADMIN') {
    query += ' WHERE pc.companyId = ?';
    params.push(current.companyId);
  }
  db.all(query, params, (err, categories) => {
    if (err) categories = [];
    if (current.role === 'SUPER_ADMIN') {
      db.all('SELECT * FROM companies', [], (err2, companies) => {
        if (err2) companies = [];
        res.render('categories', { categories, companies });
      });
    } else {
      // ADMIN: company is fixed, no need for companies list
      res.render('categories', { categories, companies: [] });
    }
  });
});

app.post('/categories', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  const { name, companyId } = req.body;
  const finalCompanyId = current.role === 'ADMIN' ? current.companyId : companyId;
  db.run(
    'INSERT INTO product_categories (name, companyId) VALUES (?, ?)',
    [name, finalCompanyId],
    (err) => {
      if (err) console.error(err);
      res.redirect('/categories');
    }
  );
});

app.get('/assets', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  let query =
    'SELECT a.*, pc.name as categoryName, c.name as companyName FROM assets a LEFT JOIN product_categories pc ON pc.id = a.categoryId LEFT JOIN companies c ON c.id = a.companyId';
  let params = [];
  if (current.role === 'ADMIN') {
    query += ' WHERE a.companyId = ?';
    params.push(current.companyId);
  }
  db.all(query, params, (err, assets) => {
    if (err) assets = [];
    res.render('assets', { assets });
  });
});

app.get('/assets/new', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  let categoryQuery =
    'SELECT pc.*, c.name as companyName FROM product_categories pc JOIN companies c ON c.id = pc.companyId';
  let params = [];
  if (current.role === 'ADMIN') {
    categoryQuery += ' WHERE pc.companyId = ?';
    params.push(current.companyId);
  }
  db.all(categoryQuery, params, (err, categories) => {
    if (err) categories = [];
    let companyQuery = 'SELECT * FROM companies';
    let cParams = [];
    if (current.role === 'ADMIN') {
      companyQuery += ' WHERE id = ?';
      cParams.push(current.companyId);
    }
    db.all(companyQuery, cParams, (err2, companies) => {
      if (err2) companies = [];
      res.render('asset_new', { categories, companies });
    });
  });
});

app.post('/assets/new', requireLogin, requireRole(['SUPER_ADMIN', 'ADMIN']), (req, res) => {
  const current = req.session.user;
  const { name, companyId, categoryId } = req.body;
  const finalCompanyId = current.role === 'ADMIN' ? current.companyId : companyId;
  const qrId = generate12DigitId();

  db.run(
    'INSERT INTO assets (name, companyId, categoryId, qrId) VALUES (?, ?, ?, ?)',
    [name, finalCompanyId, categoryId || null, qrId],
    (err) => {
      if (err) {
        console.error(err);
        return res.status(500).send('Failed to create asset');
      }
      res.redirect('/assets');
    }
  );
});

app.get('/assets/:id', requireLogin, (req, res) => {
  const assetId = req.params.id;
  db.get(
    'SELECT a.*, pc.name as categoryName, c.name as companyName FROM assets a LEFT JOIN product_categories pc ON pc.id = a.categoryId LEFT JOIN companies c ON c.id = a.companyId WHERE a.id = ?',
    [assetId],
    (err, asset) => {
      if (err || !asset) {
        return res.status(404).send('Asset not found');
      }
      // Generate QR data URL from qrId
      QRCode.toDataURL(asset.qrId, (err2, url) => {
        if (err2) {
          console.error(err2);
          return res.status(500).send('Failed to generate QR');
        }
        db.all(
          'SELECT sh.*, u.name as userName FROM status_history sh JOIN users u ON u.id = sh.userId WHERE sh.assetId = ? ORDER BY sh.createdAt DESC',
          [assetId],
          (err3, history) => {
            if (err3) history = [];
            res.render('asset_detail', { asset, qrDataUrl: url, history });
          }
        );
      });
    }
  );
});

// --- QR Scan & Status Update APIs ---

// Page for scan (mobile friendly)
app.get('/scan', requireLogin, (req, res) => {
  res.render('scan');
});

// API endpoint to update status/location based on QR scan
app.post('/api/asset/update-status', requireLogin, (req, res) => {
  const user = req.session.user;
  const { qrId, status, latitude, longitude, note } = req.body;
  if (!qrId || !status) {
    return res.status(400).json({ error: 'qrId and status are required' });
  }
  db.get('SELECT * FROM assets WHERE qrId = ?', [qrId], (err, asset) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'DB error' });
    }
    if (!asset) {
      return res.status(404).json({ error: 'Asset not found' });
    }
    db.run(
      'UPDATE assets SET status = ?, lastLatitude = ?, lastLongitude = ?, lastUpdatedAt = CURRENT_TIMESTAMP WHERE id = ?',
      [status, latitude || null, longitude || null, asset.id],
      (err2) => {
        if (err2) {
          console.error(err2);
          return res.status(500).json({ error: 'Failed to update asset' });
        }
        db.run(
          'INSERT INTO status_history (assetId, userId, status, latitude, longitude, note) VALUES (?, ?, ?, ?, ?, ?)',
          [asset.id, user.id, status, latitude || null, longitude || null, note || null],
          (err3) => {
            if (err3) console.error(err3);
            return res.json({ success: true });
          }
        );
      }
    );
  });
});

app.listen(PORT, () => {
  console.log(`KegTrace server started on http://localhost:${PORT}`);
});

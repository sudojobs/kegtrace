
const bcrypt = require('bcryptjs');
const db = require('./db');

function runMigrations() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run(`CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        passwordHash TEXT NOT NULL,
        role TEXT NOT NULL,
        companyId INTEGER,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (companyId) REFERENCES companies(id)
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS product_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        companyId INTEGER NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (companyId) REFERENCES companies(id)
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        companyId INTEGER NOT NULL,
        categoryId INTEGER,
        qrId TEXT UNIQUE NOT NULL,
        status TEXT DEFAULT 'CREATED',
        lastLatitude REAL,
        lastLongitude REAL,
        lastUpdatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (companyId) REFERENCES companies(id),
        FOREIGN KEY (categoryId) REFERENCES product_categories(id)
      );`);

      db.run(`CREATE TABLE IF NOT EXISTS status_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        assetId INTEGER NOT NULL,
        userId INTEGER NOT NULL,
        status TEXT NOT NULL,
        latitude REAL,
        longitude REAL,
        note TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (assetId) REFERENCES assets(id),
        FOREIGN KEY (userId) REFERENCES users(id)
      );`, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  });
}

function seedSuperAdmin() {
  return new Promise((resolve, reject) => {
    db.get('SELECT COUNT(*) as count FROM users WHERE role = ?', ['SUPER_ADMIN'], async (err, row) => {
      if (err) return reject(err);
      if (row.count > 0) {
        console.log('Super Admin already exists, skipping seed.');
        return resolve();
      }

      db.run('INSERT INTO companies (name) VALUES (?)', ['Global Super Admin Org'], function (err2) {
        if (err2) return reject(err2);
        const companyId = this.lastID;
        const password = 'Admin@123';
        const passwordHash = bcrypt.hashSync(password, 10);
        db.run(
          'INSERT INTO users (name, email, passwordHash, role, companyId) VALUES (?, ?, ?, ?, ?)',
          ['Default Super Admin', 'superadmin@kegtrace.local', passwordHash, 'SUPER_ADMIN', companyId],
          (err3) => {
            if (err3) return reject(err3);
            console.log('Seeded default Super Admin:');
            console.log('  Email: superadmin@kegtrace.local');
            console.log('  Password: Admin@123');
            resolve();
          }
        );
      });
    });
  });
}

(async () => {
  try {
    await runMigrations();
    await seedSuperAdmin();
    console.log('Database initialized successfully.');
    process.exit(0);
  } catch (e) {
    console.error('Failed to initialize database', e);
    process.exit(1);
  }
})();

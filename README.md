
# KegTrace

KegTrace is a QR based keg and asset tracking web application with four roles:

- **Super Admin**
- **Admin**
- **Transporter**
- **End User**

The system supports:

- Company and user management
- Product categories and asset registration
- Device / QR registration with **12 digit IDs**
- Status and location updates from Transporter and End User mobile browsers
- Role based dashboards

This repository contains a Node + Express + EJS app backed by SQLite. For production you can switch the database to PostgreSQL or MySQL easily.

## 1. Features by role

### Super Admin

- Created only once (default seeded user)
- Can create Admin, Transporter and End User accounts
- Can create companies
- Can create product categories and assets
- Can view all assets / companies / users
- Can generate QR codes for assets (each with a 12 digit ID)

### Admin

- Associated with a company
- Can create Transporter and End User users inside the company
- Can create product categories and assets for their company
- Can allocate assets (kegs) to transporters or end users logically
- Has a full dashboard

### Transporter

- Mobile friendly dashboard
- Can scan QR using the device camera
- Can post status + location back to the server

### End User

- Mobile friendly dashboard
- Can scan QR using the device camera
- Can post status + location back to the server (for example: RECEIVED, EMPTY, RETURNED)

---

## 2. Technology choices

- **Backend:** Node.js + Express
- **Views:** EJS templates + Bootstrap 5 (CDN)
- **Database:** SQLite (via `sqlite3`), easily replaceable with PostgreSQL / MySQL
- **Auth:** Session based login with role based authorization
- **QR Generation:** `qrcode` NPM package (PNG data URL rendered in the browser)
- **QR Scanning:** [`html5-qrcode`](https://github.com/mebjas/html5-qrcode) JavaScript library loaded from CDN
- **Styling:** Bootstrap 5 + a small custom CSS file

This architecture is intentionally simple but scalable:
- Express is stateless (except for sessions). Behind a load balancer you can use Redis or DB backed session store.
- SQLite file can be swapped to PostgreSQL by changing connection logic in `db.js`.
- Frontend is server rendered, so SEO friendly and fast.

---

## 3. Prerequisites

- Node.js 18 or later
- npm 9 or later

On **Windows** you will run commands in **PowerShell**.  
On **Linux** you will run commands in your favorite shell (bash, zsh, etc).

No extra database server is required for local development because SQLite stores data in a local file.

---

## 4. Installation (Windows PowerShell)

```powershell
cd path\to\kegtrace

# 1. Install dependencies
npm install

# 2. Initialize the SQLite database and seed default data
npm run init-db

# 3. Start the development server
npm run dev
```

Then open: <http://localhost:3000>

Default seeded Super Admin:

- **Email:** `superadmin@kegtrace.local`
- **Password:** `Admin@123`

> Change this password immediately in production.

To run in production on Windows:

```powershell
npm install --production
npm run init-db
npm start
```

Then configure IIS / Nginx / Apache as a reverse proxy if needed.

---

## 5. Installation (Linux)

```bash
cd /path/to/kegtrace

# 1. Install dependencies
npm install

# 2. Initialize the SQLite database and seed default data
npm run init-db

# 3. Start the development server
npm run dev
```

Then open: <http://localhost:3000>

For a simple production start:

```bash
NODE_ENV=production npm install --production
npm run init-db
NODE_ENV=production npm start
```

Use Nginx or Apache as reverse proxy in front of the Node.js process, or use a process manager like `pm2` or `forever`.

---

## 6. Database schema

The database is created automatically by `initDb.js`. The main tables are:

- `companies`
- `users`
- `product_categories`
- `assets`
- `status_history`

You can inspect the schema inside `initDb.js`.

To switch to PostgreSQL or MySQL in the future, you can:
- Replace `sqlite3` usage in `db.js` with `pg` or `mysql2` driver.
- Recreate the same schema using migrations or SQL scripts.

---

## 7. Important files

- `server.js` – main Express app, routes and middleware
- `db.js` – database helper for SQLite
- `initDb.js` – create tables and seed initial data
- `views/` – EJS view templates
- `public/` – static assets (CSS, logo, client JS)

---

## 8. Login and roles

- Visit `/login` to login.
- Depending on the role you will be redirected to `/dashboard` with role specific view.

---

## 9. QR flow in KegTrace

1. Super Admin / Admin creates a new asset (keg) with a product category.
2. The system generates a **12 digit KegTrace ID** for the asset.
3. The system renders a QR code image that encodes that ID (shown in the asset details page).
4. You can print this QR and stick it on the physical keg.
5. Transporter / End User opens the `/scan` page (Dashboard → Scan Asset).
6. Mobile browser opens the camera, scans the QR, and sends:
   - Asset ID (12 digits)
   - Current GPS location
   - Status selected by the user (`IN_TRANSIT`, `DELIVERED`, `EMPTY`, `RETURNED`, etc.)
7. Super Admin / Admin dashboards show a live list of assets and their last known status and location.

---

## 10. Security notes (for real production)

This repository is a starting point. Before using in production:

- Replace SQLite with a proper server DB (PostgreSQL or MySQL).
- Use HTTPS everywhere.
- Use a persistent session store (Redis, DB backed) instead of in-memory store.
- Add CSRF protection for POST requests.
- Implement user password reset and rotation policies.
- Add audit logging and monitoring.

---

## 11. Logo

The app uses the provided SVG logo file in `public/images/logo.svg` and shows it in the layout header as “KegTrace”.

---

Enjoy building on **KegTrace**!


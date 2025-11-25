
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

//const dbPath = path.join(__dirname, 'kegtrace.sqlite');
const dbPath = path.join(process.env.DB_PATH || __dirname, 'kegtrace.sqlite');


const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to connect to SQLite database', err);
  } else {
    console.log('Connected to SQLite database at', dbPath);
  }
});

module.exports = db;

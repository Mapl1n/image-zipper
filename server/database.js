/**
 * Image Zipper Database — SQLite via sql.js (pure WASM)
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'zipper.db');
let db = null;

async function initDB() {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY,
      original_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER DEFAULT 0,
      image_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME,
      download_count INTEGER DEFAULT 0,
      max_downloads INTEGER DEFAULT -1,
      password_hash TEXT
    )
  `);

  saveDB();
  console.log('📦 Database: sql.js initialized');
  return db;
}

function saveDB() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function createShare(id, originalName, filePath, fileSize, imageCount) {
  db.run(
    'INSERT INTO shares (id, original_name, file_path, file_size, image_count) VALUES (?, ?, ?, ?, ?)',
    [id, originalName, filePath, fileSize, imageCount]
  );
  saveDB();
}

function getShare(id) {
  const stmt = db.prepare('SELECT * FROM shares WHERE id = ?');
  stmt.bind([id]);
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return null;
}

function incrementDownload(id) {
  db.run('UPDATE shares SET download_count = download_count + 1 WHERE id = ?', [id]);
  saveDB();
}

function getRecentShares(limit = 10) {
  const stmt = db.prepare('SELECT * FROM shares ORDER BY created_at DESC LIMIT ?');
  stmt.bind([limit]);
  const results = [];
  while (stmt.step()) results.push(stmt.getAsObject());
  stmt.free();
  return results;
}

// Cleanup expired shares every hour
setInterval(() => {
  if (!db) return;
  const stmt = db.prepare("SELECT * FROM shares WHERE expires_at IS NOT NULL AND expires_at <= datetime('now')");
  const expired = [];
  while (stmt.step()) expired.push(stmt.getAsObject());
  stmt.free();

  for (const s of expired) {
    try { fs.unlinkSync(s.file_path); } catch (e) {}
    db.run('DELETE FROM shares WHERE id = ?', [s.id]);
  }
  if (expired.length > 0) {
    saveDB();
    console.log(`🧹 Cleaned ${expired.length} expired shares`);
  }
}, 3600000);

module.exports = { initDB, createShare, getShare, incrementDownload, getRecentShares };

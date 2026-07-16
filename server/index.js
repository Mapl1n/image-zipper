/**
 * Image Zipper Share Server
 *
 * POST /api/share      — upload images → server-side ZIP → share link
 * GET  /api/s/:id       — download ZIP
 * GET  /api/s/:id/info  — metadata
 * GET  /api/health      — health check
 */

const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const JSZip = require('jszip');
const db = require('./database');

const app = express();
const PORT = parseInt(process.env.PORT || '8090', 10);

// Config
const UPLOADS_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 100, fieldSize: 200 * 1024 * 1024 }, // 200MB total
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/heif', 'image/bmp', 'image/tiff', 'image/svg+xml'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}`));
    }
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve only the client-facing static files (not the server/ directory)
app.use(express.static(path.join(__dirname, '..'), {
  setHeaders: (res, filePath) => {
    // Prevent access to server files
    if (filePath.includes('server' + path.sep)) {
      res.status(404).end();
    }
  }
}));

// ========== API Routes ==========

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0' });
});

// Upload images and create a shareable ZIP
app.post('/api/share', upload.array('images', 100), async (req, res) => {
  try {
    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'No images uploaded' });
    }

    // Create ZIP using JSZip
    const zip = new JSZip();
    const filenames = new Set();
    for (const file of files) {
      // Deduplicate filenames
      let name = file.originalname;
      let counter = 1;
      while (filenames.has(name)) {
        const ext = path.extname(file.originalname);
        const base = path.basename(file.originalname, ext);
        name = `${base} (${counter})${ext}`;
        counter++;
      }
      filenames.add(name);
      zip.file(name, file.buffer, { compression: 'STORE' }); // STORE mode — images already compressed
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    // Generate unique share ID
    const shareId = crypto.randomBytes(6).toString('base64url');
    const zipFilename = `${shareId}.zip`;
    const zipPath = path.join(UPLOADS_DIR, zipFilename);
    fs.writeFileSync(zipPath, zipBuffer);

    // Save to database
    db.createShare(shareId, `images-${files.length}.zip`, zipPath, zipBuffer.length, files.length);

    res.status(201).json({
      shareId,
      url: `/api/s/${shareId}`,
      originalName: `images-${files.length}.zip`,
      fileSize: zipBuffer.length,
      imageCount: files.length,
    });
  } catch (err) {
    console.error('Share error:', err);
    res.status(500).json({ error: err.message || 'Failed to create share' });
  }
});

// Download ZIP
app.get('/api/s/:id', (req, res) => {
  const share = db.getShare(req.params.id);
  if (!share) {
    return res.status(404).sendFile(path.join(__dirname, '..', 'index.html'));
  }

  // Check expiration
  if (share.expires_at && new Date(share.expires_at) < new Date()) {
    try { fs.unlinkSync(share.file_path); } catch (e) {}
    return res.status(410).json({ error: 'Share link expired' });
  }

  // Check max downloads
  if (share.max_downloads > 0 && share.download_count >= share.max_downloads) {
    return res.status(410).json({ error: 'Download limit reached' });
  }

  db.incrementDownload(share.id);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(share.original_name)}"`);
  res.setHeader('Content-Length', share.file_size);
  fs.createReadStream(share.file_path).pipe(res);
});

// Get share info
app.get('/api/s/:id/info', (req, res) => {
  const share = db.getShare(req.params.id);
  if (!share) return res.status(404).json({ error: 'Not found' });

  res.json({
    shareId: share.id,
    originalName: share.original_name,
    fileSize: share.file_size,
    imageCount: share.image_count,
    createdAt: share.created_at,
    downloadCount: share.download_count,
  });
});

// ========== Start ==========
async function start() {
  await db.initDB();
  app.listen(PORT, () => {
    console.log(`📦 Image Zipper Server running on http://localhost:${PORT}`);
    console.log(`   POST /api/share      — upload images, get share link`);
    console.log(`   GET  /api/s/:id       — download ZIP`);
    console.log(`   App  http://localhost:${PORT} — client app`);
  });
}

start().catch((err) => {
  console.error('Startup error:', err);
  process.exit(1);
});

/**
 * utils.js — Utility functions for Image Zipper
 * No dependencies. Must load first.
 */
var IMZ = window.IMZ || {};
window.IMZ = IMZ;

IMZ.Utils = (function () {
  'use strict';

  // ---- Constants ----
  var WECHAT_FILE_LIMIT = 100 * 1024 * 1024;     // 100 MB
  var TARGET_ZIP_SIZE = 95 * 1024 * 1024;         // 95 MB target per zip
  var ZIP_ENTRY_OVERHEAD = 76;                     // ~76 bytes per file in zip
  var SINGLE_FILE_WARN = 200 * 1024 * 1024;        // Warn for files >200MB
  var TOTAL_WARN = 1024 * 1024 * 1024;             // Warn for total >1GB
  var WEB_SHARE_MAX = 50 * 1024 * 1024;            // Max per-file for Web Share
  var ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif',
    '.heic', '.heif', '.bmp', '.tiff', '.tif', '.svg'];

  // ---- Formatting ----
  function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    var k = 1024;
    var sizes = ['B', 'KB', 'MB', 'GB'];
    var i = Math.floor(Math.log(bytes) / Math.log(k));
    var val = bytes / Math.pow(k, i);
    return (i === 0 ? val : val.toFixed(1)) + ' ' + sizes[i];
  }

  function formatCount(n) {
    return n + ' 张'; // 张
  }

  // ---- Filename Utilities ----
  function splitExtension(name) {
    var i = name.lastIndexOf('.');
    if (i <= 0) return { stem: name, ext: '' };
    return { stem: name.substring(0, i), ext: name.substring(i) };
  }

  function sanitizeFilename(name) {
    // Remove path separators and problematic chars
    return name.replace(/[\\\/:*?"<>|]/g, '_').trim();
  }

  function deduplicateFilenames(files) {
    var seen = {};   // lowercase name -> count
    return files.map(function (item) {
      var sanitized = sanitizeFilename(item.file.name);
      var lower = sanitized.toLowerCase();
      if (!(lower in seen)) {
        seen[lower] = 1;
        item.displayName = sanitized;
        item.isDuplicate = false;
      } else {
        var count = seen[lower];
        seen[lower] = count + 1;
        var parts = splitExtension(sanitized);
        item.displayName = parts.stem + ' (' + count + ')' + parts.ext;
        item.isDuplicate = true;
      }
      return item;
    });
  }

  function generateZipFilename(index, total) {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    var h = String(now.getHours()).padStart(2, '0');
    var min = String(now.getMinutes()).padStart(2, '0');
    var dateStr = y + m + d + '-' + h + min;
    if (total <= 1) {
      return 'images-' + dateStr + '.zip';
    }
    return 'images-' + dateStr + '-part-' + (index + 1) + 'of' + total + '.zip';
  }

  // ---- Validation ----
  function isImageFile(file) {
    // Check MIME type first
    if (file.type && file.type.startsWith('image/')) return true;
    // Fallback: check extension for files that report empty MIME
    var name = file.name.toLowerCase();
    for (var i = 0; i < ALLOWED_EXTENSIONS.length; i++) {
      if (name.endsWith(ALLOWED_EXTENSIONS[i])) return true;
    }
    return false;
  }

  // ---- Zip Overhead Estimation ----
  function estimateZipOverhead(fileCount, totalFilenameBytes) {
    // Local file header (30) + filename + extra field
    // Central directory entry (46) + filename
    // EOCD (22)
    return (30 + 46) * fileCount + totalFilenameBytes + 22 + 1024; // +1KB margin
  }

  // ---- Feature Detection ----
  function canUseWebShare() {
    return typeof navigator !== 'undefined' && !!navigator.share;
  }

  function canUseWebShareFiles() {
    return typeof navigator !== 'undefined'
      && !!navigator.canShare
      && navigator.canShare({ files: [new File([], 'test.txt', { type: 'text/plain' })] });
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isMobile() {
    return window.matchMedia('(max-width: 640px)').matches;
  }

  // ---- Export ----
  return {
    WECHAT_FILE_LIMIT: WECHAT_FILE_LIMIT,
    TARGET_ZIP_SIZE: TARGET_ZIP_SIZE,
    ZIP_ENTRY_OVERHEAD: ZIP_ENTRY_OVERHEAD,
    SINGLE_FILE_WARN: SINGLE_FILE_WARN,
    TOTAL_WARN: TOTAL_WARN,
    WEB_SHARE_MAX: WEB_SHARE_MAX,
    ALLOWED_EXTENSIONS: ALLOWED_EXTENSIONS,

    formatBytes: formatBytes,
    formatCount: formatCount,
    splitExtension: splitExtension,
    sanitizeFilename: sanitizeFilename,
    deduplicateFilenames: deduplicateFilenames,
    generateZipFilename: generateZipFilename,
    isImageFile: isImageFile,
    estimateZipOverhead: estimateZipOverhead,
    canUseWebShare: canUseWebShare,
    canUseWebShareFiles: canUseWebShareFiles,
    isIOS: isIOS,
    isMobile: isMobile
  };
})();

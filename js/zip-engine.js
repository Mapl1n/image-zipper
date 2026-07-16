/**
 * zip-engine.js — ZIP creation, splitting, download & share orchestration
 * Depends on: IMZ.Utils, IMZ.ImageStore, IMZ.UIController, JSZip (global)
 */
IMZ.ZipEngine = (function () {
  'use strict';

  var U = IMZ.Utils;
  var Store = IMZ.ImageStore;
  var UI = IMZ.UIController;

  // Track generated bundles for download callbacks
  var _bundles = [];

  function init() {
    var btnPack = document.getElementById('btn-pack');
    btnPack.addEventListener('click', function () {
      packAndDownload();
    });

    // Delegate clicks on download buttons inside results
    document.getElementById('results').addEventListener('click', function (e) {
      var btn = e.target.closest('.btn-download');
      if (btn) {
        var idx = parseInt(btn.getAttribute('data-bundle'), 10);
        if (!isNaN(idx) && _bundles[idx]) {
          downloadBundle(_bundles[idx]);
        }
      }
      var btnAll = e.target.closest('#btn-download-all');
      if (btnAll) {
        downloadAll();
      }
      var btnShare = e.target.closest('#btn-share');
      if (btnShare) {
        shareAll();
      }
      var btnShareLink = e.target.closest('#btn-share-link');
      if (btnShareLink) {
        shareLink();
      }
    });
  }

  // ---- Main Pack Flow ----
  async function packAndDownload() {
    var files = Store.getFiles();
    if (files.length === 0) {
      UI.showToast('请先选择图片', 'warning');
      return;
    }

    UI.showProgress();
    UI.clearBanner();

    try {
      // Compute bundles
      var bundles = computeBundles(files);
      _bundles = bundles;

      var totalFiles = files.length;
      var processed = 0;

      // Generate each ZIP
      for (var b = 0; b < bundles.length; b++) {
        var bundle = bundles[b];
        bundle.blob = await createZipBlob(bundle.files, function (filePercent) {
          var overall = ((processed + filePercent / 100 * bundle.files.length) / totalFiles) * 100;
          UI.updateProgress(overall,
            '打包第 ' + (b + 1) + '/' + bundles.length + ' 个... ' + Math.round(filePercent) + '%');
        });
        bundle.fileCount = bundle.files.length;
        bundle.filename = U.generateZipFilename(b, bundles.length);
        processed += bundle.files.length;
      }

      UI.updateProgress(100, '完成！');
      UI.renderZipResults(bundles);

    } catch (err) {
      console.error('Pack error:', err);
      UI.showError('打包失败：' + (err.message || '未知错误'));
      // Clear stale results on failure
      document.getElementById('results').classList.add('hidden');
    } finally {
      UI.hideProgress();
      // Reset pack button icon
      var btnPack = document.getElementById('btn-pack');
      btnPack.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>重新打包';
      var results = document.getElementById('results');
      if (results) results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ---- ZIP Creation ----
  async function createZipBlob(files, onFileProgress) {
    var zip = new JSZip();
    var total = files.length;

    for (var i = 0; i < files.length; i++) {
      var item = files[i];
      var arrayBuffer;
      try {
        arrayBuffer = await item.file.arrayBuffer();
      } catch (e) {
        console.error('Failed to read file:', item.displayName, e);
        throw new Error('无法读取文件: ' + item.displayName);
      }
      zip.file(item.displayName, arrayBuffer, {
        compression: 'STORE',
        binary: true,
        createFolders: false
      });
      if (onFileProgress) {
        onFileProgress((i + 1) / total * 100);
      }
    }

    var blob = await zip.generateAsync(
      { type: 'blob', compression: 'STORE' },
      function (meta) {
        // JSZip's own progress (fine-grained)
        if (onFileProgress) {
          onFileProgress(meta.percent);
        }
      }
    );
    return blob;
  }

  // ---- Bin-Packing Algorithm ----
  function computeBundles(files) {
    // Sort by size descending (First-Fit Decreasing)
    var sorted = files.slice().sort(function (a, b) {
      return b.size - a.size;
    });

    var maxSize = U.TARGET_ZIP_SIZE;
    var bundles = []; // { files: [], totalSize: 0 }

    for (var i = 0; i < sorted.length; i++) {
      var item = sorted[i];
      var fileSize = item.size;

      // Find first bundle that fits
      var placed = false;
      for (var j = 0; j < bundles.length; j++) {
        var overhead = U.estimateZipOverhead(bundles[j].files.length + 1,
          bundles[j].totalFilenameBytes + item.displayName.length);
        if (bundles[j].totalSize + fileSize + overhead <= maxSize) {
          bundles[j].files.push(item);
          bundles[j].totalSize += fileSize;
          bundles[j].totalFilenameBytes += item.displayName.length;
          placed = true;
          break;
        }
      }

      // Create new bundle if none fits
      if (!placed) {
        bundles.push({
          files: [item],
          totalSize: fileSize,
          totalFilenameBytes: item.displayName.length
        });

        // Warn if single file exceeds limit
        if (fileSize > U.WECHAT_FILE_LIMIT) {
          console.warn('File exceeds WeChat limit:', item.displayName, U.formatBytes(fileSize));
        }
      }
    }

    // Check for oversized single-file bundles and warn
    var warnings = [];
    for (var k = 0; k < bundles.length; k++) {
      if (bundles[k].files.length === 1 && bundles[k].files[0].size > U.WECHAT_FILE_LIMIT) {
        warnings.push(
          bundles[k].files[0].displayName + ' (' + U.formatBytes(bundles[k].files[0].size) +
          ') 超过微信 100MB 限制，可能无法通过微信发送'
        );
      }
    }
    if (warnings.length > 0) {
      UI.showWarning(warnings);
    }

    return bundles;
  }

  // ---- Download ----
  function downloadBundle(bundle) {
    if (U.isIOS()) {
      _downloadIOS(bundle.blob, bundle.filename);
    } else {
      _downloadStandard(bundle.blob, bundle.filename);
    }
  }

  function _downloadStandard(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 10000);
  }

  function _downloadIOS(blob, filename) {
    // iOS Safari doesn't support download attribute
    // Open blob in new tab and guide user to save
    var url = URL.createObjectURL(blob);
    var tab = window.open(url, '_blank');
    if (!tab) {
      UI.showToast('请允许弹出窗口以保存文件', 'warning');
    }
    // URL is revoked after a delay to allow the new tab to load it
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 120000); // 2 minutes
  }

  function downloadAll() {
    if (_bundles.length === 0) return;

    var delay = 0;
    var DOWNLOAD_DELAY = 500; // ms between downloads

    for (var i = 0; i < _bundles.length; i++) {
      (function (bundle, d) {
        setTimeout(function () {
          downloadBundle(bundle);
        }, d);
      })(_bundles[i], delay);
      delay += DOWNLOAD_DELAY;
    }

    UI.showToast('正在依次下载 ' + _bundles.length + ' 个文件...', 'success');
  }

  // ---- Web Share ----
  function shareAll() {
    if (_bundles.length === 0) return;
    shareBundle(_bundles[0]);
  }

  async function shareBundle(bundle) {
    if (!U.canUseWebShareFiles()) {
      downloadBundle(bundle);
      return;
    }

    if (bundle.blob.size > U.WEB_SHARE_MAX) {
      UI.showToast('文件过大，无法直接分享，正在下载...', 'warning');
      downloadBundle(bundle);
      return;
    }

    var file = new File([bundle.blob], bundle.filename, { type: 'application/zip' });
    try {
      await navigator.share({
        title: bundle.filename,
        files: [file]
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        // Fallback to download
        UI.showToast('分享失败，正在下载...', 'warning');
        downloadBundle(bundle);
      }
    }
  }

  // ---- Server Share (Share link) ----
  async function shareLink() {
    if (_bundles.length === 0) {
      UI.showToast('没有可分享的文件', 'warning');
      return;
    }

    var el = document.getElementById('btn-share-link');
    var resultEl = document.getElementById('share-link-result');

    // Collect all original image files
    var files = Store.getFiles();
    if (files.length === 0) {
      UI.showToast('文件列表为空', 'warning');
      return;
    }

    el.textContent = '⏳ 上传中...';
    el.disabled = true;

    try {
      var formData = new FormData();
      for (var i = 0; i < files.length; i++) {
        formData.append('images', files[i].file);
      }

      var resp = await fetch('/api/share', { method: 'POST', body: formData });
      if (!resp.ok) {
        var err = await resp.json().catch(function() { return { error: 'Upload failed' }; });
        throw new Error(err.error || 'Upload failed');
      }

      var data = await resp.json();
      var shareUrl = location.origin + data.url;

      resultEl.style.display = 'block';
      resultEl.innerHTML =
        '<div style="background:#1e293b;padding:12px;border-radius:8px;border:1px solid #334155">' +
        '<p style="color:#22c55e;margin:0 0 8px">✅ 分享链接已生成</p>' +
        '<div style="display:flex;gap:8px">' +
        '<input readonly value="' + shareUrl + '" style="flex:1;padding:8px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:4px;font-size:13px" onclick="this.select()" />' +
        '<button onclick="navigator.clipboard.writeText(\'' + shareUrl + '\');this.textContent=\'已复制!\'" style="padding:8px 16px;background:#3b82f6;color:white;border:none;border-radius:4px;cursor:pointer">复制</button>' +
        '</div>' +
        '<p style="color:#94a3b8;font-size:12px;margin:8px 0 0">' + U.formatBytes(data.fileSize) + ' · ' + data.imageCount + ' 张图片</p>' +
        '</div>';

      UI.showToast('分享链接已生成，点击可复制', 'success');
    } catch (err) {
      UI.showToast('上传失败: ' + err.message, 'error');
    } finally {
      el.textContent = '🔗 生成分享链接';
      el.disabled = false;
    }
  }

  // ---- Export ----
  return {
    init: init,
    packAndDownload: packAndDownload,
    createZipBlob: createZipBlob,
    computeBundles: computeBundles,
    downloadBundle: downloadBundle,
    downloadAll: downloadAll,
    shareBundle: shareBundle,
    shareLink: shareLink
  };
})();

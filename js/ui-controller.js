/**
 * ui-controller.js — DOM rendering and state display
 * Depends on: IMZ.Utils, IMZ.ImageStore
 */
IMZ.UIController = (function () {
  'use strict';

  var U = IMZ.Utils;
  var Store = IMZ.ImageStore;

  // ---- DOM Cache ----
  var els = {};
  function _cache() {
    els.dropZone = document.getElementById('drop-zone');
    els.fileGrid = document.getElementById('file-grid');
    els.toolbar = document.getElementById('toolbar');
    els.actionArea = document.getElementById('action-area');
    els.btnPack = document.getElementById('btn-pack');
    els.btnAdd = document.getElementById('btn-add');
    els.btnClear = document.getElementById('btn-clear');
    els.results = document.getElementById('results');
    els.statsBadge = document.getElementById('stats-badge');
    els.statsCount = document.getElementById('stats-count');
    els.statsSize = document.getElementById('stats-size');
    els.progressWrapper = document.getElementById('pack-progress');
    els.progressBar = document.getElementById('progress-bar');
    els.progressText = document.getElementById('progress-text');
    els.warningBanner = document.getElementById('warning-banner');
    els.toastContainer = document.getElementById('toast-container');
    els.mainContent = document.getElementById('main-content');
  }

  function init() {
    _cache();
  }

  // ---- State Rendering ----
  function renderAll() {
    var count = Store.getCount();
    if (count === 0) {
      _showEmptyState();
      return;
    }
    _showActiveState();
    renderFileGrid();
    renderStats();
  }

  function _showEmptyState() {
    els.dropZone.classList.remove('hidden');
    els.toolbar.classList.add('hidden');
    els.fileGrid.classList.add('hidden');
    els.actionArea.classList.add('hidden');
    els.statsBadge.classList.add('hidden');
    els.results.classList.add('hidden');
    els.fileGrid.innerHTML = '';
  }

  function _showActiveState() {
    els.dropZone.classList.add('hidden');
    els.toolbar.classList.remove('hidden');
    els.fileGrid.classList.remove('hidden');
    els.actionArea.classList.remove('hidden');
    els.statsBadge.classList.remove('hidden');
    setPackButtonEnabled(true);
  }

  // ---- File Grid ----
  function renderFileGrid() {
    var files = Store.getFiles();
    var html = '';
    for (var i = 0; i < files.length; i++) {
      html += _buildCard(files[i], i);
    }
    els.fileGrid.innerHTML = html;

    // Attach remove handlers
    var buttons = els.fileGrid.querySelectorAll('.file-card-remove');
    for (var j = 0; j < buttons.length; j++) {
      buttons[j].addEventListener('click', function (e) {
        e.stopPropagation();
        var idx = parseInt(this.getAttribute('data-index'), 10);
        Store.removeFile(idx);
        renderAll();
      });
    }

    // Generate thumbnails
    _renderThumbnails(files);
  }

  function _buildCard(item, index) {
    var name = _escapeHtml(item.displayName);
    var size = U.formatBytes(item.size);
    return '<div class="file-card" data-index="' + index + '">'
      + '<div class="file-card-thumb-wrapper" id="thumb-' + index + '">'
      + '<div class="file-card-thumb-placeholder">🖼</div>'
      + '</div>'
      + '<button class="file-card-remove" data-index="' + index + '" aria-label="移除 ' + name + '">✕</button>'
      + '<div class="file-card-info">'
      + '<div class="file-card-name" title="' + name + '">' + name + '</div>'
      + '<div class="file-card-size">' + size + '</div>'
      + '</div>'
      + '</div>';
  }

  function _renderThumbnails(files) {
    for (var i = 0; i < files.length; i++) {
      (function (idx, file) {
        var wrapper = document.getElementById('thumb-' + idx);
        if (!wrapper) return;
        try {
          var url = URL.createObjectURL(file);
          var img = document.createElement('img');
          img.className = 'file-card-thumb';
          img.alt = file.name;
          img.src = url;
          img.onload = function () {
            // Keep URL for display lifetime
          };
          img.onerror = function () {
            // Leave placeholder
          };
          wrapper.innerHTML = '';
          wrapper.appendChild(img);
        } catch (e) {
          // Leave placeholder
        }
      })(i, files[i].file);
    }
  }

  // ---- Stats ----
  function renderStats() {
    var count = Store.getCount();
    var size = Store.getTotalSize();
    els.statsCount.textContent = U.formatCount(count);
    els.statsSize.textContent = U.formatBytes(size);
    els.btnPack.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
      + '打包 ' + U.formatCount(count) + '（' + U.formatBytes(size) + '）';
  }

  // ---- Results ----
  function renderZipResults(zipBundles) {
    els.results.classList.remove('hidden');
    var html = '<div class="results-header">✅ 打包完成！共 ' + zipBundles.length + ' 个文件</div>';

    for (var i = 0; i < zipBundles.length; i++) {
      var b = zipBundles[i];
      var size = U.formatBytes(b.blob.size);
      html += '<div class="result-card">'
        + '<div class="result-icon">📦</div>'
        + '<div class="result-info">'
        + '<div class="result-name">' + _escapeHtml(b.filename) + '</div>'
        + '<div class="result-meta">' + size + ' · ' + b.fileCount + ' 张图片</div>'
        + '</div>'
        + '<div class="result-actions">'
        + '<button class="btn btn-download" data-bundle="' + i + '" aria-label="下载 ' + b.filename + '">'
        + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
        + '下载</button>'
        + '</div>'
        + '</div>';
    }

    // Download all button (multiple bundles)
    if (zipBundles.length > 1) {
      html += '<button id="btn-download-all" class="btn btn-primary btn-large" style="margin-top:8px">'
        + '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
        + '全部下载（' + zipBundles.length + ' 个文件）</button>';
    }

    // Mobile: Share button
    if (U.isMobile() && U.canUseWebShareFiles() && zipBundles.length === 1) {
      html += '<button id="btn-share" class="btn btn-share btn-large" style="margin-top:8px">'
        + '📤 分享到微信</button>';
    }

    // Server share: generate shareable link
    html += '<button id="btn-share-link" class="btn btn-share-link btn-large" style="margin-top:8px">'
      + '🔗 生成分享链接</button>';
    html += '<div id="share-link-result" style="margin-top:8px;display:none"></div>';

    // iOS guide
    if (U.isIOS()) {
      html += '<div class="ios-guide" style="margin-top:12px">'
        + '<p>📱 <strong>iOS 用户：</strong>点击下载后，请按以下步骤保存：</p>'
        + '<div class="steps">'
        + '<span>点击下载</span><span class="step-arrow">→</span>'
        + '<span>点击分享图标</span><span class="step-arrow">→</span>'
        + '<span>存储到"文件"</span>'
        + '</div>'
        + '</div>';
    }

    // Footer note
    html += '<div class="footer-note"><p>下载 ZIP 后，在微信中选择 <strong>＋ → 文件 → 选择 ZIP</strong> 发送给好友，画质完全无损 ✅</p></div>';

    els.results.innerHTML = html;

    // Scroll to results
    els.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- Progress ----
  function showProgress() {
    els.progressWrapper.classList.remove('hidden');
    els.btnPack.disabled = true;
    els.btnPack.textContent = '打包中...';
    updateProgress(0, '准备中...');
  }

  function updateProgress(percent, message) {
    els.progressBar.style.width = Math.min(100, Math.max(0, percent)) + '%';
    els.progressText.textContent = message || ('打包中 ' + Math.round(percent) + '%');
  }

  function hideProgress() {
    els.progressWrapper.classList.add('hidden');
    els.progressBar.style.width = '0%';
    els.progressText.textContent = '';
    els.btnPack.disabled = false;
  }

  // ---- Button States ----
  function setPackButtonEnabled(enabled) {
    els.btnPack.disabled = !enabled;
  }

  // ---- Warnings ----
  function showWarning(messages) {
    if (!messages || !messages.length) {
      els.warningBanner.classList.add('hidden');
      return;
    }
    els.warningBanner.classList.remove('hidden');
    els.warningBanner.className = 'warning-banner warning';
    els.warningBanner.innerHTML = '⚠️ ' + messages.map(_escapeHtml).join('<br>');
  }

  function showError(message) {
    els.warningBanner.classList.remove('hidden');
    els.warningBanner.className = 'warning-banner error';
    els.warningBanner.textContent = message;
  }

  function clearBanner() {
    els.warningBanner.classList.add('hidden');
    els.warningBanner.innerHTML = '';
  }

  // ---- Toast ----
  function showToast(message, type) {
    var toast = document.createElement('div');
    toast.className = 'toast ' + (type || '');
    toast.textContent = message;
    toast.setAttribute('role', 'alert');
    els.toastContainer.appendChild(toast);
    // Auto-remove after animation
    setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 2600);
  }

  // ---- Helpers ----
  function _escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function getElement(id) {
    return document.getElementById(id);
  }

  // ---- Export ----
  return {
    init: init,
    renderAll: renderAll,
    renderFileGrid: renderFileGrid,
    renderStats: renderStats,
    renderZipResults: renderZipResults,
    showProgress: showProgress,
    updateProgress: updateProgress,
    hideProgress: hideProgress,
    setPackButtonEnabled: setPackButtonEnabled,
    showWarning: showWarning,
    showError: showError,
    clearBanner: clearBanner,
    showToast: showToast,
    getElement: getElement
  };
})();

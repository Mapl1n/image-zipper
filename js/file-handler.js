/**
 * file-handler.js — File selection via drag/drop, file input, paste
 * Depends on: IMZ.Utils, IMZ.ImageStore, IMZ.UIController
 */
IMZ.FileHandler = (function () {
  'use strict';

  var U = IMZ.Utils;
  var Store = IMZ.ImageStore;
  var UI = IMZ.UIController;

  function init() {
    _setupDropZone();
    _setupFileInput();
    _setupPasteListener();
    _setupToolbarButtons();
  }

  // ---- Drop Zone ----
  function _setupDropZone() {
    var zone = document.getElementById('drop-zone');
    var input = document.getElementById('file-input');

    // Click to open file picker
    zone.addEventListener('click', function () {
      input.click();
    });

    // Keyboard accessibility
    zone.setAttribute('tabindex', '0');
    zone.setAttribute('role', 'button');
    zone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        input.click();
      }
    });

    // Drag events
    zone.addEventListener('dragover', function (e) {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.add('drag-over');
    });

    zone.addEventListener('dragleave', function (e) {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove('drag-over');
    });

    zone.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove('drag-over');
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        onFilesSelected(e.dataTransfer.files);
      }
    });
  }

  // ---- File Input ----
  function _setupFileInput() {
    var input = document.getElementById('file-input');
    input.addEventListener('change', function () {
      if (input.files && input.files.length > 0) {
        onFilesSelected(input.files);
        input.value = ''; // Reset so same file can be re-selected
      }
    });
  }

  // ---- Paste ----
  function _setupPasteListener() {
    document.addEventListener('paste', function (e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      var files = [];
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item.kind === 'file') {
          var file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        onFilesSelected(files);
      }
    });
  }

  // ---- Toolbar Buttons ----
  function _setupToolbarButtons() {
    document.getElementById('btn-add').addEventListener('click', function () {
      document.getElementById('file-input').click();
    });

    document.getElementById('btn-clear').addEventListener('click', function () {
      Store.clearAll();
      UI.renderAll();
      UI.clearBanner();
    });
  }

  // ---- Core: Handle Selected Files ----
  function onFilesSelected(files) {
    UI.clearBanner();
    var results = Store.addFiles(files);

    // Show skipped warnings
    if (results.skipped.length > 0) {
      UI.showToast('已跳过 ' + results.skipped.length + ' 个非图片文件', 'warning');
    }

    // Show size warnings
    if (results.warnings.length > 0) {
      UI.showWarning(results.warnings);
    }

    // Re-render
    UI.renderAll();
  }

  // ---- Export ----
  return {
    init: init,
    onFilesSelected: onFilesSelected
  };
})();

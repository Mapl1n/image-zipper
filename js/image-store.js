/**
 * image-store.js — Central file state management
 * Depends on: IMZ.Utils
 */
IMZ.ImageStore = (function () {
  'use strict';

  var U = IMZ.Utils;

  // ---- State ----
  var _files = [];             // Array of { file, displayName, size, type, addedAt }
  var _listeners = [];

  // ---- Core Operations ----
  function addFiles(fileList) {
    var results = { added: [], skipped: [], warnings: [] };

    for (var i = 0; i < fileList.length; i++) {
      var file = fileList[i];
      if (!U.isImageFile(file)) {
        results.skipped.push({ name: file.name, reason: 'not-image' });
        continue;
      }
      _files.push({
        file: file,
        displayName: U.sanitizeFilename(file.name),
        size: file.size,
        type: file.type || '',
        addedAt: Date.now() + i  // preserve sort order
      });
      results.added.push(file.name);
    }

    // Deduplicate
    _files = U.deduplicateFilenames(_files);

    // Check for large files
    for (var j = 0; j < _files.length; j++) {
      if (_files[j].size > U.SINGLE_FILE_WARN) {
        results.warnings.push(
          _files[j].displayName + ' 超过 200MB，在移动设备上可能处理缓慢'
        );
      }
    }

    if (getTotalSize() > U.TOTAL_WARN) {
      results.warnings.push('总大小超过 1GB，打包可能需要较长时间，部分设备可能失败');
    }

    _notifyListeners();
    return results;
  }

  function removeFile(index) {
    if (index >= 0 && index < _files.length) {
      _files.splice(index, 1);
      _notifyListeners();
      return true;
    }
    return false;
  }

  function clearAll() {
    _files = [];
    _notifyListeners();
  }

  // ---- Queries ----
  function getFiles() {
    return _files.slice(); // shallow copy
  }

  function getCount() {
    return _files.length;
  }

  function getTotalSize() {
    var total = 0;
    for (var i = 0; i < _files.length; i++) {
      total += _files[i].size;
    }
    return total;
  }

  function getStats() {
    var totalSize = 0;
    var maxSize = 0;
    var maxFile = null;
    var types = {};

    for (var i = 0; i < _files.length; i++) {
      var f = _files[i];
      totalSize += f.size;
      if (f.size > maxSize) {
        maxSize = f.size;
        maxFile = f;
      }
      var ext = U.splitExtension(f.displayName).ext.toLowerCase() || '(unknown)';
      types[ext] = (types[ext] || 0) + 1;
    }

    return {
      count: _files.length,
      totalSize: totalSize,
      averageSize: _files.length ? Math.round(totalSize / _files.length) : 0,
      maxFile: maxFile,
      typeBreakdown: types
    };
  }

  // ---- Change Listeners ----
  function onChange(callback) {
    _listeners.push(callback);
  }

  function _notifyListeners() {
    for (var i = 0; i < _listeners.length; i++) {
      _listeners[i](_files.length, getTotalSize());
    }
  }

  // ---- Export ----
  return {
    addFiles: addFiles,
    removeFile: removeFile,
    clearAll: clearAll,
    getFiles: getFiles,
    getCount: getCount,
    getTotalSize: getTotalSize,
    getStats: getStats,
    onChange: onChange
  };
})();

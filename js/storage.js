/**
 * SGOS-LOBUS | Motor de Almacenamiento Concurrente Multi-PC + IndexedDB (js/storage.js)
 * Arquitectura: File System Access API + Persistencia Handle + Bloqueo Atomico (<50ms)
 */
(function (global) {
  'use strict';

  const LOCK_TIMEOUT_MS = 10000;
  const MAX_LOCK_RETRIES = 15;
  const POLL_INTERVAL_MS = 3000;
  const IDB_NAME = 'sgos_lobus_handles';
  const IDB_STORE = 'handles';

  let _dirHandle = null;
  let _branchPrefix = 'ixc';
  let _lastKnownModified = 0;
  let _pollTimer = null;
  let _onExternalChangeCallback = null;
  let _onLicenseExpiredCallback = null;
  let _isWriting = false;

  const _stationId = 'ST-' + Math.random().toString(36).substring(2, 8).toUpperCase();

  function getFilenames() {
    const p = _branchPrefix.toLowerCase();
    return {
      key: `lobus_${p}.key`,
      db: `lobus_${p}.enc`,
      bak: `lobus_${p}.bak`,
      tmp: `lobus_${p}.tmp`,
      lock: `lobus_${p}.lock`,
      keyBak: `lobus_${p}.key.bak`,
      lic: `lobus_${p}.lic`,
    };
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function openHandleDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB no disponible'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function saveSavedDirectoryHandle(handle) {
    try {
      const db = await openHandleDb();
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, 'dir_' + _branchPrefix);
    } catch (_) { }
  }

  async function getSavedDirectoryHandle(branchCode = 'IXC') {
    _branchPrefix = String(branchCode).toLowerCase();
    try {
      const db = await openHandleDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get('dir_' + _branchPrefix);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      });
    } catch (_) {
      return null;
    }
  }

  async function tryAutoRestoreDirectory(branchCode = 'IXC', requestInteractive = false) {
    const saved = await getSavedDirectoryHandle(branchCode);
    if (!saved) return { status: 'NONE' };

    try {
      let perm = await saved.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && requestInteractive) {
        perm = await saved.requestPermission({ mode: 'readwrite' });
      }
      if (perm === 'granted') {
        _dirHandle = saved;
        _lastKnownModified = 0;
        return { status: 'GRANTED', name: saved.name };
      }
      return { status: 'PROMPT_NEEDED', name: saved.name };
    } catch (_) {
      return { status: 'NONE' };
    }
  }

  async function connectDirectory(branchCode = 'IXC') {
    if (!window.showDirectoryPicker) {
      throw new Error('Navegador incompatible. Use Edge, Chrome o Brave actualizado.');
    }
    _branchPrefix = String(branchCode).toLowerCase();
    _dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    _lastKnownModified = 0;
    await saveSavedDirectoryHandle(_dirHandle);
    return _dirHandle.name;
  }

  function isConnected() {
    return _dirHandle !== null;
  }

  async function fileExists(filename) {
    try {
      await _dirHandle.getFileHandle(filename, { create: false });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function readTextFile(filename) {
    const fh = await _dirHandle.getFileHandle(filename, { create: false });
    const file = await fh.getFile();
    return {
      text: await file.text(),
      lastModified: file.lastModified
    };
  }

  async function writeTextFile(filename, content) {
    const fh = await _dirHandle.getFileHandle(filename, { create: true });
    const writable = await fh.createWritable();
    await writable.write(content);
    await writable.close();
  }

  async function removeFileSafe(filename) {
    try {
      await _dirHandle.removeEntry(filename);
    } catch (_) { }
  }

  async function inspectDirectoryState() {
    if (!_dirHandle) throw new Error('Carpeta compartida no conectada.');
    const files = getFilenames();
    const hasKey = await fileExists(files.key);
    const hasDb = await fileExists(files.db);
    const hasBak = await fileExists(files.bak);
    return { hasKey, hasDb, hasBak, files };
  }

  async function acquireLock() {
    const { lock } = getFilenames();
    for (let attempt = 0; attempt < MAX_LOCK_RETRIES; attempt++) {
      let lockedByOther = false;
      if (await fileExists(lock)) {
        try {
          const { text } = await readTextFile(lock);
          const lockData = JSON.parse(text);
          const age = Date.now() - (lockData.ts || 0);
          if (age < LOCK_TIMEOUT_MS && lockData.station !== _stationId) {
            lockedByOther = true;
          }
        } catch (_) { }
      }

      if (!lockedByOther) {
        const myLock = JSON.stringify({ station: _stationId, ts: Date.now() });
        await writeTextFile(lock, myLock);
        await sleep(15);
        try {
          const { text } = await readTextFile(lock);
          const verify = JSON.parse(text);
          if (verify.station === _stationId) return true;
        } catch (_) { }
      }

      const jitter = Math.floor(Math.random() * 60);
      await sleep(40 + attempt * 15 + jitter);
    }
    throw new Error('Red ocupada tras multiples reintentos. Intente guardar nuevamente.');
  }

  async function releaseLock() {
    const { lock } = getFilenames();
    await removeFileSafe(lock);
  }

  async function initializeNewSystem(licenseText, initialDbObject) {
    const files = getFilenames();
    await acquireLock();
    try {
      await writeTextFile(files.key, licenseText);
      const encryptedDb = await global.SIGOS.Crypto.encryptDatabase(initialDbObject);
      await writeTextFile(files.db, encryptedDb);
      await writeTextFile(files.bak, encryptedDb);
      const meta = await readTextFile(files.db);
      _lastKnownModified = meta.lastModified;
    } finally {
      await releaseLock();
    }
  }

  async function readLicenseFileSafe() {
    const files = getFilenames();
    try {
      const res = await readTextFile(files.key);
      JSON.parse(res.text);
      return res;
    } catch (primaryErr) {
      if (await fileExists(files.keyBak)) {
        const bakRes = await readTextFile(files.keyBak);
        JSON.parse(bakRes.text);
        await writeTextFile(files.key, bakRes.text);
        return bakRes;
      }
      throw primaryErr;
    }
  }

  async function updateLicenseFile(newLicenseText) {
    const files = getFilenames();
    await acquireLock();
    try {
      await writeTextFile(files.tmp, newLicenseText);
      if (await fileExists(files.key)) {
        const currentKey = await readTextFile(files.key);
        await writeTextFile(files.keyBak, currentKey.text);
      }
      await writeTextFile(files.key, newLicenseText);
      await removeFileSafe(files.tmp);
    } finally {
      await releaseLock();
    }
  }

  async function consumeRemoteVoucherIfPresent(branchCode = 'IXC') {
    if (!_dirHandle) return null;
    const files = getFilenames();
    if (!(await fileExists(files.lic))) return null;

    await acquireLock();
    try {
      if (!(await fileExists(files.lic))) return null;
      const voucherRes = await readTextFile(files.lic);
      const keyRes = await readLicenseFileSafe();

      const applied = await global.SIGOS.Crypto.applyRemoteVoucherToLicense(
        keyRes.text,
        voucherRes.text,
        branchCode
      );

      await writeTextFile(files.tmp, applied.updatedKeyText);
      await writeTextFile(files.keyBak, keyRes.text);
      await writeTextFile(files.key, applied.updatedKeyText);
      await removeFileSafe(files.tmp);
      await removeFileSafe(files.lic);

      return applied;
    } finally {
      await releaseLock();
    }
  }



  async function loadDatabase() {
    const files = getFilenames();
    try {
      const { text, lastModified } = await readTextFile(files.db);
      const db = await global.SIGOS.Crypto.decryptDatabase(text);
      _lastKnownModified = lastModified;
      return db;
    } catch (primaryErr) {
      if (await fileExists(files.bak)) {
        const { text } = await readTextFile(files.bak);
        return await global.SIGOS.Crypto.decryptDatabase(text);
      }
      throw primaryErr;
    }
  }

  function setGlobalBusyOverlay(isBusy, message) {
    let overlay = document.getElementById('sgosGlobalBusyOverlay');
    if (!overlay && document.body) {
      overlay = document.createElement('div');
      overlay.id = 'sgosGlobalBusyOverlay';
      overlay.style.cssText =
        'position:fixed;inset:0;z-index:999999;background:rgba(15,23,42,0.55);' +
        'backdrop-filter:blur(1.5px);display:none;align-items:center;justify-content:center;padding:16px;';
      overlay.innerHTML =
        '<div style="background:#ffffff;border:2px solid #0f294a;border-radius:8px;padding:18px 24px;' +
        'box-shadow:0 12px 32px rgba(15,23,42,0.35);text-align:center;max-width:360px;width:100%;">' +
        '<div style="width:28px;height:28px;border:3px solid #cbd5e1;border-top-color:#0f294a;' +
        'border-radius:50%;margin:0 auto 10px;animation:sgosSpin 0.75s linear infinite;"></div>' +
        '<div id="sgosBusyTitle" style="font-weight:800;font-size:13.5px;color:#0f294a;margin-bottom:4px;">PROCESANDO EN RED...</div>' +
        '<div style="font-size:12px;color:#475569;">No cierre ni presione botones hasta finalizar.</div>' +
        '</div>' +
        '<style>@keyframes sgosSpin{to{transform:rotate(360deg)}}</style>';
      document.body.appendChild(overlay);
    }
    if (!overlay) return;
    if (isBusy) {
      const titleEl = document.getElementById('sgosBusyTitle');
      if (titleEl && message) titleEl.textContent = message;
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      overlay.style.display = 'flex';
    } else {
      overlay.style.display = 'none';
    }
  }

  async function atomicTransaction(mutatorFn, busyLabel) {
    if (!_dirHandle) throw new Error('Sin conexion a carpeta compartida.');
    if (_isWriting) {
      throw new Error('Operacion en curso. Espere a que termine el guardado actual.');
    }

    const files = getFilenames();
    _isWriting = true;
    setGlobalBusyOverlay(true, busyLabel || 'GUARDANDO CAMBIOS EN RED...');

    try {
      await acquireLock();
      let freshDb;
      try {
        const { text } = await readTextFile(files.db);
        freshDb = await global.SIGOS.Crypto.decryptDatabase(text);
      } catch (_) {
        const { text } = await readTextFile(files.bak);
        freshDb = await global.SIGOS.Crypto.decryptDatabase(text);
      }

      const updatedDb = await mutatorFn(freshDb);
      const encryptedNew = await global.SIGOS.Crypto.encryptDatabase(updatedDb);

      await writeTextFile(files.tmp, encryptedNew);
      if (await fileExists(files.db)) {
        const currentEnc = await readTextFile(files.db);
        await writeTextFile(files.bak, currentEnc.text);
      }

      await writeTextFile(files.db, encryptedNew);
      await removeFileSafe(files.tmp);

      const meta = await readTextFile(files.db);
      _lastKnownModified = meta.lastModified;
      return updatedDb;
    } finally {
      await releaseLock();
      _isWriting = false;
      setGlobalBusyOverlay(false);
    }
  }


  function startSyncPolling(onExternalChange, onLicenseExpired) {
    stopSyncPolling();
    _onExternalChangeCallback = onExternalChange;
    _onLicenseExpiredCallback = onLicenseExpired;
    const files = getFilenames();

    _pollTimer = setInterval(async () => {
      if (!_dirHandle || _isWriting) return;
      try {
        if (await fileExists(files.key)) {
          const keyFile = await readTextFile(files.key);
          const expired = global.SIGOS.Crypto.checkExternalLicenseExpiration(keyFile.text);
          if (expired) {
            stopSyncPolling();
            if (typeof _onLicenseExpiredCallback === 'function') {
              _onLicenseExpiredCallback();
            }
            return;
          }
        }

        const fh = await _dirHandle.getFileHandle(files.db, { create: false });
        const file = await fh.getFile();
        if (file.lastModified > _lastKnownModified) {
          const freshDb = await loadDatabase();
          if (typeof _onExternalChangeCallback === 'function') {
            _onExternalChangeCallback(freshDb);
          }
        }
      } catch (_) { }
    }, POLL_INTERVAL_MS);
  }

  function stopSyncPolling() {
    if (_pollTimer) {
      clearInterval(_pollTimer);
      _pollTimer = null;
    }
  }

  global.SIGOS = global.SIGOS || {};
  global.SIGOS.Storage = {
    tryAutoRestoreDirectory,
    connectDirectory,
    isConnected,
    inspectDirectoryState,
    readTextFile,
    getFilenames,
    getFileNames: getFilenames,
    initializeNewSystem,
    updateLicenseFile,
    consumeRemoteVoucherIfPresent,
    readLicenseFileSafe,
    loadDatabase,
    atomicTransaction,
    startSyncPolling,
    stopSyncPolling,
    getStationId: () => _stationId
  };
})(window);

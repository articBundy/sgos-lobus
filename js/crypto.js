/**
 * SGOS-LOBUS | Motor Criptografico, Firma Anti-Manipulacion y Llave SU (js/crypto.js)
 * Estandar: Web Crypto API Nativa (PBKDF2 SHA-256 + AES-256-GCM + HMAC-SHA256)
 */
(function (global) {
  'use strict';

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const PBKDF2_ITERATIONS = 100000;
  const MIN_DAYS = 1;
  const MAX_DAYS = 60;
  const MS_PER_DAY = 86400000;

  let _activeDbCryptoKey = null;
  let _licensePayload = null;
  let _rawEnvelope = null;

  function bufToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToBuf(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  async function deriveMasterKey(password, saltBytes) {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function importDbKey(rawBase64Key) {
    return crypto.subtle.importKey(
      'raw',
      base64ToBuf(rawBase64Key),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function signLicenseMeta(hmacKeyBase64, branch, issuedAt, expiresAt, dbKeyBase64) {
    const key = await crypto.subtle.importKey(
      'raw',
      base64ToBuf(hmacKeyBase64),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const msg = encoder.encode(`${branch}|${issuedAt}|${expiresAt}|${dbKeyBase64}`);
    const sigBuf = await crypto.subtle.sign('HMAC', key, msg);
    return bufToBase64(sigBuf);
  }

  function clampDaysSilently(requestedDays) {
    const parsed = parseInt(requestedDays, 10);
    if (isNaN(parsed)) return MAX_DAYS;
    return Math.min(MAX_DAYS, Math.max(MIN_DAYS, parsed));
  }

  async function generateLicenseFileContent({
    masterPassword,
    branchCode,
    daysRequested,
    existingDbKeyBase64 = null,
    existingHmacKeyBase64 = null
  }) {
    if (!masterPassword || masterPassword.length < 4) {
      throw new Error('Contrasena SU requerida (minimo 4 caracteres).');
    }

    const effectiveDays = clampDaysSilently(daysRequested);
    const now = Date.now();
    const expiresAt = now + effectiveDays * MS_PER_DAY;
    const branch = String(branchCode || 'IXC').toUpperCase();

    const dbKeyBase64 = existingDbKeyBase64 || bufToBase64(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const hmacKeyBase64 = existingHmacKeyBase64 || bufToBase64(crypto.getRandomValues(new Uint8Array(32)).buffer);
    const sig = await signLicenseMeta(hmacKeyBase64, branch, now, expiresAt, dbKeyBase64);

    const suPayload = {
      branch: branch,
      db_key: dbKeyBase64,
      hmac_key: hmacKeyBase64
    };

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const suKey = await deriveMasterKey(masterPassword, salt);
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      suKey,
      encoder.encode(JSON.stringify(suPayload))
    );

    const envelope = {
      fmt: 'SIGOS-KEY-V2',
      branch: branch,
      issued_at: now,
      expires_at: expiresAt,
      db_key: dbKeyBase64,
      hmac_key: hmacKeyBase64,
      sig: sig,
      su_wrap: {
        salt: bufToBase64(salt.buffer),
        iv: bufToBase64(iv.buffer),
        ct: bufToBase64(cipherBuf)
      }
    };

    return {
      fileText: JSON.stringify(envelope),
      dbKeyBase64: dbKeyBase64,
      expiresAt: expiresAt
    };
  }

  async function unlockLicenseOperational(licenseFileText, expectedBranch) {
    let envelope;
    try {
      envelope = JSON.parse(licenseFileText);
    } catch (_) {
      throw new Error('Archivo de licencia danado.');
    }

    if (envelope.fmt !== 'SIGOS-KEY-V2' || !envelope.sig || !envelope.db_key || !envelope.hmac_key) {
      throw new Error('LEGACY_KEY_V1');
    }

    if (expectedBranch && envelope.branch !== String(expectedBranch).toUpperCase()) {
      throw new Error(`La licencia pertenece a ${envelope.branch}, no a ${expectedBranch}.`);
    }

    const expectedSig = await signLicenseMeta(
      envelope.hmac_key,
      envelope.branch,
      envelope.issued_at,
      envelope.expires_at,
      envelope.db_key
    );

    if (expectedSig !== envelope.sig) {
      throw new Error('ALERTA DE SEGURIDAD: Archivo de licencia alterado manualmente.');
    }

    if (Date.now() > Number(envelope.expires_at)) {
      throw new Error('LICENCIA EXPIRADA. Ingrese Contrasena SU para extender vigencia.');
    }

    _rawEnvelope = envelope;
    _activeDbCryptoKey = await importDbKey(envelope.db_key);
    _licensePayload = {
      branch: envelope.branch,
      issued_at: envelope.issued_at,
      expires_at: Number(envelope.expires_at),
      db_key: envelope.db_key,
      hmac_key: envelope.hmac_key
    };

    return getLicenseDiagnostics();
  }

  async function verifySuperUserPassword(licenseFileText, suPassword) {
    let envelope;
    try {
      envelope = JSON.parse(licenseFileText);
    } catch (_) {
      throw new Error('Licencia invalida.');
    }

    const wrap = envelope.fmt === 'SIGOS-KEY-V2' ? envelope.su_wrap : envelope;
    if (!wrap || !wrap.salt || !wrap.iv || !wrap.ct) {
      throw new Error('Estructura SU invalida.');
    }

    try {
      const suKey = await deriveMasterKey(suPassword, new Uint8Array(base64ToBuf(wrap.salt)));
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(base64ToBuf(wrap.iv)) },
        suKey,
        base64ToBuf(wrap.ct)
      );
      return JSON.parse(decoder.decode(plainBuf));
    } catch (_) {
      throw new Error('Contrasena SU incorrecta.');
    }
  }

  async function renewLicenseWithSU(licenseFileText, suPassword, branchCode, daysRequested) {
    const verified = await verifySuperUserPassword(licenseFileText, suPassword);
    const updated = await generateLicenseFileContent({
      masterPassword: suPassword,
      branchCode: verified.branch || branchCode || 'IXC',
      daysRequested: daysRequested,
      existingDbKeyBase64: verified.db_key,
      existingHmacKeyBase64: verified.hmac_key || null
    });
    await unlockLicenseOperational(updated.fileText, branchCode);
    return updated;
  }

  async function applyRemoteVoucherToLicense(currentKeyText, voucherText, expectedBranch) {
    let keyEnv, vEnv;
    try {
      keyEnv = JSON.parse(currentKeyText);
      vEnv = JSON.parse(voucherText);
    } catch (_) {
      throw new Error('Archivo de boleto de renovacion (.lic) danado.');
    }

    if (keyEnv.fmt !== 'SIGOS-KEY-V2' || vEnv.fmt !== 'SIGOS-VOUCHER-V1') {
      throw new Error('Formato de boleto incompatible.');
    }

    const branch = String(expectedBranch || keyEnv.branch || 'IXC').toUpperCase();
    if (keyEnv.branch !== branch || vEnv.branch !== branch) {
      throw new Error(`El boleto pertenece a ${vEnv.branch}, no a ${branch}.`);
    }

    if (vEnv.db_key !== keyEnv.db_key || vEnv.hmac_key !== keyEnv.hmac_key) {
      throw new Error('El boleto no corresponde a la llave maestra de esta sucursal.');
    }

    const expectedVoucherSig = await signLicenseMeta(
      keyEnv.hmac_key,
      branch,
      vEnv.issued_at,
      vEnv.days,
      `${vEnv.voucher_id}|${keyEnv.db_key}`
    );

    if (expectedVoucherSig !== vEnv.sig) {
      throw new Error('ALERTA DE SEGURIDAD: Boleto de renovacion alterado o invalido.');
    }

    const effectiveDays = clampDaysSilently(vEnv.days);
    const now = Date.now();
    const newExpiresAt = now + effectiveDays * MS_PER_DAY;
    const newKeySig = await signLicenseMeta(
      keyEnv.hmac_key,
      branch,
      now,
      newExpiresAt,
      keyEnv.db_key
    );

    const updatedKeyEnvelope = Object.assign({}, keyEnv, {
      issued_at: now,
      expires_at: newExpiresAt,
      sig: newKeySig
    });

    const updatedText = JSON.stringify(updatedKeyEnvelope);
    await unlockLicenseOperational(updatedText, branch);

    return {
      updatedKeyText: updatedText,
      daysApplied: effectiveDays,
      expiresAt: newExpiresAt
    };
  }


  function checkExternalLicenseExpiration(latestLicenseText) {
    try {
      const env = JSON.parse(latestLicenseText);
      const exp = Number(env.expires_at) || 0;
      if (exp > 0) {
        if (_licensePayload) _licensePayload.expires_at = exp;
        if (Date.now() > exp) {
          lockSession();
          return true;
        }
      }
    } catch (_) { }
    if (_licensePayload && Date.now() > _licensePayload.expires_at) {
      lockSession();
      return true;
    }
    return false;
  }

  async function encryptDatabase(dbObject) {
    if (!_activeDbCryptoKey) throw new Error('Sesion criptografica no inicializada.');
    if (Date.now() > _licensePayload.expires_at) {
      lockSession();
      throw new Error('LICENCIA EXPIRADA.');
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipherBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      _activeDbCryptoKey,
      encoder.encode(JSON.stringify(dbObject))
    );
    return JSON.stringify({
      fmt: 'SIGOS-DB-V1',
      iv: bufToBase64(iv.buffer),
      ct: bufToBase64(cipherBuf)
    });
  }

  async function decryptDatabase(encFileText) {
    if (!_activeDbCryptoKey) throw new Error('Sesion criptografica no inicializada.');
    if (Date.now() > _licensePayload.expires_at) {
      lockSession();
      throw new Error('LICENCIA EXPIRADA.');
    }
    let envelope;
    try {
      envelope = JSON.parse(encFileText);
    } catch (_) {
      throw new Error('Archivo de base de datos corrupto.');
    }
    try {
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: new Uint8Array(base64ToBuf(envelope.iv)) },
        _activeDbCryptoKey,
        base64ToBuf(envelope.ct)
      );
      return JSON.parse(decoder.decode(plainBuf));
    } catch (_) {
      throw new Error('Error de integridad al descifrar la base de datos.');
    }
  }

  function getLicenseDiagnostics() {
    if (!_licensePayload) return null;
    const remainingMs = Math.max(0, _licensePayload.expires_at - Date.now());
    const days = Math.floor(remainingMs / MS_PER_DAY);
    const hours = Math.floor((remainingMs % MS_PER_DAY) / 3600000);
    const minutes = Math.floor((remainingMs % 3600000) / 60000);
    return {
      branch: _licensePayload.branch,
      expiresAt: _licensePayload.expires_at,
      expiresAtFormatted: new Date(_licensePayload.expires_at).toLocaleString('es-MX'),
      remainingMs: remainingMs,
      remainingText: `${days}d ${hours}h ${minutes}m`,
      isExpired: remainingMs <= 0
    };
  }

  function lockSession() {
    _activeDbCryptoKey = null;
    _licensePayload = null;
    _rawEnvelope = null;
  }

  global.SIGOS = global.SIGOS || {};
  global.SIGOS.Crypto = {
    generateLicenseFileContent,
    unlockLicenseOperational,
    verifySuperUserPassword,
    renewLicenseWithSU,
    applyRemoteVoucherToLicense,
    checkExternalLicenseExpiration,
    encryptDatabase,
    decryptDatabase,
    getLicenseDiagnostics,
    lockSession
  };
})(window);
/**
 * SGOS-LOBUS | Utilidades Compartidas y Servicio Transversal de UI (js/utils.js)
 * Arquitectura: Servicio desacoplado (SRP / DIP) para notificaciones y helpers DOM
 */
(function (global) {
  'use strict';

  function $(id) {
    return document.getElementById(id);
  }

  function up(str) {
    return String(str == null ? '' : str).toUpperCase();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getTodayDDMMYYYY() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()}`;
  }

  function fitAutoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }

  function ensureToastElement() {
    let el = $('globalToast');
    if (!el && document.body) {
      el = document.createElement('div');
      el.id = 'globalToast';
      el.className = 'alert hidden';
      document.body.appendChild(el);
    }
    if (el && el.parentNode !== document.body && document.body) {
      document.body.appendChild(el);
    }
    if (el && !el.dataset.floatingReady) {
      el.style.position = 'fixed';
      el.style.top = '56px';
      el.style.right = '18px';
      el.style.zIndex = '100000';
      el.style.maxWidth = 'min(440px, calc(100vw - 36px))';
      el.style.margin = '0';
      el.style.boxShadow = '0 10px 25px rgba(15, 23, 42, 0.25)';
      el.dataset.floatingReady = '1';
    }
    return el;
  }

  function notify(msg, isError = false, durationMs = 4000) {
    const el = ensureToastElement();
    if (!el) return;

    el.textContent = String(msg || '');
    el.className = isError ? 'alert alert-error' : 'alert alert-ok';
    el.classList.remove('hidden');

    clearTimeout(el._toastTimer);
    el._toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, durationMs);
  }

  global.SIGOS = global.SIGOS || {};
  global.SIGOS.Utils = {
    $,
    up,
    escapeHtml,
    getTodayDDMMYYYY,
    fitAutoGrow,
    notify
  };
})(window);
/**
 * SGOS-LOBUS | Modulo Integral de Orden de Salida (js/ods.js)
 * Arquitectura: Drawer Lateral Derecho (.drawer-box) + Flujo Refacciones Tipo Telefono + Edicion en 1 Clic + Plantilla Calibrada (3.0cm)
 */
(function (global) {
  'use strict';

  const State = global.SIGOS && global.SIGOS.State;
  const Documents = global.SIGOS && global.SIGOS.Documents;

  let _activeOdsFolio = null;
  let _odsItems = [];
  let _editingRowIndex = -1;
  let _dismissedNewShortCode = '';
  let _drawersInjected = false;

  let _initialOdsSnapshot = '';

  function getCurrentOdsSnapshot() {
    return JSON.stringify({
      fecha: $('odsFechaRep') ? $('odsFechaRep').value : '',
      status: $('odsStatusSelect') ? $('odsStatusSelect').value : '',
      diag: $('odsDiagnostico') ? $('odsDiagnostico').value : '',
      rep: $('odsReparacion') ? $('odsReparacion').value : '',
      obs: $('odsObservaciones') ? $('odsObservaciones').value : '',
      items: _odsItems
    });
  }

  function requestCloseOdsEditor() {
    const editor = $('drawerOdsEditor');
    if (!editor || editor.classList.contains('hidden')) {
      closeOdsModals();
      return;
    }
    if (getCurrentOdsSnapshot() === _initialOdsSnapshot) {
      closeOdsModals();
      return;
    }
    const confirmBox = $('odsDiscardConfirmBox');
    if (confirmBox) {
      confirmBox.classList.remove('hidden');
      const btnKeep = $('btnKeepEditingOds');
      if (btnKeep) btnKeep.focus();
    }
  }


  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function up(str) {
    return String(str == null ? '' : str).toUpperCase();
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

  function notify(msg, isError) {
    if (global.SIGOS && global.SIGOS.Utils && global.SIGOS.Utils.notify) {
      global.SIGOS.Utils.notify(msg, Boolean(isError));
    }
  }

  // =========================================================================
  // 1. INYECCION DE DRAWER DERECHO ODS Y PREVIEW RAPIDO (USANDO .drawer-box)
  // =========================================================================
  function ensureOdsDrawers() {
    if (_drawersInjected && $('drawerOdsEditor') && $('drawerOdsQuickPreview')) {
      return;
    }

    const oldEditor = $('drawerOdsEditor');
    if (oldEditor && oldEditor.parentNode) oldEditor.parentNode.removeChild(oldEditor);
    const oldPreview = $('drawerOdsQuickPreview');
    if (oldPreview && oldPreview.parentNode) oldPreview.parentNode.removeChild(oldPreview);

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <div id="drawerOdsEditor" class="drawer-backdrop hidden" style="z-index:1050;">
        <div class="drawer-box" style="width:min(760px,100vw);">
          <div class="panel-header">
            <div>
              <div id="odsEditorTitle" class="panel-title">ORDEN DE SALIDA (ODS)</div>
              <span style="font-size:11.5px;color:var(--muted);">Captura tecnica, refacciones y servicios</span>
            </div>
            <button type="button" id="btnCloseOdsEditor" class="btn btn-outline btn-sm">Cerrar [ESC]</button>
          </div>

          <div id="odsDiscardConfirmBox" class="alert alert-error hidden" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>Hay cambios sin guardar en esta ODS. ¿Desea descartarlos y salir?</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="btnKeepEditingOds" class="btn btn-primary btn-sm">Seguir Editando</button>
              <button type="button" id="btnConfirmDiscardOds" class="btn btn-danger btn-sm">Descartar y Cerrar</button>
             </div>
          </div>

          <div id="odsInheritedSummary" style="background:#f8fafc;border:1px solid var(--border);border-radius:5px;padding:9px;margin-bottom:10px;font-size:12px;line-height:1.45;"></div>

          <form id="formOdsEditor">
            <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
              1. DIAGNOSTICO Y TRABAJO REALIZADO
            </div>
            <div class="grid-2">
              <div class="form-group">
                <label for="odsFechaRep">Fecha de Reparacion *</label>
                <input type="text" id="odsFechaRep" required placeholder="DD/MM/AAAA">
              </div>
              <div class="form-group">
                <label for="odsStatusSelect">Estatus de la Orden *</label>
                <select id="odsStatusSelect" required></select>
              </div>
            </div>


            <div class="form-group">
              <label for="odsDiagnostico">Diagnostico Servicio Tecnico *</label>
              <textarea id="odsDiagnostico" rows="2" class="uppercase auto-grow" required></textarea>
            </div>

            <div class="form-group">
              <label for="odsReparacion">Reparacion Realizada *</label>
              <textarea id="odsReparacion" rows="2" class="uppercase auto-grow" required></textarea>
            </div>

            <div class="form-group">
              <label for="odsObservaciones">Observaciones</label>
              <textarea id="odsObservaciones" rows="2" class="uppercase auto-grow"></textarea>
            </div>
            <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin:10px 0 8px;">
              2. REFACCIONES Y SERVICIOS (BUSQUEDA POR CLAVE CORTA / IDENTIFICADOR)
            </div>

                        <div id="odsPartCaptureBox" style="background:#f8fafc;border:1px solid var(--border);border-radius:5px;padding:9px;margin-bottom:10px;position:relative;">
              <input type="hidden" id="odsPartProvCode">
              <div class="form-group" style="margin-bottom:6px;position:relative;">
                <label for="odsPartShortCode">Clave Corta / Identificador *</label>
                <input type="text" id="odsPartShortCode" class="uppercase" autocomplete="off" placeholder="Ej. 28115, SER-CS, N412223-B3">
                <div id="odsPartSearchResults" class="hidden" style="position:absolute;left:0;right:0;top:100%;z-index:50;border:1px solid var(--primary);background:#fff;border-radius:4px;max-height:175px;overflow-y:auto;box-shadow:0 6px 16px rgba(15,23,42,.15);"></div>

                <div id="partQuickPopover" class="client-popover hidden" style="width:min(360px,92vw);left:0;right:auto;">
                  <div class="client-popover-header">
                    <span>Registrar Refaccion / Servicio Nuevo</span>
                    <button type="button" id="btnClosePartPopover" tabindex="-1" class="btn btn-outline btn-sm" style="padding:1px 6px;">X</button>
                  </div>
                  <div class="form-group">
                    <label for="popPartProvCode">Clave Proveedor (Inventario)</label>
                    <input type="text" id="popPartProvCode" class="uppercase" placeholder="Ej. MAQVARREG008">
                  </div>
                  <div class="form-group">
                    <label for="popPartShortCode">Clave Corta / Identificador *</label>
                    <input type="text" id="popPartShortCode" class="uppercase" placeholder="Ej. 28115 o SER-CS">
                  </div>
                  <div class="form-group">
                    <label for="popPartDesc">Descripcion *</label>
                    <textarea id="popPartDesc" rows="1" class="uppercase auto-grow" placeholder="DESCRIPCION COMPLETA"></textarea>
                  </div>
                  <button type="button" id="btnApplyPartPopover" class="btn btn-primary btn-sm w-full">Guardar en Catalogo y Aplicar</button>
                </div>
              </div>

              <div class="form-group" style="margin-bottom:6px;">
                <label for="odsPartDesc">Descripcion *</label>
                <textarea id="odsPartDesc" rows="1" class="uppercase auto-grow"></textarea>
              </div>

              <div style="display:grid;grid-template-columns:100px 130px 1fr;gap:8px;align-items:end;">
                <div class="form-group" style="margin-bottom:0;">
                  <label for="odsPartQty">Cantidad *</label>
                  <input type="number" id="odsPartQty" min="1" step="1" value="1">
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label for="odsPartPrice">Importe ($) *</label>
                  <input type="number" id="odsPartPrice" min="0" step="0.01" value="0">
                </div>
                <div style="display:flex;gap:6px;justify-content:flex-end;">
                  <button type="button" id="btnCancelEditRow" class="btn btn-outline btn-sm hidden">Cancelar Edicion</button>
                  <button type="button" id="btnAddOrUpdatePartRow" class="btn btn-primary btn-sm">+ Agregar a Tabla</button>
                </div>
              </div>
            </div>

            <div class="table-responsive" style="margin-bottom:12px;">
              <table class="data-table" style="min-width:560px;">
                <thead>
                  <tr>
                    <th style="width:120px;">Clave</th>
                    <th>Descripcion</th>
                    <th style="width:55px;text-align:center;">Cant</th>
                    <th style="width:95px;text-align:right;">Importe</th>
                    <th style="width:95px;text-align:right;">Subtotal</th>
                    <th style="width:74px;text-align:center;">Accion</th>
                  </tr>
                </thead>
                <tbody id="odsItemsTbody"></tbody>
                <tfoot>
                  <tr style="background:#f8fafc;">
                    <td colspan="4" style="text-align:right;font-weight:800;font-size:13px;">TOTAL GENERAL:</td>
                    <td id="odsTotalLabel" style="text-align:right;font-weight:800;font-size:13.5px;color:var(--primary);white-space:nowrap;">0,00 $</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--border);padding-top:10px;position:sticky;bottom:0;background:#fff;">
              <button type="button" id="btnCancelOdsEditor" class="btn btn-outline">Cancelar</button>
              <button type="submit" class="btn btn-success">Guardar Orden de Salida</button>
            </div>
          </form>
        </div>
      </div>

      <div id="drawerOdsQuickPreview" class="drawer-backdrop hidden" style="z-index:1050;">
        <div class="drawer-box" style="width:min(700px,100vw);">
          <div class="panel-header">
            <div id="odsQuickPreviewTitle" class="panel-title">RESUMEN ORDEN DE SALIDA</div>
            <button type="button" id="btnCloseOdsQuickPreview" class="btn btn-outline btn-sm">Cerrar [ESC]</button>
          </div>
          <div id="odsQuickPreviewBody"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:12px;border-top:1px solid var(--border);padding-top:10px;flex-wrap:wrap;">
            <span id="odsPrintHintLabel" style="font-size:11.5px;color:var(--muted);"></span>
            <div style="display:flex;gap:8px;">
              <button type="button" id="btnQuickPreviewEditOds" class="btn btn-outline btn-sm">Editar ODS</button>
              <button type="button" id="btnQuickPreviewPrintOfficial" class="btn btn-success btn-sm hidden">Imprimir Orden de Salida Oficial</button>
            </div>
          </div>
        </div>
      </div>
    `;

    while (wrapper.firstElementChild) {
      document.body.appendChild(wrapper.firstElementChild);
    }
    bindOdsDrawerEvents();
    _drawersInjected = true;
  }
  // =========================================================================
  // 2. FLUJO TIPO TELEFONO, POPOVER DE REFACCIONES Y EDICION EN 1 CLIC
  // =========================================================================
  function bindOdsDrawerEvents() {

    $('btnCloseOdsEditor').onclick = requestCloseOdsEditor;
    $('btnCancelOdsEditor').onclick = requestCloseOdsEditor;
    $('btnKeepEditingOds').onclick = function () {
      $('odsDiscardConfirmBox').classList.add('hidden');
      $('odsDiagnostico').focus();
    };
    $('btnConfirmDiscardOds').onclick = closeOdsModals;

    $('btnCloseOdsQuickPreview').onclick = closeOdsModals;

    $('odsPartShortCode').addEventListener('input', handleShortCodeLookup);
    $('odsPartShortCode').addEventListener('blur', handleShortCodeBlurPrompt);

    $('btnClosePartPopover').onclick = function () {
      _dismissedNewShortCode = up($('odsPartShortCode').value).trim();
      $('partQuickPopover').classList.add('hidden');
    };
    $('btnApplyPartPopover').onclick = handleApplyPartPopover;

    ['popPartProvCode', 'popPartShortCode', 'popPartDesc'].forEach(function (id) {
      if ($(id)) {
        $(id).addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            handleApplyPartPopover();
          }
        });
      }
    });

    $('drawerOdsEditor').addEventListener('mousedown', function (e) {
      const pop = $('partQuickPopover');
      if (pop && !pop.classList.contains('hidden')) {
        if (!pop.contains(e.target) && e.target !== $('odsPartShortCode')) {
          _dismissedNewShortCode = up($('odsPartShortCode').value).trim();
          pop.classList.add('hidden');
        }
      }
    });

    $('btnAddOrUpdatePartRow').onclick = handleAddOrUpdatePartRow;
    $('btnCancelEditRow').onclick = resetPartCaptureBar;

    ['odsPartProvCode', 'odsPartShortCode', 'odsPartDesc', 'odsPartQty', 'odsPartPrice'].forEach(function (id) {
      const el = $(id);
      if (el) {
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleAddOrUpdatePartRow();
          }
        });
      }
    });

    $('formOdsEditor').addEventListener('submit', handleSaveOdsSubmit);

    $('btnQuickPreviewEditOds').onclick = function () {
      const f = _activeOdsFolio;
      closeOdsModals();
      if (f) openOdsEditor(f);
    };
    $('btnQuickPreviewPrintOfficial').onclick = function () {
      if (_activeOdsFolio) printOrderODS(_activeOdsFolio);
    };

    ['odsDiagnostico', 'odsReparacion', 'odsObservaciones', 'odsPartDesc', 'popPartDesc'].forEach(function (id) {
      const el = $(id);
      if (el) {
        el.addEventListener('input', function () { fitAutoGrow(el); });
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' && el.rows === 1) e.preventDefault();
        });
      }
    });
  }

  function closeOdsModals() {
    if ($('drawerOdsEditor')) $('drawerOdsEditor').classList.add('hidden');
    if ($('drawerOdsQuickPreview')) $('drawerOdsQuickPreview').classList.add('hidden');
    if ($('odsPartSearchResults')) $('odsPartSearchResults').classList.add('hidden');
    if ($('partQuickPopover')) $('partQuickPopover').classList.add('hidden');
    _editingRowIndex = -1;
  }

  function resetPartCaptureBar() {
    _editingRowIndex = -1;
    _dismissedNewShortCode = '';
    $('odsPartProvCode').value = '';
    $('odsPartShortCode').value = '';
    $('odsPartDesc').value = '';
    $('odsPartQty').value = '1';
    $('odsPartPrice').value = '0';
    $('odsPartProvCode').readOnly = false;
    $('odsPartDesc').readOnly = false;
    $('odsPartDesc').tabIndex = 0;
    $('odsPartSearchResults').classList.add('hidden');
    $('partQuickPopover').classList.add('hidden');
    $('btnAddOrUpdatePartRow').textContent = '+ Agregar a Tabla';
    $('btnAddOrUpdatePartRow').className = 'btn btn-primary btn-sm';
    $('btnCancelEditRow').classList.add('hidden');
    fitAutoGrow($('odsPartDesc'));
    renderOdsItemsTable();
  }

  function handleShortCodeLookup() {
    const cleanShort = up($('odsPartShortCode').value).trim();
    const resultsBox = $('odsPartSearchResults');
    const popover = $('partQuickPopover');

    if (!cleanShort) {
      resultsBox.classList.add('hidden');
      popover.classList.add('hidden');
      if (_editingRowIndex < 0) {
        $('odsPartProvCode').value = '';
        $('odsPartDesc').value = '';
        $('odsPartProvCode').readOnly = false;
        $('odsPartDesc').readOnly = false;
        $('odsPartDesc').tabIndex = 0;
        fitAutoGrow($('odsPartDesc'));
      }
      _dismissedNewShortCode = '';
      return;
    }

    const exact = State.findPartByShortCode ? State.findPartByShortCode(cleanShort) : null;
    if (exact) {
      resultsBox.classList.add('hidden');
      popover.classList.add('hidden');
      $('odsPartProvCode').value = up(exact.provider_code);
      $('odsPartDesc').value = up(exact.description);
      $('odsPartProvCode').readOnly = true;
      $('odsPartDesc').readOnly = true;
      $('odsPartDesc').tabIndex = -1;
      fitAutoGrow($('odsPartDesc'));
      return;
    }

    if (_editingRowIndex < 0) {
      if ($('odsPartProvCode').readOnly) $('odsPartProvCode').value = '';
      if ($('odsPartDesc').readOnly) $('odsPartDesc').value = '';
      $('odsPartProvCode').readOnly = false;
      $('odsPartDesc').readOnly = false;
      $('odsPartDesc').tabIndex = 0;
      fitAutoGrow($('odsPartDesc'));
    }

    const matches = State.searchParts ? State.searchParts(cleanShort) : [];
    if (matches.length > 0) {
      resultsBox.innerHTML = '';
      matches.forEach(function (part) {
        const row = document.createElement('div');
        row.style.cssText = 'padding:6px 9px;border-bottom:1px solid #e2e8f0;cursor:pointer;font-size:12px;';
        row.innerHTML = `<div><strong>${escapeHtml(part.short_code)}</strong> <span style="color:var(--muted);">(${escapeHtml(part.provider_code)})</span></div><div>${escapeHtml(part.description)}</div>`;
        row.onmouseenter = function () { row.style.background = '#f1f5f9'; };
        row.onmouseleave = function () { row.style.background = '#fff'; };
        row.onmousedown = function (e) {
          e.preventDefault();
          $('odsPartShortCode').value = up(part.short_code);
          $('odsPartProvCode').value = up(part.provider_code);
          $('odsPartDesc').value = up(part.description);
          $('odsPartProvCode').readOnly = true;
          $('odsPartDesc').readOnly = true;
          fitAutoGrow($('odsPartDesc'));
          resultsBox.classList.add('hidden');
          $('odsPartQty').focus();
          $('odsPartQty').select();
        };
        resultsBox.appendChild(row);
      });
      resultsBox.classList.remove('hidden');
    } else {
      resultsBox.classList.add('hidden');
    }
  }

  function handleShortCodeBlurPrompt() {
    setTimeout(function () {
      const resultsBox = $('odsPartSearchResults');
      if (resultsBox) resultsBox.classList.add('hidden');

      const cleanShort = up($('odsPartShortCode').value).trim();
      if (!cleanShort || _editingRowIndex >= 0) return;

      const exact = State.findPartByShortCode ? State.findPartByShortCode(cleanShort) : null;
      if (exact) {
        $('odsPartProvCode').value = up(exact.provider_code);
        $('odsPartDesc').value = up(exact.description);
        $('odsPartProvCode').readOnly = true;
        $('odsPartDesc').readOnly = true;
        $('odsPartDesc').tabIndex = -1;
        fitAutoGrow($('odsPartDesc'));
        return;
      }

      if (_dismissedNewShortCode !== cleanShort && $('partQuickPopover')) {
        $('popPartProvCode').value = up($('odsPartProvCode').value).trim();
        $('popPartShortCode').value = cleanShort;
        $('popPartDesc').value = up($('odsPartDesc').value).trim();
        fitAutoGrow($('popPartDesc'));
        $('partQuickPopover').classList.remove('hidden');
        $('popPartProvCode').focus();
      }
    }, 150);
  }

  async function handleApplyPartPopover() {
    const prov = up($('popPartProvCode').value).trim() || 'S/C';
    const shortC = up($('popPartShortCode').value).trim();
    const desc = up($('popPartDesc').value).trim();

    if (!shortC || !desc) {
      notify('INGRESE CLAVE CORTA / IDENTIFICADOR Y DESCRIPCION.', true);
      return;
    }

    try {
      const saved = await State.upsertPartCatalog(prov, shortC, desc);
      $('odsPartProvCode').value = up(saved.provider_code);
      $('odsPartShortCode').value = up(saved.short_code);
      $('odsPartDesc').value = up(saved.description);
      $('odsPartProvCode').readOnly = true;
      $('odsPartDesc').readOnly = true;
      $('odsPartDesc').tabIndex = -1;
      fitAutoGrow($('odsPartDesc'));
      $('partQuickPopover').classList.add('hidden');
      notify('REFACCION ' + up(saved.short_code) + ' GUARDADA EN CATALOGO.');
      $('odsPartQty').focus();
      $('odsPartQty').select();
    } catch (err) {
      notify(err.message, true);
    }
  }
  function handleAddOrUpdatePartRow() {
    const prov = up($('odsPartProvCode').value).trim() || 'S/C';
    const shortC = up($('odsPartShortCode').value).trim() || prov;
    const desc = up($('odsPartDesc').value).trim();
    const qty = Math.max(1, parseFloat($('odsPartQty').value) || 0);
    const price = Math.max(0, parseFloat($('odsPartPrice').value) || 0);

    if (!desc) {
      notify('INGRESE O SELECCIONE UNA REFACCION/SERVICIO ANTES DE AGREGAR.', true);
      $('odsPartShortCode').focus();
      return;
    }

    const rowObj = {
      clave: prov,
      short_code: shortC,
      descripcion: desc,
      cant: qty,
      importe: Number(price.toFixed(2)),
      subtotal: Number((qty * price).toFixed(2))
    };

    if (_editingRowIndex >= 0 && _editingRowIndex < _odsItems.length) {
      _odsItems[_editingRowIndex] = rowObj;
      notify('PARTIDA ACTUALIZADA.');
    } else {
      _odsItems.push(rowObj);
    }

    resetPartCaptureBar();
    $('odsPartShortCode').focus();
  }

  function startEditPartRow(idx) {
    const item = _odsItems[idx];
    if (!item) return;

    _editingRowIndex = idx;
    $('odsPartProvCode').readOnly = false;
    $('odsPartDesc').readOnly = false;
    $('odsPartProvCode').value = up(item.clave);
    $('odsPartShortCode').value = up(item.short_code || item.clave);
    $('odsPartDesc').value = up(item.descripcion);
    $('odsPartQty').value = item.cant;
    $('odsPartPrice').value = item.importe;
    fitAutoGrow($('odsPartDesc'));

    $('btnAddOrUpdatePartRow').textContent = 'Actualizar Fila #' + (idx + 1);
    $('btnAddOrUpdatePartRow').className = 'btn btn-success btn-sm';
    $('btnCancelEditRow').classList.remove('hidden');

    renderOdsItemsTable();
    $('odsPartQty').focus();
    $('odsPartQty').select();
  }

  function renderOdsItemsTable() {
    const tbody = $('odsItemsTbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    let total = 0;

    if (_odsItems.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:10px;">SIN REFACCIONES NI SERVICIOS AGREGADOS AUN.</td></tr>';
      $('odsTotalLabel').textContent = State.formatCurrencyMXN(0);
      return;
    }

    _odsItems.forEach(function (item, idx) {
      const sub = Number(((Number(item.cant) || 0) * (Number(item.importe) || 0)).toFixed(2));
      item.subtotal = sub;
      total = Number((total + sub).toFixed(2));

      const tr = document.createElement('tr');
      if (idx === _editingRowIndex) tr.style.background = '#dbeafe';

      tr.innerHTML = `
        <td style="font-weight:700;white-space:nowrap;">${escapeHtml(up(item.clave))}</td>
        <td>${escapeHtml(up(item.descripcion))}</td>
        <td style="text-align:center;font-weight:600;">${escapeHtml(item.cant)}</td>
        <td style="text-align:right;white-space:nowrap;">${State.formatCurrencyMXN(item.importe)}</td>
        <td style="text-align:right;font-weight:700;white-space:nowrap;">${State.formatCurrencyMXN(sub)}</td>
        <td style="text-align:center;white-space:nowrap;">
          <button type="button" class="btn btn-outline btn-sm" data-row-act="edit" title="Editar fila" style="padding:2px 6px;margin-right:3px;">&#9998;</button>
          <button type="button" class="btn btn-danger btn-sm" data-row-act="del" title="Quitar fila" style="padding:2px 6px;">X</button>
        </td>
      `;

      const btnEdit = tr.querySelector('[data-row-act="edit"]');
      const btnDel = tr.querySelector('[data-row-act="del"]');
      if (btnEdit) btnEdit.onclick = function () { startEditPartRow(idx); };
      if (btnDel) {
        btnDel.onclick = function () {
          if (_editingRowIndex === idx) resetPartCaptureBar();
          _odsItems.splice(idx, 1);
          if (_editingRowIndex > idx) _editingRowIndex--;
          renderOdsItemsTable();
        };
      }

      tbody.appendChild(tr);
    });

    $('odsTotalLabel').textContent = State.formatCurrencyMXN(total);
  }
  function openOdsEditor(folio) {
    ensureOdsDrawers();
    const order = State.getOrderByFolio(folio);
    if (!order) {
      notify('FOLIO NO ENCONTRADO.', true);
      return;
    }

    _activeOdsFolio = order.folio;
    $('odsEditorTitle').textContent = (order.ods ? 'EDITAR ORDEN DE SALIDA — ' : 'CAPTURAR ORDEN DE SALIDA — ') + up(order.folio);
    $('odsInheritedSummary').innerHTML = `
      <div><strong>CLIENTE:</strong> ${escapeHtml(up(order.ode.nombre_cliente))} &nbsp;|&nbsp; <strong>SERVICIO:</strong> ${escapeHtml(up(order.ode.servicio))}</div>
      <div><strong>EQUIPO:</strong> ${escapeHtml(up(order.ode.marca + ' ' + order.ode.modelo_tipo + ' — ' + order.ode.descripcion))}</div>
      <div><strong>FALLA REPORTADA (ODE):</strong> ${escapeHtml(up(order.ode.falla_reportada))}</div>
    `;

    const statusSel = $('odsStatusSelect');
    const statusesList = (State && Array.isArray(State.ORDER_STATUSES)) ? State.ORDER_STATUSES : [];
    statusSel.innerHTML = '';
    statusesList.forEach(function (st) {
      if (st === 'ENTREGADO' && order.status !== 'ENTREGADO') return;
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st;
      if (st === order.status) opt.selected = true;
      statusSel.appendChild(opt);
    });
    $('odsFechaRep').value = (order.ods && order.ods.fecha_reparacion) || getTodayDDMMYYYY();

    $('odsDiagnostico').value = up((order.ods && order.ods.diagnostico_tecnico) || '');
    $('odsReparacion').value = up((order.ods && order.ods.reparacion_realizada) || '');
    $('odsObservaciones').value = up((order.ods && order.ods.observaciones) || '');

    _odsItems = (order.ods && Array.isArray(order.ods.items))
      ? order.ods.items.map(function (it) {
        return {
          clave: up(it.clave || 'S/C'),
          short_code: up(it.short_code || it.clave || ''),
          descripcion: up(it.descripcion || ''),
          cant: Number(it.cant) || 1,
          importe: Number(it.importe) || 0,
          subtotal: Number(it.subtotal) || 0
        };
      })
      : [];

    resetPartCaptureBar();
    $('drawerOdsEditor').classList.remove('hidden');

    ['odsDiagnostico', 'odsReparacion', 'odsObservaciones'].forEach(function (id) {
      fitAutoGrow($(id));
    });
    if ($('odsDiscardConfirmBox')) $('odsDiscardConfirmBox').classList.add('hidden');
    _initialOdsSnapshot = getCurrentOdsSnapshot();

    $('odsDiagnostico').focus();
  }

  async function handleSaveOdsSubmit(e) {
    e.preventDefault();
    if (!_activeOdsFolio) return;

    try {
      const chosenStatus = $('odsStatusSelect') ? $('odsStatusSelect').value : '';
      await State.saveODS(_activeOdsFolio, {
        fecha_reparacion: up($('odsFechaRep').value).trim() || getTodayDDMMYYYY(),
        nextStatus: chosenStatus,
        diagnostico_tecnico: up($('odsDiagnostico').value).trim(),
        reparacion_realizada: up($('odsReparacion').value).trim(),
        observaciones: up($('odsObservaciones').value).trim(),
        items: _odsItems.map(function (it) {
          return {
            clave: up(it.clave).trim(),
            descripcion: up(it.descripcion).trim(),
            cant: Number(it.cant) || 0,
            importe: Number(it.importe) || 0
          };
        })
      });

      const savedFolio = _activeOdsFolio;
      closeOdsModals();
      notify('ODS GUARDADA EN ' + savedFolio + (chosenStatus ? ' (' + chosenStatus + ').' : '.'));
      openOdsQuickPreview(savedFolio);
    } catch (err) {
      notify(err.message, true);
    }
  }

  // =========================================================================
  // 3. PREVIEW RAPIDO RESUMIDO (CUALQUIER ESTATUS CON ODS, SIN IMPRESION)
  // =========================================================================
  function openOdsQuickPreview(folio) {
    ensureOdsDrawers();
    const order = State.getOrderByFolio(folio);
    if (!order || !order.ods) {
      openOdsEditor(folio);
      return;
    }

    _activeOdsFolio = order.folio;
    const ods = order.ods;
    const isDelivered = order.status === 'ENTREGADO';

    $('odsQuickPreviewTitle').textContent = 'RESUMEN ORDEN DE SALIDA — ' + up(order.folio);

    let rowsHtml = '';
    if (ods.items && ods.items.length > 0) {
      ods.items.forEach(function (it) {
        rowsHtml += `
          <tr>
            <td><strong>${escapeHtml(up(it.clave))}</strong></td>
            <td>${escapeHtml(up(it.descripcion))}</td>
            <td style="text-align:center;">${escapeHtml(it.cant)}</td>
            <td style="text-align:right;">${State.formatCurrencyMXN(it.importe)}</td>
            <td style="text-align:right;font-weight:700;">${State.formatCurrencyMXN(it.subtotal)}</td>
          </tr>
        `;
      });
    } else {
      rowsHtml = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">SIN REFACCIONES REGISTRADAS (0,00 $)</td></tr>';
    }

    $('odsQuickPreviewBody').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;background:#f8fafc;border:1px solid var(--border);border-radius:4px;padding:8px;font-size:12px;margin-bottom:10px;">
        <div><strong>CLIENTE:</strong> ${escapeHtml(up(order.ode.nombre_cliente))}</div>
        <div><strong>FECHA REPARACION:</strong> ${escapeHtml(up(ods.fecha_reparacion))}</div>
        <div><strong>EQUIPO:</strong> ${escapeHtml(up(order.ode.marca + ' ' + order.ode.modelo_tipo))}</div>
        <div><strong>ESTATUS:</strong> ${escapeHtml(up(order.status))}</div>
        <div style="grid-column:1 / -1;"><strong>DESCRIPCION:</strong> ${escapeHtml(up(order.ode.descripcion))}</div>
      </div>
      <div style="margin-bottom:8px;font-size:12px;">
        <div style="font-weight:700;color:var(--primary);">DIAGNOSTICO SERVICIO TECNICO:</div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:4px;padding:6px;white-space:pre-line;">${escapeHtml(up(ods.diagnostico_tecnico))}</div>
      </div>
      <div style="margin-bottom:8px;font-size:12px;">
        <div style="font-weight:700;color:var(--primary);">REPARACION REALIZADA:</div>
        <div style="background:#fff;border:1px solid var(--border);border-radius:4px;padding:6px;white-space:pre-line;">${escapeHtml(up(ods.reparacion_realizada))}</div>
      </div>
      ${ods.observaciones ? `<div style="margin-bottom:8px;font-size:12px;"><div style="font-weight:700;color:var(--primary);">OBSERVACIONES:</div><div style="background:#fff;border:1px solid var(--border);border-radius:4px;padding:6px;white-space:pre-line;">${escapeHtml(up(ods.observaciones))}</div></div>` : ''}
      <div class="table-responsive">
        <table class="data-table" style="min-width:520px;">
          <thead><tr><th>Clave</th><th>Descripcion</th><th style="text-align:center;">Cant</th><th style="text-align:right;">Importe</th><th style="text-align:right;">Subtotal</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot><tr><td colspan="4" style="text-align:right;font-weight:800;">TOTAL:</td><td style="text-align:right;font-weight:800;color:var(--primary);">${State.formatCurrencyMXN(ods.total)}</td></tr></tfoot>
        </table>
      </div>
    `;

    const btnPrint = $('btnQuickPreviewPrintOfficial');
    const hint = $('odsPrintHintLabel');
    if (isDelivered) {
      btnPrint.classList.remove('hidden');
      hint.textContent = 'ORDEN EN ENTREGADO: IMPRESION OFICIAL HABILITADA.';
    } else {
      btnPrint.classList.add('hidden');
      hint.textContent = 'VISTA PREVIA RESUMIDA. PARA IMPRIMIR ORDEN DE SALIDA OFICIAL, CAMBIE EL ESTATUS A ENTREGADO.';
    }

    $('drawerOdsQuickPreview').classList.remove('hidden');
  }
  // =========================================================================
  // 4. DELEGACION DE IMPRESION OFICIAL AL MOTOR CENTRAL (SIGOS.Documents)
  // =========================================================================
  function printOrderODS(folio) {
    const order = State.getOrderByFolio(folio);
    if (!order || !order.ods) {
      notify('LA ORDEN ' + folio + ' AUN NO TIENE ODS REGISTRADA.', true);
      return;
    }
    if (order.status !== 'ENTREGADO') {
      notify('IMPRESION OFICIAL BLOQUEADA: LA ORDEN DEBE ESTAR EN ESTATUS ENTREGADO.', true);
      openOdsQuickPreview(folio);
      return;
    }
    if (Documents && Documents.printOrderODS) {
      Documents.printOrderODS(folio);
    }
  }

  function handleOdsIconClick(folio) {
    const order = State.getOrderByFolio(folio);
    if (!order) return;
    if (!order.ods) {
      openOdsEditor(folio);
    } else if (order.status === 'ENTREGADO') {
      printOrderODS(folio);
    } else {
      openOdsQuickPreview(folio);
    }
  }

  global.SIGOS = global.SIGOS || {};
  global.SIGOS.ODS = {
    openEditor: openOdsEditor,
    openQuickPreview: openOdsQuickPreview,
    printOrderODS: printOrderODS,
    handleOdsIconClick: handleOdsIconClick,
    closeModals: closeOdsModals,
    requestCloseEditor: requestCloseOdsEditor
  };
})(window);
/**
 * SGOS-LOBUS | Controlador Principal de Interfaz y Vista Previa (js/app.js)
 * Bloque 3 Finalizado — SEGMENTO 1 DE 5
 */
(function (global) {
  'use strict';

  const { Crypto, Storage, State, Documents } = global.SIGOS;
  const ORDER_STATUS_LIST = (State && Array.isArray(State.ORDER_STATUSES))
    ? State.ORDER_STATUSES
    : [
      'RECIBIDO',
      'EN REPARACIÓN',
      'ESPERA DE CONFIRMACIÓN',
      'ESPERA DE VALIDACIÓN DE GARANTÍA',
      'ESPERA DE REFACCIONES',
      'INCOSTEABLE',
      'REPARADO',
      'ENTREGADO'
    ];


  let _stationProfile = 'PC1';
  let _secretClicks = 0;
  let _secretClickTimer = null;
  let _dismissedNewPhone = '';
  let _dismissedNewModel = '';

  let _quickSelectedFilters = new Set();
  let _activeDetailFolio = null;
  let _popoverTargetFolio = null;


  const SVG_ICON_ODE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
  const SVG_ICON_ODS = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polyline points="9 15 11 17 15 13"/></svg>';
  const SVG_ICON_STATUS = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>';

  function $(id) { return document.getElementById(id); }
  const APP_FALLBACK_META = Object.freeze({
    version: '1.0.4',
    updated_at: '2026-12-06',
    notes: 'Reorganiza panel de Administracion en 5 pestanas y alinea enlaces DOM de catalogos'
  });

  async function renderAppVersionBadge() {
    let meta = Object.assign({}, APP_FALLBACK_META);

    try {
      const res = await fetch('manifest.json?cb=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const remote = await res.json();
        if (remote && remote.version) {
          meta.version = String(remote.version);
          meta.updated_at = remote.updated_at || meta.updated_at;
          meta.notes = remote.notes || meta.notes;
          try { localStorage.setItem('sgos_app_version', meta.version); } catch (_) { }
        }
      }
    } catch (_) {
      try {
        const savedVer = localStorage.getItem('sgos_app_version');
        if (savedVer) meta.version = savedVer;
      } catch (_) { }
    }


    const stationId = (Storage && Storage.getStationId) ? Storage.getStationId() : '';
    const shortLabel = 'v' + meta.version;
    const tooltipLines = [
      'SGOS-LOBUS ' + shortLabel,
      'Actualizado: ' + (meta.updated_at || '-'),
      'Cambios: ' + (meta.notes || 'Sin notas'),
      stationId ? ('Estación: ' + stationId) : ''
    ].filter(Boolean).join('\n');

    ['lblAppVersionAuth', 'lblAppVersionTop'].forEach(function (id) {
      const el = $(id);
      if (!el) return;
      el.textContent = shortLabel;
      el.title = tooltipLines;
    });
  }


  function showToast(msg, isError = false) {
    const el = $('globalToast');
    if (!el) return;
    el.textContent = msg;
    el.className = isError ? 'alert alert-error' : 'alert alert-ok';
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 4000);
  }

  function showAuthError(msg) {
    const el = $('authAlert');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function getTodayDDMMYYYY() {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return dd + '/' + mm + '/' + yyyy;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fitAutoGrowField(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }

  function refreshAllAutoGrowFields() {
    document.querySelectorAll('textarea.auto-grow').forEach(fitAutoGrowField);
  }


  function getStatusBadgeClass(status) {
    switch (status) {
      case 'RECIBIDO': return 'st-recibido';
      case 'EN REPARACIÓN': return 'st-reparacion';
      case 'ESPERA DE CONFIRMACIÓN': return 'st-confirmacion';
      case 'ESPERA DE VALIDACIÓN DE GARANTÍA': return 'st-garantia';
      case 'ESPERA DE REFACCIONES': return 'st-refacciones';
      case 'INCOSTEABLE': return 'st-incosteable';
      case 'REPARADO': return 'st-reparado';
      case 'ENTREGADO': return 'st-entregado';
      default: return 'st-recibido';
    }
  }


  // =========================================================================
  // 1. ARRANQUE AUTOMATICO (0-1 CLIC) Y VIGENCIA GLOBAL
  // =========================================================================
  function showAuthStep(stepId) {
    ['stepConnect', 'stepResume', 'stepInitFirst', 'stepExpiredLock', 'stepMigrateV1'].forEach(function (id) {
      const el = $(id);
      if (el) el.classList.toggle('hidden', id !== stepId);
    });
  }

  async function processConnectedDirectory() {
    $('authAlert').classList.add('hidden');
    const status = await Storage.inspectDirectoryState();

    if (!status.hasKey || !status.hasDb) {
      showAuthStep('stepInitFirst');
      if ($('initMasterPass')) $('initMasterPass').focus();
      return;
    }

    const files = Storage.getFilenames();
    const keyRes = await Storage.readLicenseFileSafe();
    try {
      const voucherApplied = await Storage.consumeRemoteVoucherIfPresent('IXC');
      const finalKeyRes = voucherApplied ? await Storage.readLicenseFileSafe() : keyRes;
      await Crypto.unlockLicenseOperational(finalKeyRes.text, 'IXC');
      const db = await Storage.loadDatabase();
      State.rebuildIndexes(db);
      enterMainWorkspace();
      if (voucherApplied) {
        showToast('Boleto de licencia aplicado (+' + voucherApplied.daysApplied + ' dias).');
      }
    } catch (err) {

      if (String(err.message) === 'LEGACY_KEY_V1') {
        showAuthStep('stepMigrateV1');
        if ($('migrateSuPass')) $('migrateSuPass').focus();
      } else if (String(err.message).includes('EXPIRADA')) {
        showAuthStep('stepExpiredLock');
        if ($('expiredSuPass')) $('expiredSuPass').focus();
      } else {
        showAuthError(err.message);
      }
    }
  }

  async function handleConnectFolder() {
    $('authAlert').classList.add('hidden');
    try {
      await Storage.connectDirectory('IXC');
      await processConnectedDirectory();
    } catch (err) {
      showAuthError(err.message);
    }
  }

  async function handleResumeFolder() {
    $('authAlert').classList.add('hidden');
    try {
      const res = await Storage.tryAutoRestoreDirectory('IXC', true);
      if (res.status === 'GRANTED') {
        await processConnectedDirectory();
      } else {
        showAuthStep('stepConnect');
        showAuthError('Autorice el acceso a la carpeta compartida para continuar.');
      }
    } catch (err) {
      showAuthError(err.message);
    }
  }

  async function handleInitializeSystem() {
    $('authAlert').classList.add('hidden');
    try {
      const pass = $('initMasterPass').value;
      const days = $('initDays').value;
      const files = Storage.getFilenames();

      const lic = await Crypto.generateLicenseFileContent({
        masterPassword: pass,
        branchCode: 'IXC',
        daysRequested: days
      });

      await Crypto.unlockLicenseOperational(lic.fileText, 'IXC');
      const initialDb = State.createInitialDatabase('IXC');
      await Storage.initializeNewSystem(lic.fileText, initialDb);

      State.rebuildIndexes(initialDb);
      enterMainWorkspace();
      showToast('Sistema inicializado. Carpeta vinculada (' + files.db + ').');
    } catch (err) {
      showAuthError(err.message);
    }
  }

  async function handleUnlockExpiredLicense() {
    $('authAlert').classList.add('hidden');
    try {
      const voucherApplied = await Storage.consumeRemoteVoucherIfPresent('IXC');
      if (voucherApplied) {
        const db = await Storage.loadDatabase();
        State.rebuildIndexes(db);
        $('expiredSuPass').value = '';
        enterMainWorkspace();
        showToast('Boleto aplicado (+' + voucherApplied.daysApplied + ' dias). Sistema desbloqueado.');
        return;
      }

      const pass = $('expiredSuPass').value;
      const days = $('expiredRenewDays').value;
      const files = Storage.getFilenames();
      const keyRes = await Storage.readTextFile(files.key);

      const updated = await Crypto.renewLicenseWithSU(keyRes.text, pass, 'IXC', days);
      await Storage.updateLicenseFile(updated.fileText);

      const db = await Storage.loadDatabase();
      State.rebuildIndexes(db);
      $('expiredSuPass').value = '';
      enterMainWorkspace();
      showToast('Vigencia extendida. Sistema desbloqueado para todas las estaciones.');
    } catch (err) {
      showAuthError(err.message);
    }
  }

  function handleGlobalExpirationKickout() {
    closeQuickSearchDrawer();
    if ($('modalOrderDetail')) $('modalOrderDetail').classList.add('hidden');
    if ($('modalSuAuth')) $('modalSuAuth').classList.add('hidden');
    if ($('modalLicenseSecret')) $('modalLicenseSecret').classList.add('hidden');
    $('viewMain').classList.add('hidden');
    $('viewAuth').classList.remove('hidden');
    showAuthStep('stepExpiredLock');
  }

  function enterMainWorkspace() {
    $('viewAuth').classList.add('hidden');
    $('viewMain').classList.remove('hidden');
    switchView('panelOdeNew');
    resetOdeForm();
    refreshPassiveViews();

    Storage.startSyncPolling(
      function (freshDb) {
        State.rebuildIndexes(freshDb);
        refreshPassiveViews();
        if ($('drawerQuickSearch') && !$('drawerQuickSearch').classList.contains('hidden')) {
          renderQuickSearchDrawer();
        }
        if (_activeDetailFolio && $('modalOrderDetail') && !$('modalOrderDetail').classList.contains('hidden')) {
          openOrderDetailModal(_activeDetailFolio);
        }
      },
      function () {
        handleGlobalExpirationKickout();
      }
    );
  }

  function switchView(panelId) {
    ['panelOdeNew', 'panelExplorerOde', 'panelExplorerOds', 'panelIncidencias', 'panelAdmin'].forEach(function (id) {
      const el = $(id);
      if (el) el.classList.toggle('hidden', id !== panelId);
    });
    if ($('btnToggleAdmin')) {
      $('btnToggleAdmin').classList.toggle('active', panelId === 'panelAdmin');
    }
    document.querySelectorAll('.side-nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.viewTarget === panelId);
    });
    if (global.SIGOS && global.SIGOS.Explorers) {
      if (panelId === 'panelExplorerOde') global.SIGOS.Explorers.renderOdeExplorer();
      if (panelId === 'panelExplorerOds') global.SIGOS.Explorers.renderOdsExplorer();
    }
    if (panelId === 'panelIncidencias' && global.SIGOS.Incidencias) {
      global.SIGOS.Incidencias.openView();
    }
    if (panelId === 'panelAdmin') {
      const br = State.getActiveBranch();
      if (br && $('adminPrefixLabel')) $('adminPrefixLabel').textContent = br.code;
      if (global.SIGOS.Incidencias && global.SIGOS.Incidencias.renderAdminTable) {
        global.SIGOS.Incidencias.renderAdminTable();
      }
    }
    refreshPassiveViews();
  }



  function refreshPassiveViews() {
    const branch = State.getActiveBranch();
    if (!branch) return;

    $('badgeBranch').textContent = branch.name;
    $('lblNextFolio').textContent = branch.code + branch.next_folio_seq;
    if ($('adminNextFolio')) $('adminNextFolio').value = branch.next_folio_seq;

    renderModelsDatalist();
    renderAdminTables();
  }

  function renderModelsDatalist() {
    const dl = $('modelsList');
    if (!dl || !State.getAllEquipmentSorted) return;
    dl.innerHTML = '';
    State.getAllEquipmentSorted().forEach(function (eq) {
      const opt = document.createElement('option');
      opt.value = eq.modelo_tipo;
      opt.label = eq.marca + ' — ' + eq.descripcion;
      dl.appendChild(opt);
    });
  }


  // =========================================================================
  // 2. FORMULARIO ODE, AUTOCOMPLETADO Y POPOVERS (CLIENTE Y MODELO)
  // =========================================================================
  function resetOdeForm() {
    $('formOde').reset();
    $('odeFechaIngreso').value = getTodayDDMMYYYY();
    $('odeClientName').readOnly = false;
    $('odeClientName').tabIndex = 0;
    $('odeMarca').readOnly = false;
    $('odeMarca').tabIndex = 0;
    $('odeDescripcion').readOnly = false;
    $('odeDescripcion').tabIndex = 0;
    $('clientQuickPopover').classList.add('hidden');
    if ($('modelQuickPopover')) $('modelQuickPopover').classList.add('hidden');
    _dismissedNewPhone = '';
    _dismissedNewModel = '';

    const sel = $('odeTecnico');
    sel.innerHTML = '';
    State.getTechnicians(true).forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.name;
      opt.textContent = t.name;
      if (t.is_default) opt.selected = true;
      sel.appendChild(opt);
    });

    if ($('odePhone')) $('odePhone').focus();
    refreshAllAutoGrowFields();
  }

  function handlePhoneLookup() {
    const phoneInput = $('odePhone');
    const cleanPhone = phoneInput.value.replace(/\D/g, '');
    const existing = State.getClientByPhone(cleanPhone);
    const nameInput = $('odeClientName');
    const popover = $('clientQuickPopover');

    let suggestBox = $('odePhoneSuggestResults');
    if (!suggestBox && phoneInput && phoneInput.parentNode) {
      suggestBox = document.createElement('div');
      suggestBox.id = 'odePhoneSuggestResults';
      suggestBox.className = 'hidden';
      suggestBox.style.cssText = 'position:absolute;left:0;right:0;top:100%;z-index:350;border:1px solid var(--primary);background:#fff;border-radius:4px;max-height:175px;overflow-y:auto;box-shadow:0 6px 16px rgba(15,23,42,.15);';
      phoneInput.parentNode.appendChild(suggestBox);
      phoneInput.addEventListener('blur', function () {
        setTimeout(function () {
          if ($('odePhoneSuggestResults')) $('odePhoneSuggestResults').classList.add('hidden');
        }, 160);
      });
    }

    if (existing) {
      if (suggestBox) suggestBox.classList.add('hidden');
      popover.classList.add('hidden');
      nameInput.value = existing.full_name;
      nameInput.readOnly = true;
      nameInput.tabIndex = -1;
      if (cleanPhone.length === 10 && $('odeModelo')) {
        $('odeModelo').focus();
      }
    } else {
      if (nameInput.readOnly) nameInput.value = '';
      nameInput.readOnly = false;
      nameInput.tabIndex = 0;

      if (cleanPhone.length >= 3 && cleanPhone.length < 10 && State.searchClientsFast) {
        const matches = State.searchClientsFast(cleanPhone);
        if (matches.length > 0 && suggestBox) {
          suggestBox.innerHTML = '';
          matches.forEach(function (cli) {
            const row = document.createElement('div');
            row.style.cssText = 'padding:6px 9px;border-bottom:1px solid #e2e8f0;cursor:pointer;font-size:12px;';
            row.innerHTML =
              '<div><strong>' + escapeHtml(cli.phone) + '</strong>' +
              (cli.alt_phone ? ' <span style="color:var(--muted);">/ ' + escapeHtml(cli.alt_phone) + '</span>' : '') +
              '</div><div>' + escapeHtml(cli.full_name) + '</div>';
            row.onmouseenter = function () { row.style.background = '#f1f5f9'; };
            row.onmouseleave = function () { row.style.background = '#fff'; };
            row.onmousedown = function (e) {
              e.preventDefault();
              phoneInput.value = cli.phone;
              nameInput.value = cli.full_name;
              nameInput.readOnly = true;
              nameInput.tabIndex = -1;
              suggestBox.classList.add('hidden');

              popover.classList.add('hidden');
              refreshAllAutoGrowFields();
              if ($('odeModelo')) $('odeModelo').focus();
            };
            suggestBox.appendChild(row);
          });
          suggestBox.classList.remove('hidden');
        } else if (suggestBox) {
          suggestBox.classList.add('hidden');
        }
      } else if (suggestBox) {
        suggestBox.classList.add('hidden');
      }

      if (cleanPhone.length >= 10 && _dismissedNewPhone !== cleanPhone) {
        $('popClientPhone').value = cleanPhone;
        $('popClientName').value = nameInput.value;
        popover.classList.remove('hidden');
      } else if (cleanPhone.length < 10) {
        popover.classList.add('hidden');
        _dismissedNewPhone = '';
      }
    }
    refreshAllAutoGrowFields();
  }


  async function handleApplyClientPopover() {
    const phone = $('popClientPhone').value.replace(/\D/g, '');
    const name = $('popClientName').value.toUpperCase().trim();

    if (!phone || !name) {
      showToast('Ingrese telefono principal y nombre completo del cliente.', true);
      return;
    }

    try {
      await State.updateClientAdmin('', phone, name, '');
      $('odePhone').value = phone;
      $('odeClientName').value = name;
      $('odeClientName').readOnly = true;
      $('odeClientName').tabIndex = -1;
      $('clientQuickPopover').classList.add('hidden');

      refreshPassiveViews();
      showToast('Cliente ' + name + ' registrado y aplicado.');
      if ($('odeModelo')) $('odeModelo').focus();
    } catch (err) {
      showToast(err.message, true);
    }

    refreshAllAutoGrowFields();
  }

  function handleModelLookup(showPromptIfNew) {
    const cleanModel = $('odeModelo').value.toUpperCase().trim();
    const existing = State.getEquipmentByModel ? State.getEquipmentByModel(cleanModel) : null;
    const brandInput = $('odeMarca');
    const descInput = $('odeDescripcion');
    const popover = $('modelQuickPopover');

    if (existing) {
      if (popover) popover.classList.add('hidden');
      brandInput.value = existing.marca;
      descInput.value = existing.descripcion;
      brandInput.readOnly = true;
      brandInput.tabIndex = -1;
      descInput.readOnly = true;
      descInput.tabIndex = -1;
      if (showPromptIfNew && $('odeSerie')) {
        $('odeSerie').focus();
      }
    } else {
      if (brandInput.readOnly) brandInput.value = '';
      if (descInput.readOnly) descInput.value = '';
      brandInput.readOnly = false;
      brandInput.tabIndex = 0;
      descInput.readOnly = false;
      descInput.tabIndex = 0;

      if (showPromptIfNew && cleanModel.length >= 3 && _dismissedNewModel !== cleanModel && popover) {
        $('popModelCode').value = cleanModel;
        $('popModelBrand').value = brandInput.value;
        $('popModelDesc').value = descInput.value;
        popover.classList.remove('hidden');
        $('popModelBrand').focus();
      } else if (popover) {
        popover.classList.add('hidden');
      }
    }
    refreshAllAutoGrowFields();
  }

  async function handleApplyModelPopover() {
    const model = $('popModelCode').value.toUpperCase().trim();
    const brand = $('popModelBrand').value.toUpperCase().trim();
    const desc = $('popModelDesc').value.toUpperCase().trim();

    if (!model || !brand || !desc) {
      showToast('Ingrese modelo, marca y descripcion del equipo.', true);
      return;
    }

    try {
      await State.upsertEquipmentCatalog('', model, brand, desc);
      $('odeModelo').value = model;
      $('odeMarca').value = brand;
      $('odeDescripcion').value = desc;
      $('odeMarca').readOnly = true;
      $('odeMarca').tabIndex = -1;
      $('odeDescripcion').readOnly = true;
      $('odeDescripcion').tabIndex = -1;
      $('modelQuickPopover').classList.add('hidden');
      refreshPassiveViews();
      showToast('Modelo ' + model + ' guardado en catalogo.');
      if ($('odeSerie')) $('odeSerie').focus();
    } catch (err) {
      showToast(err.message, true);
    }
    refreshAllAutoGrowFields();
  }

  async function handleSaveODE(e) {
    e.preventDefault();
    try {
      const order = await State.createOrderODE({
        numero_contacto: $('odePhone').value,
        telefono_adicional: '',
        nombre_cliente: $('odeClientName').value,
        fecha_ingreso: $('odeFechaIngreso').value,
        servicio: $('odeServicio').value,
        suc_venta: $('odeSucVenta').value || 'CLIENTE PARTICULAR',
        fecha_compra: $('odeFechaCompra').value,
        marca: $('odeMarca').value,
        modelo_tipo: $('odeModelo').value,
        serie: $('odeSerie').value,
        descripcion: $('odeDescripcion').value,
        distribuidor: $('odeDistribuidor').value,
        estado_fisico: $('odeEstadoFisico').value,
        falla_reportada: $('odeFalla').value,
        tecnico: $('odeTecnico').value
      });

      resetOdeForm();
      refreshPassiveViews();
      showToast('ODE ' + order.folio + ' registrada correctamente.');
      printOrderODE(order.folio);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // =========================================================================
  // 3. DELEGACION DE VISTA PREVIA (ODE / ODS) A SIGOS.Documents
  // =========================================================================
  function printOrderODE(folio) {
    if (Documents && Documents.printOrderODE) {
      Documents.printOrderODE(folio);
    }
  }

  function printOrderODS(folio) {
    const order = State.getOrderByFolio(folio);
    if (!order || !order.ods) {
      showToast('Esta orden aun no tiene ODS generada.', true);
      return;
    }
    if (Documents && Documents.printOrderODS) {
      Documents.printOrderODS(folio);
    }
  }
  // =========================================================================
  // 4. PANEL DE ADMINISTRACION (FOLIOS, TECNICOS, CLIENTES)
  // =========================================================================
  function renderAdminTables() {
    const db = State.getRawDb();
    if (!db) return;

    const techBody = $('adminTechBody');
    techBody.innerHTML = '';
    State.getTechnicians(false).forEach(function (t) {
      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + escapeHtml(t.name) + (t.is_default ? ' <strong>(Base)</strong>' : '') + '</td>' +
        '<td>' + (t.active ? 'ACTIVO' : 'INACTIVO') + '</td>' +
        '<td><button type="button" class="btn btn-outline btn-sm">' + (t.active ? 'Desactivar' : 'Activar') + '</button></td>';
      tr.querySelector('button').onclick = async function () {
        const list = State.getTechnicians(false).map(function (item) {
          return item.id === t.id ? Object.assign({}, item, { active: !item.active }) : item;
        });
        await State.updateAdminSettings({ technicians: list });
        resetOdeForm();
        refreshPassiveViews();
      };
      techBody.appendChild(tr);
    });

    const cliBody = $('adminClientsBody');
    const cliSearch = $('adminClientSearchInput');
    if (cliSearch && !cliSearch._bound) {
      cliSearch._bound = true;
      cliSearch.addEventListener('input', renderAdminTables);
    }

    const filterTerm = cliSearch ? String(cliSearch.value || '').toUpperCase().trim() : '';
    const allClients = Object.values(db.clients || {}).sort(function (a, b) {
      return (Number(b.updated_at || b.created_at || 0) - Number(a.updated_at || a.created_at || 0));
    });

    const filteredClients = allClients.filter(function (c) {
      if (!filterTerm) return true;
      const p1 = String(c.phone || '').toUpperCase();
      const p2 = String(c.alt_phone || '').toUpperCase();
      const nm = String(c.full_name || '').toUpperCase();
      return p1.includes(filterTerm) || p2.includes(filterTerm) || nm.includes(filterTerm);
    });

    const visibleClients = filterTerm ? filteredClients.slice(0, 20) : filteredClients.slice(0, 10);

    cliBody.innerHTML = '';
    if (visibleClients.length === 0) {
      cliBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--muted);">Sin clientes coincidentes.</td></tr>';
      return;
    }

    visibleClients.forEach(function (c) {
      const tr = document.createElement('tr');
      tr.innerHTML =
        '<td>' + escapeHtml(c.phone) + '</td>' +
        '<td>' + escapeHtml(c.alt_phone || '-') + '</td>' +
        '<td>' + escapeHtml(c.full_name) + '</td>' +
        '<td><button type="button" class="btn btn-outline btn-sm">Editar</button></td>';
      tr.querySelector('button').onclick = function () {
        $('adminCliPhone').value = c.phone;
        $('adminCliPhone').dataset.oldPhone = c.phone;
        $('adminCliName').value = c.full_name;
        $('adminCliAltPhone').value = c.alt_phone || '';
        if ($('btnCancelClientAdmin')) $('btnCancelClientAdmin').classList.remove('hidden');

      };
      cliBody.appendChild(tr);
    });

    if (filteredClients.length > visibleClients.length) {
      const infoTr = document.createElement('tr');
      infoTr.innerHTML = '<td colspan="4" style="text-align:center;font-size:11.5px;color:var(--muted);background:#f8fafc;">Mostrando ' + visibleClients.length + ' de ' + filteredClients.length + ' clientes. Use el buscador superior para localizar otros registros.</td>';
      cliBody.appendChild(infoTr);
    }

  }

  async function handleSaveFolioSeq() {
    try {
      await State.updateAdminSettings({ nextFolioSeq: $('adminNextFolio').value });
      refreshPassiveViews();
      showToast('Consecutivo de folio actualizado.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleAddTechnician() {
    const name = $('adminNewTechName').value.trim();
    if (!name) return;
    try {
      const list = State.getTechnicians(false).concat([
        {
          id: 'TECH-' + Date.now().toString(36).toUpperCase(),
          branch: (State.getActiveBranch() ? State.getActiveBranch().code : 'IXC'),
          name: name.toUpperCase(),
          active: true,
          is_default: false
        }
      ]);
      await State.updateAdminSettings({ technicians: list });
      $('adminNewTechName').value = '';
      resetOdeForm();
      refreshPassiveViews();
      showToast('Tecnico agregado.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleSaveClientAdmin() {
    try {
      const oldPhone = $('adminCliPhone').dataset.oldPhone || '';
      await State.updateClientAdmin(
        oldPhone,
        $('adminCliPhone').value,
        $('adminCliName').value,
        $('adminCliAltPhone').value
      );
      $('adminCliPhone').value = '';
      $('adminCliPhone').dataset.oldPhone = '';
      $('adminCliName').value = '';
      $('adminCliAltPhone').value = '';
      if ($('btnCancelClientAdmin')) $('btnCancelClientAdmin').classList.add('hidden');

      refreshPassiveViews();
      showToast('Catalogo de clientes actualizado.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // =========================================================================
  // 5. CHIPS DINAMICOS MULTISELECCION Y FILTRADO DE ORDENES
  // =========================================================================
  function renderDynamicFilterChips(containerEl, allOrders, selectedSet, onToggleCallback) {
    if (!containerEl) return;

    const statusCounts = {};
    let activeCount = 0;

    allOrders.forEach(function (o) {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
      if (o.status !== 'ENTREGADO') activeCount++;
    });

    Array.from(selectedSet).forEach(function (key) {
      if (key !== 'ACTIVE' && !statusCounts[key]) {
        selectedSet.delete(key);
      }
    });

    const chips = [];
    if (activeCount > 0) {
      chips.push({ key: 'ACTIVE', label: 'Activas (' + activeCount + ')' });
    }

    ORDER_STATUS_LIST.forEach(function (st) {
      if (statusCounts[st] > 0) {
        chips.push({ key: st, label: st + ' (' + statusCounts[st] + ')' });
      }
    });

    containerEl.innerHTML = chips.map(function (c) {
      const isSelected = selectedSet.has(c.key);
      const cls = 'filter-chip' + (isSelected ? ' active' : '');
      return '<button type="button" class="' + cls + '" data-filter-key="' + escapeHtml(c.key) + '">' + escapeHtml(c.label) + '</button>';
    }).join('');

    containerEl.querySelectorAll('.filter-chip').forEach(function (btn) {
      btn.onclick = function () {
        const key = btn.dataset.filterKey;
        if (selectedSet.has(key)) {
          selectedSet.delete(key);
        } else {
          selectedSet.add(key);
        }
        onToggleCallback();
      };
    });
  }

  function applyOrdersFilter(allOrders, searchTerm, selectedSet) {
    const q = String(searchTerm || '').toLowerCase().trim();
    const hasFilter = selectedSet.size > 0;

    return allOrders.filter(function (o) {
      if (hasFilter) {
        let matchesChip = false;
        if (selectedSet.has('ACTIVE') && o.status !== 'ENTREGADO') matchesChip = true;
        if (selectedSet.has(o.status)) matchesChip = true;
        if (!matchesChip) return false;
      }

      if (!q) return true;
      return (
        o.folio.toLowerCase().includes(q) ||
        (o.ode.nombre_cliente && o.ode.nombre_cliente.toLowerCase().includes(q)) ||
        (o.ode.numero_contacto && o.ode.numero_contacto.includes(q)) ||
        (o.ode.modelo_tipo && o.ode.modelo_tipo.toLowerCase().includes(q)) ||
        (o.ode.marca && o.ode.marca.toLowerCase().includes(q))
      );
    });
  }

  // =========================================================================
  // 6. MODAL DE EXPEDIENTE Y ENTREGA (#modalOrderDetail)
  // =========================================================================
  function openOrderDetailModal(folio) {
    const order = State.getOrderByFolio(folio);
    if (!order) return;
    _activeDetailFolio = order.folio;

    if ($('detailModalTitle')) {
      $('detailModalTitle').textContent = 'Expediente Orden ' + order.folio + ' — ' + order.ode.nombre_cliente;
    }

    const bodyEl = $('detailOrderBody');
    if (bodyEl) {
      const odsBlock = order.ods
        ? '<div class="panel" style="margin-top:10px;margin-bottom:0;background:#f8fafc;">' +
        '<div style="font-weight:700;color:var(--primary);margin-bottom:6px;">Resumen Orden de Servicio (ODS)</div>' +
        '<div class="grid-2" style="font-size:12.5px;">' +
        '<div><strong>Fecha Reparacion:</strong> ' + escapeHtml(order.ods.fecha_reparacion) + '</div>' +
        '<div><strong>Total ODS:</strong> <span style="color:var(--success);font-weight:700;">' + State.formatCurrencyMXN(order.ods.total) + '</span></div>' +
        '<div style="grid-column:1 / -1;"><strong>Diagnostico:</strong> ' + escapeHtml(order.ods.diagnostico_tecnico) + '</div>' +
        '<div style="grid-column:1 / -1;"><strong>Reparacion:</strong> ' + escapeHtml(order.ods.reparacion_realizada) + '</div>' +
        '</div>' +
        '</div>'
        : '<div style="margin-top:8px;font-size:12.5px;color:var(--muted);">Aun no se ha generado la ODS para este equipo.</div>';

      bodyEl.innerHTML =
        '<div style="margin-bottom:8px;"><span class="status-badge ' + getStatusBadgeClass(order.status) + '">' + escapeHtml(order.status) + '</span></div>' +
        '<div class="grid-2" style="font-size:12.5px;">' +
        '<div><strong>Cliente:</strong> ' + escapeHtml(order.ode.nombre_cliente) + '</div>' +
        '<div><strong>Telefono:</strong> ' + escapeHtml(order.ode.numero_contacto) + (order.ode.telefono_adicional ? ' / ' + escapeHtml(order.ode.telefono_adicional) : '') + '</div>' +
        '<div><strong>Ingreso:</strong> ' + escapeHtml(order.ode.fecha_ingreso) + ' | <strong>Servicio:</strong> ' + escapeHtml(order.ode.servicio) + '</div>' +
        '<div><strong>Equipo:</strong> ' + escapeHtml(order.ode.marca) + ' ' + escapeHtml(order.ode.modelo_tipo) + '</div>' +
        '<div><strong>Serie:</strong> ' + escapeHtml(order.ode.serie) + ' | <strong>Estado Fisico:</strong> ' + escapeHtml(order.ode.estado_fisico) + '</div>' +
        '<div><strong>Tecnico:</strong> ' + escapeHtml(order.ode.tecnico) + '</div>' +
        '<div style="grid-column:1 / -1;"><strong>Falla Reportada:</strong> ' + escapeHtml(order.ode.falla_reportada) + '</div>' +
        '</div>' +
        odsBlock;
    }

    const sel = $('detailStatusSelect');
    if (sel) {
      sel.innerHTML = '';
      ORDER_STATUS_LIST.forEach(function (st) {
        const opt = document.createElement('option');
        opt.value = st;
        opt.textContent = st;
        if (st === order.status) opt.selected = true;
        sel.appendChild(opt);
      });
    }

    const btnQuickDeliver = $('btnQuickDeliver');
    const btnPrintOds = $('btnDetailPreviewODS');

    if (order.ods) {
      if (btnQuickDeliver) btnQuickDeliver.classList.toggle('hidden', order.status === 'ENTREGADO');
      if (btnPrintOds) {
        btnPrintOds.classList.remove('hidden');
        btnPrintOds.disabled = order.status !== 'ENTREGADO';
      }
    } else {
      if (btnQuickDeliver) btnQuickDeliver.classList.add('hidden');
      if (btnPrintOds) btnPrintOds.classList.add('hidden');
    }

    $('modalOrderDetail').classList.remove('hidden');
  }

  async function handleSaveDetailStatus(forcedStatus) {
    if (!_activeDetailFolio) return;
    const sel = $('detailStatusSelect');
    const targetStatus = forcedStatus || (sel ? sel.value : null);
    if (!targetStatus) return;
    try {
      await State.updateOrderStatus(_activeDetailFolio, targetStatus);
      refreshPassiveViews();
      openOrderDetailModal(_activeDetailFolio);
      showToast('Estatus de ' + _activeDetailFolio + ' actualizado a ' + targetStatus + '.');
    } catch (err) {
      showToast(err.message, true);
    }
  }


  // =========================================================================
  // 7. CONSULTA RAPIDA [F2] (TARJETAS ORIGINALES + ICONOS DISCRETOS + POPOVER)
  // =========================================================================
  function openQuickSearchDrawer() {
    $('drawerQuickSearch').classList.remove('hidden');
    $('quickSearchInput').value = '';
    hideQuickStatusPopover();
    renderQuickSearchDrawer();
    $('quickSearchInput').focus();
  }

  function closeQuickSearchDrawer() {
    hideQuickStatusPopover();
    $('drawerQuickSearch').classList.add('hidden');
  }

  function ensureQuickStatusPopover() {
    let pop = $('quickStatusPopover');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'quickStatusPopover';
      document.body.appendChild(pop);
    }
    pop.innerHTML =
      '<div style="font-size:11px;font-weight:700;color:#475569;padding:4px 8px;border-bottom:1px solid #e2e8f0;margin-bottom:4px;">CAMBIAR ESTATUS</div>' +
      '<div id="quickStatusPopoverList" style="display:flex;flex-direction:column;gap:2px;"></div>';
    pop.classList.remove('hidden');
    pop.style.position = 'fixed';
    pop.style.zIndex = '99999';
    pop.style.background = '#ffffff';
    pop.style.border = '1px solid #cbd5e1';
    pop.style.borderRadius = '6px';
    pop.style.boxShadow = '0 8px 24px rgba(15, 23, 42, 0.25)';
    pop.style.padding = '6px';
    pop.style.minWidth = '230px';
    return pop;
  }


  function hideQuickStatusPopover() {
    _popoverTargetFolio = null;
    const pop = $('quickStatusPopover');
    if (pop) {
      pop.style.display = 'none';
      pop.classList.add('hidden');
    }
  }

  function openQuickStatusPopover(folio, anchorBtn) {
    const order = State.getOrderByFolio(folio);
    if (!order) return;
    const pop = ensureQuickStatusPopover();

    if (_popoverTargetFolio === folio && pop.style.display === 'block') {
      hideQuickStatusPopover();
      return;
    }

    _popoverTargetFolio = folio;
    const listEl = $('quickStatusPopoverList');
    listEl.innerHTML = '';

    ORDER_STATUS_LIST.forEach(function (st) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isCurrent = st === order.status;
      const requiresOds = st === 'ENTREGADO' && !order.ods;
      btn.textContent = requiresOds ? st + ' (Requiere ODS)' : st;
      btn.style.cssText =
        'text-align:left;border:none;border-radius:4px;padding:6px 8px;font-size:12px;cursor:pointer;width:100%;display:block;' +
        (isCurrent
          ? 'background:#eff6ff;color:#1d4ed8;font-weight:700;'
          : 'background:transparent;color:#0f172a;font-weight:500;');
      btn.onmouseenter = function () { if (!isCurrent) btn.style.background = '#f1f5f9'; };
      btn.onmouseleave = function () { if (!isCurrent) btn.style.background = 'transparent'; };
      btn.onclick = async function (e) {
        e.stopPropagation();
        try {
          await State.updateOrderStatus(folio, st);
          hideQuickStatusPopover();
          refreshPassiveViews();
          renderQuickSearchDrawer();
          showToast('Orden ' + folio + ' actualizada a ' + st + '.');
        } catch (err) {
          showToast(err.message, true);
        }
      };
      listEl.appendChild(btn);
    });

    pop.style.display = 'block';

    const rect = anchorBtn.getBoundingClientRect();
    const popWidth = 235;
    let left = rect.right - popWidth;
    if (left < 10) left = 10;

    let top = rect.bottom + 4;
    if (top + 260 > window.innerHeight) {
      top = Math.max(10, rect.top - 255);
    }

    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function renderQuickSearchDrawer() {
    if (!renderQuickSearchDrawer._subscribed && State && State.subscribe) {
      renderQuickSearchDrawer._subscribed = true;
      State.subscribe(function () {
        const drw = $('quickSearchDrawer');
        if (drw && !drw.classList.contains('hidden')) {
          renderQuickSearchDrawer();
        }
      });
    }

    const allOrders = State.getAllOrdersSorted();
    let chipsContainer = $('quickFilterChips');
    if (!chipsContainer && $('quickSearchInput') && $('quickSearchInput').parentNode) {
      chipsContainer = document.createElement('div');
      chipsContainer.id = 'quickFilterChips';
      chipsContainer.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 10px 0;';
      $('quickSearchInput').parentNode.insertBefore(chipsContainer, $('quickSearchInput').nextSibling);
    }
    renderDynamicFilterChips(chipsContainer, allOrders, _quickSelectedFilters, renderQuickSearchDrawer);


    const term = $('quickSearchInput') ? $('quickSearchInput').value : '';
    const matches = applyOrdersFilter(allOrders, term, _quickSelectedFilters).slice(0, 40);
    const box = $('quickSearchResults');

    if (matches.length === 0) {
      box.innerHTML = '<p style="color:var(--muted);">Sin coincidencias.</p>';
      return;
    }

    box.innerHTML = '';
    matches.forEach(function (o) {
      const card = document.createElement('div');
      card.className = 'panel quick-card';

      const odsBtnClass = o.ods ? (o.status === 'ENTREGADO' ? 'icon-green' : 'icon-blue') : '';
      const odsBtnTitle = !o.ods
        ? 'Capturar Orden de Salida (ODS)'
        : (o.status === 'ENTREGADO' ? 'Imprimir Orden de Salida Oficial' : 'Ver Resumen ODS');
      const odsBtnHtml =
        '<button type="button" class="btn-icon ' + odsBtnClass + '" data-act="ods" title="' + odsBtnTitle + '">' +
        SVG_ICON_ODS +
        '</button>';

      const reqList = Array.isArray(o.requisiciones) ? o.requisiciones : [];
      const hasPendingReq = reqList.some(function (r) { return !r.surtida; });
      const reqBtnStyle = reqList.length === 0
        ? ''
        : (hasPendingReq
          ? 'border-color:#f59e0b;background:#fffbeb;color:#b45309;'
          : 'border-color:#86efac;background:#f0fdf4;color:var(--success);');
      const reqBtnTitle = reqList.length === 0
        ? 'Requisicion / Espera de Refacciones'
        : (hasPendingReq ? 'Refacciones en espera (' + reqList.filter(function (r) { return !r.surtida; }).length + ' pendientes)' : 'Refacciones requisitadas surtidas');
      const reqBtnHtml =
        '<button type="button" class="btn-icon" data-act="req" style="' + reqBtnStyle + '" title="' + reqBtnTitle + '">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="12" cy="12" r="3"></circle>' +
        '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
        '</svg>' +
        '</button>';

      let repairedDateStr = '';
      if (o.status === 'REPARADO') {
        if (o.ods && o.ods.fecha_reparacion) {
          repairedDateStr = o.ods.fecha_reparacion;
        } else {
          const repTs = o.repaired_at || o.updated_at || o.created_at;
          if (repTs) {
            const dRep = new Date(Number(repTs));
            if (!isNaN(dRep.getTime())) {
              repairedDateStr =
                String(dRep.getDate()).padStart(2, '0') + '/' +
                String(dRep.getMonth() + 1).padStart(2, '0') + '/' +
                dRep.getFullYear();
            }
          }
        }
      }
      const statusDisplayText = repairedDateStr ? (o.status + ' (' + repairedDateStr + ')') : o.status;


      card.innerHTML =
        '<div class="quick-card-top">' +
        '<strong>' + escapeHtml(o.folio) + ' - ' + escapeHtml(o.ode.nombre_cliente) + '</strong>' +
        '<span class="status-badge ' + getStatusBadgeClass(o.status) + '">' + escapeHtml(statusDisplayText) + '</span>' +
        '</div>' +
        '<div class="quick-card-meta">' +
        'Recibido: <strong>' + escapeHtml(o.ode.fecha_ingreso || '-') + '</strong> | Tel: ' + escapeHtml(o.ode.numero_contacto) + ' | Equipo: ' + escapeHtml(o.ode.marca) + ' ' + escapeHtml(o.ode.modelo_tipo) +
        '</div>' +
        '<div class="quick-card-fault">Falla: ' + escapeHtml(o.ode.falla_reportada) + '</div>' +
        (o.ods ? '<div style="font-size:12px;color:var(--success);margin-top:4px;"><strong>ODS Total: ' + State.formatCurrencyMXN(o.ods.total) + '</strong></div>' : '') +
        '<div class="quick-card-actions">' +
        '<button type="button" class="btn-icon" data-act="ode" title="Vista previa ODE">' + SVG_ICON_ODE + '</button>' +
        odsBtnHtml +
        '<button type="button" class="btn-icon" data-act="status" title="Cambiar estatus">' + SVG_ICON_STATUS + '</button>' +
        reqBtnHtml +
        '</div>';

      card.querySelector('[data-act="ode"]').onclick = function () { printOrderODE(o.folio); };
      const btnOds = card.querySelector('[data-act="ods"]');
      if (btnOds) {
        btnOds.onclick = function (e) {
          e.stopPropagation();
          if (global.SIGOS && global.SIGOS.ODS) {
            global.SIGOS.ODS.handleOdsIconClick(o.folio);
          }
        };
      }

      card.querySelector('[data-act="status"]').onclick = function (e) {
        e.stopPropagation();
        openQuickStatusPopover(o.folio, e.currentTarget);
      };

      const btnReq = card.querySelector('[data-act="req"]');
      if (btnReq) {
        btnReq.onclick = function (e) {
          e.stopPropagation();
          if (global.SIGOS && global.SIGOS.Requisiciones) {
            global.SIGOS.Requisiciones.openDrawer(o.folio);
          }
        };
      }


      box.appendChild(card);
    });
  }

  // =========================================================================
  // 8. DISPARADOR OCULTO DE LICENCIA E INICIALIZACION SEGURA DE EVENTOS
  // =========================================================================
  function handleSecretTriggerClick() {
    _secretClicks++;
    clearTimeout(_secretClickTimer);
    _secretClickTimer = setTimeout(function () { _secretClicks = 0; }, 1500);

    if (_secretClicks >= 5) {
      _secretClicks = 0;
      const diag = Crypto.getLicenseDiagnostics();
      if (!diag) return;
      $('secretLicenseInfo').innerHTML =
        '<strong>Sucursal:</strong> ' + escapeHtml(diag.branch) + '<br>' +
        '<strong>Expira:</strong> ' + escapeHtml(diag.expiresAtFormatted) + '<br>' +
        '<strong>Tiempo Restante:</strong> ' + escapeHtml(diag.remainingText);
      $('modalLicenseSecret').classList.remove('hidden');
    }
  }

  async function handleRenewLicense() {
    try {
      const pass = $('renewMasterPass').value;
      const days = $('renewDays').value;
      const files = Storage.getFilenames();
      const keyRes = await Storage.readTextFile(files.key);

      const updated = await Crypto.renewLicenseWithSU(keyRes.text, pass, 'IXC', days);
      await Storage.updateLicenseFile(updated.fileText);

      $('renewMasterPass').value = '';
      $('modalLicenseSecret').classList.add('hidden');
      showToast('Vigencia renovada correctamente.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleConfirmSuAdmin() {
    try {
      const pass = $('suAuthPassword').value;
      const files = Storage.getFilenames();
      const keyRes = await Storage.readTextFile(files.key);
      await Crypto.verifySuperUserPassword(keyRes.text, pass);
      $('suAuthPassword').value = '';
      $('modalSuAuth').classList.add('hidden');
      switchView('panelAdmin');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleMigrateLegacyLicense() {
    $('authAlert').classList.add('hidden');
    try {
      const pass = $('migrateSuPass').value;
      if (!pass) throw new Error('Ingrese su Contrasena SU actual.');
      const keyRes = await Storage.readLicenseFileSafe();
      const updated = await Crypto.renewLicenseWithSU(keyRes.text, pass, 'IXC', 30);
      const db = await Storage.loadDatabase();
      await Storage.updateLicenseFile(updated.fileText);
      State.rebuildIndexes(db);
      $('migrateSuPass').value = '';
      enterMainWorkspace();
      showToast('Licencia actualizada a V2 con respaldo de seguridad.');
    } catch (err) {
      showAuthError(err.message);
    }
  }


  async function handleAdminLoadOrder() {
    const folio = ($('adminSearchOrderFolio').value || '').toUpperCase().trim();
    const box = $('adminOrderEditBox');
    if (!folio || !box) return;
    const order = State.getOrderByFolio(folio);
    if (!order) {
      box.classList.add('hidden');
      showToast('Folio ' + folio + ' no encontrado.', true);
      return;
    }

    box.classList.remove('hidden');
    box.innerHTML =
      '<div style="font-weight:700;color:var(--primary);margin-bottom:8px;">Editando Orden ' + escapeHtml(order.folio) + ' (' + escapeHtml(order.status) + ')</div>' +
      '<div class="grid-2">' +
      '<div class="form-group"><label>Cliente</label><input type="text" id="admEditCli" class="uppercase" value="' + escapeHtml(order.ode.nombre_cliente) + '"></div>' +
      '<div class="form-group"><label>Telefono</label><input type="tel" id="admEditTel" value="' + escapeHtml(order.ode.numero_contacto) + '"></div>' +
      '<div class="form-group"><label>Marca</label><input type="text" id="admEditMarca" class="uppercase" value="' + escapeHtml(order.ode.marca) + '"></div>' +
      '<div class="form-group"><label>Modelo</label><input type="text" id="admEditMod" class="uppercase" value="' + escapeHtml(order.ode.modelo_tipo) + '"></div>' +
      '<div class="form-group"><label>Serie</label><input type="text" id="admEditSerie" class="uppercase" value="' + escapeHtml(order.ode.serie) + '"></div>' +
      '<div class="form-group"><label>Descripcion</label><input type="text" id="admEditDesc" class="uppercase" value="' + escapeHtml(order.ode.descripcion) + '"></div>' +
      '</div>' +
      '<div class="form-group"><label>Falla Reportada</label><input type="text" id="admEditFalla" class="uppercase" value="' + escapeHtml(order.ode.falla_reportada) + '"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">' +
      '<button type="button" id="btnAdmDeleteOde" class="btn btn-danger btn-sm">Eliminar ODE</button>' +
      (order.ods ? '<button type="button" id="btnAdmDeleteOds" class="btn btn-outline btn-sm" style="border-color:#dc2626;color:#dc2626;">Borrar Solo ODS</button>' : '') +
      '<button type="button" id="btnAdmSaveOde" class="btn btn-primary btn-sm">Guardar Cambios ODE</button>' +
      '</div>';


    $('btnAdmSaveOde').onclick = async function () {
      try {
        await Storage.atomicTransaction(function (freshDb) {
          const target = freshDb.orders[order.folio];
          if (!target) throw new Error('Orden no encontrada.');
          target.ode.nombre_cliente = $('admEditCli').value.toUpperCase().trim();
          target.ode.numero_contacto = $('admEditTel').value.replace(/\D/g, '');
          target.ode.marca = $('admEditMarca').value.toUpperCase().trim();
          target.ode.modelo_tipo = $('admEditMod').value.toUpperCase().trim();
          target.ode.serie = $('admEditSerie').value.toUpperCase().trim();
          target.ode.descripcion = $('admEditDesc').value.toUpperCase().trim();
          target.ode.falla_reportada = $('admEditFalla').value.toUpperCase().trim();
          target.updated_at = Date.now();
          const p = target.ode.numero_contacto;
          if (p && freshDb.clients && freshDb.clients[p]) {
            freshDb.clients[p].full_name = target.ode.nombre_cliente;
            freshDb.clients[p].updated_at = Date.now();
          }
          const m = target.ode.modelo_tipo;
          if (m && freshDb.equipment_catalog && freshDb.equipment_catalog[m]) {
            freshDb.equipment_catalog[m].marca = target.ode.marca;
            freshDb.equipment_catalog[m].descripcion = target.ode.descripcion;
            freshDb.equipment_catalog[m].updated_at = Date.now();
          }

          return freshDb;
        });
        const reloaded = await Storage.loadDatabase();
        State.rebuildIndexes(reloaded);
        refreshPassiveViews();
        showToast('Cambios guardados en ' + order.folio + '.');
      } catch (err) {
        showToast(err.message, true);
      }
    };

    const btnDelOds = $('btnAdmDeleteOds');
    if (btnDelOds) {
      btnDelOds.onclick = async function () {
        try {
          await Storage.atomicTransaction(function (freshDb) {
            const target = freshDb.orders[order.folio];
            if (target) {
              target.ods = null;
              if (target.status === 'ENTREGADO') target.status = 'REPARADO';
              target.updated_at = Date.now();
            }
            return freshDb;
          });
          const reloaded = await Storage.loadDatabase();
          State.rebuildIndexes(reloaded);
          refreshPassiveViews();
          handleAdminLoadOrder();
          showToast('ODS eliminada de ' + order.folio + '.');
        } catch (err) {
          showToast(err.message, true);
        }
      };
    }
    const btnDelOde = $('btnAdmDeleteOde');
    if (btnDelOde) {
      btnDelOde.onclick = async function () {
        const msg =
          '¿ELIMINAR PERMANENTEMENTE LA ORDEN ' + order.folio + ' (' + order.ode.nombre_cliente + ')?\n\n' +
          'Esta accion borrara la ODE' + (order.ods ? ', su ODS' : '') + ' y sus requisiciones asociadas. No se puede deshacer.';
        if (!confirm(msg)) return;

        try {
          await State.deleteOrderODE(order.folio);
          $('adminSearchOrderFolio').value = '';
          box.innerHTML = '';
          box.classList.add('hidden');
          refreshPassiveViews();
          showToast('Orden ' + order.folio + ' eliminada permanentemente.');
        } catch (err) {
          showToast(err.message, true);
        }
      };
    }

  }

  function bindClick(id, handler) {
    const el = $(id);
    if (el) el.onclick = handler;
  }

  document.addEventListener('DOMContentLoaded', async function () {
    renderAppVersionBadge();
    try {
      const savedStation = localStorage.getItem('sgos_station');
      if (savedStation && $('stationProfileSelect')) $('stationProfileSelect').value = savedStation;
    } catch (_) { }

    // BLOQUEO DE ENTER EN ROWS === 1
    document.querySelectorAll('textarea.auto-grow').forEach(function (el) {
      el.addEventListener('input', function () { fitAutoGrowField(el); });
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && el.rows === 1) {
          e.preventDefault();
        }
      });
    });

    bindClick('btnConnectFolder', handleConnectFolder);
    bindClick('btnChangeFolder', handleConnectFolder);
    bindClick('btnResumeFolder', handleResumeFolder);
    bindClick('btnInitSystem', handleInitializeSystem);
    bindClick('btnUnlockExpired', handleUnlockExpiredLicense);
    bindClick('btnMigrateV1', handleMigrateLegacyLicense);

    bindClick('btnToggleAdmin', function () {
      const isAdminOpen = $('panelAdmin') && !$('panelAdmin').classList.contains('hidden');
      if (isAdminOpen) {
        switchView('panelOdeNew');
      } else {
        $('suAuthPassword').value = '';
        $('modalSuAuth').classList.remove('hidden');
        $('suAuthPassword').focus();
      }
    });
    bindClick('btnCloseSuAuth', function () {
      if ($('modalSuAuth')) $('modalSuAuth').classList.add('hidden');
    });
    bindClick('btnConfirmSuAuth', handleConfirmSuAdmin);
    if ($('suAuthPassword')) {
      $('suAuthPassword').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleConfirmSuAdmin();
        }
      });
    }

    bindClick('btnAdminLoadOrder', handleAdminLoadOrder);
    bindClick('btnBackToOde', function () { switchView('panelOdeNew'); });

    const adminSubNav = $('adminSubNav');
    if (adminSubNav) {
      adminSubNav.addEventListener('click', function (e) {
        const btn = e.target.closest('.admin-tab-btn');
        if (!btn) return;
        const target = btn.dataset.adminTarget;
        if (!target) return;

        adminSubNav.querySelectorAll('.admin-tab-btn').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        document.querySelectorAll('#panelAdmin .admin-tab-pane').forEach(function (pane) {
          pane.classList.toggle('hidden', pane.dataset.adminPane !== target);
        });
      });
    }


    const sideNav = $('sideNav');
    if (sideNav) {
      try {
        if (localStorage.getItem('sgos_sidenav_expanded') === '1') sideNav.classList.add('expanded');
      } catch (_) { }
      bindClick('btnToggleSideNav', function () {
        sideNav.classList.toggle('expanded');
        try {
          localStorage.setItem('sgos_sidenav_expanded', sideNav.classList.contains('expanded') ? '1' : '0');
        } catch (_) { }
      });
      document.querySelectorAll('.side-nav-item').forEach(function (btn) {
        btn.onclick = function () { switchView(btn.dataset.viewTarget); };
      });
    }


    if ($('odePhone')) {
      $('odePhone').addEventListener('input', handlePhoneLookup);
      $('odePhone').addEventListener('focus', function () {
        if ($('modelQuickPopover')) $('modelQuickPopover').classList.add('hidden');
      });
    }
    bindClick('btnApplyClientPopover', handleApplyClientPopover);
    bindClick('btnCloseClientPopover', function () {
      _dismissedNewPhone = $('odePhone') ? $('odePhone').value.replace(/\D/g, '') : '';
      if ($('clientQuickPopover')) $('clientQuickPopover').classList.add('hidden');
    });

    if ($('odeModelo')) {
      $('odeModelo').addEventListener('input', function () { handleModelLookup(false); });
      $('odeModelo').addEventListener('blur', function () { handleModelLookup(true); });
      $('odeModelo').addEventListener('focus', function () {
        if ($('clientQuickPopover')) $('clientQuickPopover').classList.add('hidden');
      });
    }
    bindClick('btnApplyModelPopover', handleApplyModelPopover);
    bindClick('btnCloseModelPopover', function () {
      _dismissedNewModel = $('odeModelo') ? $('odeModelo').value.toUpperCase().trim() : '';
      if ($('modelQuickPopover')) $('modelQuickPopover').classList.add('hidden');
    });

    ['popClientPhone', 'popClientName'].forEach(function (id) {
      if ($(id)) {
        $(id).addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            handleApplyClientPopover();
          }
        });
      }
    });

    ['popModelCode', 'popModelBrand', 'popModelDesc'].forEach(function (id) {
      if ($(id)) {
        $(id).addEventListener('keydown', function (e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            handleApplyModelPopover();
          }
        });
      }
    });

    document.addEventListener('mousedown', function (e) {
      const cliPop = $('clientQuickPopover');
      if (cliPop && !cliPop.classList.contains('hidden')) {
        if (!cliPop.contains(e.target) && e.target !== $('odePhone')) {
          _dismissedNewPhone = $('odePhone') ? $('odePhone').value.replace(/\D/g, '') : '';
          cliPop.classList.add('hidden');
        }
      }
      const modPop = $('modelQuickPopover');
      if (modPop && !modPop.classList.contains('hidden')) {
        if (!modPop.contains(e.target) && e.target !== $('odeModelo')) {
          _dismissedNewModel = $('odeModelo') ? $('odeModelo').value.toUpperCase().trim() : '';
          modPop.classList.add('hidden');
        }
      }
    });

    if ($('formOde')) $('formOde').addEventListener('submit', handleSaveODE);
    bindClick('btnClearOde', resetOdeForm);

    bindClick('btnSaveFolioSeq', handleSaveFolioSeq);
    bindClick('btnAddTech', handleAddTechnician);
    bindClick('btnSaveClientAdmin', handleSaveClientAdmin);

    bindClick('btnCancelClientAdmin', function () {
      $('adminCliPhone').value = '';
      $('adminCliPhone').dataset.oldPhone = '';
      $('adminCliName').value = '';
      $('adminCliAltPhone').value = '';
      if ($('btnCancelClientAdmin')) $('btnCancelClientAdmin').classList.add('hidden');
    });


    bindClick('btnQuickSearchF2', openQuickSearchDrawer);
    bindClick('btnCloseDrawer', closeQuickSearchDrawer);
    if ($('quickSearchInput')) $('quickSearchInput').addEventListener('input', renderQuickSearchDrawer);

    bindClick('btnCloseDetailModal', function () {
      _activeDetailFolio = null;
      if ($('modalOrderDetail')) $('modalOrderDetail').classList.add('hidden');
    });
    bindClick('btnSaveDetailStatus', function () { handleSaveDetailStatus(null); });
    bindClick('btnQuickDeliver', function () { handleSaveDetailStatus('ENTREGADO'); });
    bindClick('btnDetailPreviewODE', function () {
      if (_activeDetailFolio) printOrderODE(_activeDetailFolio);
    });
    bindClick('btnDetailPreviewODS', function () {
      if (_activeDetailFolio) printOrderODS(_activeDetailFolio);
    });

    bindClick('secretHeaderTrigger', handleSecretTriggerClick);
    bindClick('btnCloseSecretModal', function () {
      if ($('modalLicenseSecret')) $('modalLicenseSecret').classList.add('hidden');
    });
    bindClick('btnRenewLicense', handleRenewLicense);
    if ($('renewMasterPass')) {
      $('renewMasterPass').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleRenewLicense();
        }
      });
    }


    document.addEventListener('click', function (e) {
      const pop = $('quickStatusPopover');
      if (pop && pop.style.display === 'block' && !pop.contains(e.target)) {
        hideQuickStatusPopover();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'F2' && $('viewMain') && !$('viewMain').classList.contains('hidden')) {
        e.preventDefault();
        openQuickSearchDrawer();
      } else if (e.key === 'Escape') {
        const cliPop = $('clientQuickPopover');
        if (cliPop && !cliPop.classList.contains('hidden')) {
          _dismissedNewPhone = $('odePhone') ? $('odePhone').value.replace(/\D/g, '') : '';
          cliPop.classList.add('hidden');
          if ($('odeClientName')) $('odeClientName').focus();
          return;
        }
        const modPop = $('modelQuickPopover');
        if (modPop && !modPop.classList.contains('hidden')) {
          _dismissedNewModel = $('odeModelo') ? $('odeModelo').value.toUpperCase().trim() : '';
          modPop.classList.add('hidden');
          if ($('odeMarca')) $('odeMarca').focus();
          return;
        }
        const odsPartPop = $('partQuickPopover');
        if (odsPartPop && !odsPartPop.classList.contains('hidden')) {
          if ($('btnClosePartPopover')) $('btnClosePartPopover').click();
          if ($('odsPartDesc')) $('odsPartDesc').focus();
          return;
        }
        const reqPartPop = $('reqPartQuickPopover');
        if (reqPartPop && !reqPartPop.classList.contains('hidden')) {
          if ($('btnCloseReqPartPopover')) $('btnCloseReqPartPopover').click();
          if ($('reqPartDesc')) $('reqPartDesc').focus();
          return;
        }
        const incPop = $('incTypeQuickPopover');
        if (incPop && !incPop.classList.contains('hidden')) {
          if ($('btnCloseIncTypePop')) $('btnCloseIncTypePop').click();
          if ($('incTechSelect')) $('incTechSelect').focus();
          return;
        }

        const pop = $('quickStatusPopover');
        if (pop && pop.style.display === 'block') {
          hideQuickStatusPopover();
          return;
        }

        const reqEditor = $('drawerReqEditor');
        if (reqEditor && !reqEditor.classList.contains('hidden')) {
          if (global.SIGOS && global.SIGOS.Requisiciones && global.SIGOS.Requisiciones.requestClose) {
            global.SIGOS.Requisiciones.requestClose();
          }
          return;
        }

        const odsEditor = $('drawerOdsEditor');
        if (odsEditor && !odsEditor.classList.contains('hidden')) {
          if (global.SIGOS && global.SIGOS.ODS && global.SIGOS.ODS.requestCloseEditor) {
            global.SIGOS.ODS.requestCloseEditor();
          }
          return;
        }
        const odsPreview = $('drawerOdsQuickPreview');
        if (odsPreview && !odsPreview.classList.contains('hidden')) {
          if (global.SIGOS && global.SIGOS.ODS) global.SIGOS.ODS.closeModals();
          return;
        }
        closeQuickSearchDrawer();
        if ($('clientQuickPopover')) $('clientQuickPopover').classList.add('hidden');
        if ($('modelQuickPopover')) $('modelQuickPopover').classList.add('hidden');
        if ($('modalLicenseSecret')) $('modalLicenseSecret').classList.add('hidden');
        if ($('modalOrderDetail')) $('modalOrderDetail').classList.add('hidden');
        if ($('modalSuAuth')) $('modalSuAuth').classList.add('hidden');

        _activeDetailFolio = null;
      }

    });

    const autoDir = await Storage.tryAutoRestoreDirectory('IXC', false);
    if (autoDir.status === 'GRANTED') {
      await processConnectedDirectory();
    } else if (autoDir.status === 'PROMPT_NEEDED') {
      if ($('lblSavedFolderName')) $('lblSavedFolderName').textContent = autoDir.name;
      showAuthStep('stepResume');
    } else {
      showAuthStep('stepConnect');
    }

  });

  global.SIGOS.App = {
    printOrderODE,
    printOrderODS,
    openDocumentPreview: function (title, html, allowPrint) {
      if (Documents && Documents.openDocumentPreview) {
        Documents.openDocumentPreview(title, html, allowPrint);
      }
    }
  };
})(window);
/**
 * SGOS-LOBUS | Modulo de Requisicion y Espera de Refacciones (js/requisiciones.js)
 * Arquitectura: Drawer Lateral Derecho (.drawer-box) + Catalogo Compartido + Trazabilidad para Reporte Admin
 */
(function (global) {
    'use strict';

    const State = global.SIGOS && global.SIGOS.State;

    let _activeReqFolio = null;
    let _reqItems = [];
    let _dismissedNewReqCode = '';
    let _initialReqSnapshot = '';
    let _drawerInjected = false;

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
        const t = $('toastNotice');
        if (!t) {
            if (isError) alert(msg);
            return;
        }
        t.textContent = msg;
        t.style.background = isError ? '#b91c1c' : '#0f172a';
        t.classList.remove('hidden');
        clearTimeout(t._timer);
        t._timer = setTimeout(function () {
            t.classList.add('hidden');
        }, 3400);
    }

    function getCurrentReqSnapshot() {
        return JSON.stringify(_reqItems);
    }

    function closeReqDrawer() {
        if ($('drawerReqEditor')) $('drawerReqEditor').classList.add('hidden');
        if ($('reqPartSearchResults')) $('reqPartSearchResults').classList.add('hidden');
        if ($('reqPartQuickPopover')) $('reqPartQuickPopover').classList.add('hidden');
        if ($('reqDiscardConfirmBox')) $('reqDiscardConfirmBox').classList.add('hidden');
    }

    function requestCloseReqDrawer() {
        const drawer = $('drawerReqEditor');
        if (!drawer || drawer.classList.contains('hidden')) {
            closeReqDrawer();
            return;
        }
        if (getCurrentReqSnapshot() === _initialReqSnapshot) {
            closeReqDrawer();
            return;
        }
        const confirmBox = $('reqDiscardConfirmBox');
        if (confirmBox) {
            confirmBox.classList.remove('hidden');
            const btnKeep = $('btnKeepEditingReq');
            if (btnKeep) btnKeep.focus();
        }
    }

    // =========================================================================
    // 1. INYECCION DEL DRAWER DERECHO DE REQUISICION DE REFACCIONES
    // =========================================================================
    function ensureReqDrawer() {
        if (_drawerInjected && $('drawerReqEditor')) return;

        const old = $('drawerReqEditor');
        if (old && old.parentNode) old.parentNode.removeChild(old);

        const wrapper = document.createElement('div');
        wrapper.innerHTML = `
      <div id="drawerReqEditor" class="drawer-backdrop hidden" style="z-index:1060;">
        <div class="drawer-box" style="width:min(740px,100vw);">
          <div class="panel-header">
            <div>
              <div id="reqEditorTitle" class="panel-title">REQUISICION DE REFACCIONES</div>
              <span style="font-size:11.5px;color:var(--muted);">Control de piezas solicitadas y en espera de surtido</span>
            </div>
            <button type="button" id="btnCloseReqEditor" class="btn btn-outline btn-sm">Cerrar [ESC]</button>
          </div>

          <div id="reqDiscardConfirmBox" class="alert alert-error hidden" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>HAY CAMBIOS SIN GUARDAR EN LA REQUISICION. ¿DESEA DESCARTARLOS Y SALIR?</span>
            <div style="display:flex;gap:6px;">
              <button type="button" id="btnKeepEditingReq" class="btn btn-primary btn-sm">Seguir Editando</button>
              <button type="button" id="btnConfirmDiscardReq" class="btn btn-danger btn-sm">Descartar y Cerrar</button>
            </div>
          </div>

          <div id="reqInheritedSummary" style="background:#f8fafc;border:1px solid var(--border);border-radius:5px;padding:9px;margin-bottom:10px;font-size:12px;line-height:1.45;"></div>

          <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
            AGREGAR REFACCION A REQUISICION (CONECTADO A CATALOGO)
          </div>

          <div style="background:#f8fafc;border:1px solid var(--border);border-radius:5px;padding:9px;margin-bottom:10px;position:relative;">
            <input type="hidden" id="reqPartProvCode">
            <div class="grid-2">
              <div class="form-group" style="margin-bottom:6px;">
                <label for="reqFechaSolicitud">Fecha Requisicion *</label>
                <input type="text" id="reqFechaSolicitud" placeholder="DD/MM/AAAA">
              </div>
              <div class="form-group" style="margin-bottom:6px;position:relative;">
                <label for="reqPartShortCode">Clave Corta / Numero de Pieza *</label>
                <input type="text" id="reqPartShortCode" class="uppercase" autocomplete="off" placeholder="Ej. 28115, N412223-B3">
                <div id="reqPartSearchResults" class="hidden" style="position:absolute;left:0;right:0;top:100%;z-index:50;border:1px solid var(--primary);background:#fff;border-radius:4px;max-height:175px;overflow-y:auto;box-shadow:0 6px 16px rgba(15,23,42,.15);"></div>
              </div>
            </div>

            <div id="reqPartQuickPopover" class="client-popover hidden" style="width:min(360px,92vw);right:10px;left:auto;">
              <div class="client-popover-header">
                <span>Registrar Pieza Nueva en Catalogo</span>
                <button type="button" id="btnCloseReqPartPopover" tabindex="-1" class="btn btn-outline btn-sm" style="padding:1px 6px;">X</button>
              </div>

              <div class="form-group">
                <label for="popReqPartProvCode">Clave Proveedor (Inventario)</label>
                <input type="text" id="popReqPartProvCode" class="uppercase" placeholder="Ej. MAQVARREG008">
              </div>
              <div class="form-group">
                <label for="popReqPartShortCode">Clave Corta / Numero de Pieza *</label>
                <input type="text" id="popReqPartShortCode" class="uppercase" placeholder="Ej. 28115 o N412223-B3">
              </div>
              <div class="form-group">
                <label for="popReqPartDesc">Descripcion *</label>
                <textarea id="popReqPartDesc" rows="1" class="uppercase auto-grow" placeholder="DESCRIPCION COMPLETA"></textarea>
              </div>
              <button type="button" id="btnApplyReqPartPopover" class="btn btn-primary btn-sm w-full">Guardar en Catalogo y Aplicar</button>
            </div>

            <div class="form-group" style="margin-bottom:6px;">
              <label for="reqPartDesc">Descripcion *</label>
              <textarea id="reqPartDesc" rows="1" class="uppercase auto-grow"></textarea>
            </div>

            <div style="display:grid;grid-template-columns:110px 1fr;gap:8px;align-items:end;">
              <div class="form-group" style="margin-bottom:0;">
                <label for="reqPartQty">Cant. Ref. *</label>
                <input type="number" id="reqPartQty" min="1" step="1" value="1">
              </div>
              <div style="display:flex;justify-content:flex-end;">
                <button type="button" id="btnAddReqRow" class="btn btn-primary btn-sm">+ Agregar a Requisicion</button>
              </div>
            </div>
          </div>

          <div class="table-responsive" style="margin-bottom:12px;">
            <table class="data-table" style="min-width:560px;">
              <thead>
                <tr>
                  <th style="width:105px;">Fecha Req.</th>
                  <th style="width:120px;">Clave Corta</th>
                  <th>Descripcion</th>
                  <th style="width:75px;text-align:center;">Surtida</th>
                  <th style="width:65px;text-align:center;">Cant</th>
                  <th style="width:45px;text-align:center;"></th>
                </tr>
              </thead>
              <tbody id="reqItemsTbody"></tbody>
            </table>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid var(--border);padding-top:10px;position:sticky;bottom:0;background:#fff;">
            <button type="button" id="btnCancelReqEditor" class="btn btn-outline">Cancelar</button>
            <button type="button" id="btnSaveReqList" class="btn btn-success">Guardar Requisicion</button>
          </div>
        </div>
      </div>
    `;

        while (wrapper.firstElementChild) {
            document.body.appendChild(wrapper.firstElementChild);
        }
        bindReqDrawerEvents();
        _drawerInjected = true;
    }
    // =========================================================================
    // 2. BUSQUEDA EN CATALOGO, POPOVER DE ALTA RAPIDA Y GUARDADO
    // =========================================================================
    function bindReqDrawerEvents() {
        $('btnCloseReqEditor').onclick = requestCloseReqDrawer;
        $('btnCancelReqEditor').onclick = requestCloseReqDrawer;
        $('btnKeepEditingReq').onclick = function () {
            $('reqDiscardConfirmBox').classList.add('hidden');
            $('reqPartShortCode').focus();
        };
        $('btnConfirmDiscardReq').onclick = closeReqDrawer;

        $('reqPartShortCode').addEventListener('input', handleReqShortCodeLookup);
        $('reqPartShortCode').addEventListener('blur', handleReqShortCodeBlurPrompt);

        $('btnApplyReqPartPopover').onclick = handleApplyReqPartPopover;
        $('btnCloseReqPartPopover').onclick = function () {
            _dismissedNewReqCode = up($('reqPartShortCode').value).trim();
            $('reqPartQuickPopover').classList.add('hidden');
        };

        ['popReqPartProvCode', 'popReqPartShortCode', 'popReqPartDesc'].forEach(function (id) {
            if ($(id)) {
                $(id).addEventListener('keydown', function (e) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleApplyReqPartPopover();
                    }
                });
            }
        });

        $('drawerReqEditor').addEventListener('mousedown', function (e) {
            const pop = $('reqPartQuickPopover');
            if (pop && !pop.classList.contains('hidden')) {
                if (!pop.contains(e.target) && e.target !== $('reqPartShortCode')) {
                    _dismissedNewReqCode = up($('reqPartShortCode').value).trim();
                    pop.classList.add('hidden');
                }
            }
        });

        $('btnAddReqRow').onclick = handleAddReqRow;

        ['reqFechaSolicitud', 'reqPartShortCode', 'reqPartDesc', 'reqPartQty'].forEach(function (id) {
            const el = $(id);
            if (el) {
                el.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddReqRow();
                    }
                });
            }
        });

        $('btnSaveReqList').onclick = handleSaveReqSubmit;

        ['reqPartDesc', 'popReqPartDesc'].forEach(function (id) {
            const el = $(id);
            if (el) {
                el.addEventListener('input', function () { fitAutoGrow(el); });
                el.addEventListener('keydown', function (e) {
                    if (e.key === 'Enter' && el.rows === 1) e.preventDefault();
                });
            }
        });
    }

    function resetReqCaptureBar() {
        _dismissedNewReqCode = '';
        $('reqFechaSolicitud').value = getTodayDDMMYYYY();
        $('reqPartProvCode').value = '';
        $('reqPartShortCode').value = '';
        $('reqPartDesc').value = '';
        $('reqPartQty').value = '1';
        $('reqPartDesc').readOnly = false;
        $('reqPartDesc').tabIndex = 0;
        $('reqPartSearchResults').classList.add('hidden');

        $('reqPartQuickPopover').classList.add('hidden');
        fitAutoGrow($('reqPartDesc'));
    }
    function handleReqShortCodeLookup() {
        const cleanShort = up($('reqPartShortCode').value).trim();
        const resultsBox = $('reqPartSearchResults');
        const popover = $('reqPartQuickPopover');

        if (!cleanShort) {
            resultsBox.classList.add('hidden');
            popover.classList.add('hidden');
            $('reqPartProvCode').value = '';
            $('reqPartDesc').value = '';
            $('reqPartDesc').readOnly = false;
            $('reqPartDesc').tabIndex = 0;
            fitAutoGrow($('reqPartDesc'));
            _dismissedNewReqCode = '';
            return;
        }

        const exact = State.findPartByShortCode ? State.findPartByShortCode(cleanShort) : null;
        if (exact) {
            resultsBox.classList.add('hidden');
            popover.classList.add('hidden');
            $('reqPartProvCode').value = up(exact.provider_code);
            $('reqPartDesc').value = up(exact.description);
            $('reqPartDesc').readOnly = true;
            $('reqPartDesc').tabIndex = -1;
            fitAutoGrow($('reqPartDesc'));
            return;
        }

        if ($('reqPartDesc').readOnly) $('reqPartDesc').value = '';
        $('reqPartProvCode').value = '';
        $('reqPartDesc').readOnly = false;
        $('reqPartDesc').tabIndex = 0;
        fitAutoGrow($('reqPartDesc'));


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
                    $('reqPartShortCode').value = up(part.short_code);
                    $('reqPartProvCode').value = up(part.provider_code);
                    $('reqPartDesc').value = up(part.description);
                    $('reqPartDesc').readOnly = true;
                    $('reqPartDesc').tabIndex = -1;
                    fitAutoGrow($('reqPartDesc'));

                    resultsBox.classList.add('hidden');
                    $('reqPartQty').focus();
                    $('reqPartQty').select();
                };
                resultsBox.appendChild(row);
            });
            resultsBox.classList.remove('hidden');
        } else {
            resultsBox.classList.add('hidden');
        }
    }
    function handleReqShortCodeBlurPrompt() {
        setTimeout(function () {
            const resultsBox = $('reqPartSearchResults');
            if (resultsBox) resultsBox.classList.add('hidden');

            const cleanShort = up($('reqPartShortCode').value).trim();
            if (!cleanShort) return;

            const exact = State.findPartByShortCode ? State.findPartByShortCode(cleanShort) : null;
            if (exact) {
                $('reqPartProvCode').value = up(exact.provider_code);
                $('reqPartDesc').value = up(exact.description);
                $('reqPartDesc').readOnly = true;
                $('reqPartDesc').tabIndex = -1;
                fitAutoGrow($('reqPartDesc'));
                $('reqPartQty').focus();
                $('reqPartQty').select();
                return;
            }

            if (_dismissedNewReqCode !== cleanShort && $('reqPartQuickPopover')) {
                $('popReqPartProvCode').value = '';
                $('popReqPartShortCode').value = cleanShort;
                $('popReqPartDesc').value = up($('reqPartDesc').value).trim();
                fitAutoGrow($('popReqPartDesc'));
                $('reqPartQuickPopover').classList.remove('hidden');
                $('popReqPartProvCode').focus();
            }
        }, 150);
    }

    async function handleApplyReqPartPopover() {
        const prov = up($('popReqPartProvCode').value).trim() || 'S/C';
        const shortC = up($('popReqPartShortCode').value).trim();
        const desc = up($('popReqPartDesc').value).trim();

        if (!shortC || !desc) {
            notify('INGRESE CLAVE CORTA Y DESCRIPCION.', true);
            return;
        }

        try {
            const saved = await State.upsertPartCatalog(prov, shortC, desc);
            $('reqPartProvCode').value = up(saved.provider_code);
            $('reqPartShortCode').value = up(saved.short_code);
            $('reqPartDesc').value = up(saved.description);
            $('reqPartDesc').readOnly = true;
            $('reqPartDesc').tabIndex = -1;
            fitAutoGrow($('reqPartDesc'));

            $('reqPartQuickPopover').classList.add('hidden');
            notify('PIEZA ' + up(saved.short_code) + ' GUARDADA EN CATALOGO.');
            $('reqPartQty').focus();
            $('reqPartQty').select();
        } catch (err) {
            notify(err.message, true);
        }
    }

    function handleAddReqRow() {
        const fecha = up($('reqFechaSolicitud').value).trim() || getTodayDDMMYYYY();
        const shortC = up($('reqPartShortCode').value).trim();
        const prov = up($('reqPartProvCode').value).trim() || 'S/C';
        const desc = up($('reqPartDesc').value).trim();
        const qty = Math.max(1, parseInt($('reqPartQty').value, 10) || 1);

        if (!shortC || !desc) {
            notify('INGRESE O SELECCIONE UNA REFACCION ANTES DE AGREGAR.', true);
            $('reqPartShortCode').focus();
            return;
        }

        _reqItems.push({
            fecha_solicitud: fecha,
            short_code: shortC,
            provider_code: prov,
            description: desc,
            surtida: false,
            fecha_surtido: '',
            cant: qty
        });

        resetReqCaptureBar();
        renderReqItemsTable();
        $('reqPartShortCode').focus();
    }
    function renderReqItemsTable() {
        const tbody = $('reqItemsTbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (_reqItems.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:10px;">SIN REFACCIONES EN REQUISICION PARA ESTA ORDEN.</td></tr>';
            return;
        }

        _reqItems.forEach(function (item, idx) {
            const tr = document.createElement('tr');
            if (item.surtida) tr.style.background = '#f0fdf4';

            tr.innerHTML = `
        <td style="white-space:nowrap;">${escapeHtml(up(item.fecha_solicitud))}</td>
        <td style="font-weight:700;white-space:nowrap;">${escapeHtml(up(item.short_code))}</td>
        <td>${escapeHtml(up(item.description))}</td>
        <td style="text-align:center;">
          <input type="checkbox" data-req-chk="${idx}" ${item.surtida ? 'checked' : ''} style="width:16px;height:16px;cursor:pointer;" title="${item.surtida && item.fecha_surtido ? 'Surtida el ' + escapeHtml(item.fecha_surtido) : 'Marcar como surtida/instalada'}">
        </td>
        <td style="text-align:center;font-weight:700;">${escapeHtml(item.cant)}</td>
        <td style="text-align:center;">
          <button type="button" class="btn btn-danger btn-sm" data-req-del="${idx}" style="padding:2px 6px;" title="Eliminar fila">X</button>
        </td>
      `;

            const chk = tr.querySelector('[data-req-chk]');
            if (chk) {
                chk.onchange = function () {
                    item.surtida = chk.checked;
                    item.fecha_surtido = chk.checked ? (item.fecha_surtido || getTodayDDMMYYYY()) : '';
                    renderReqItemsTable();
                };
            }

            const btnDel = tr.querySelector('[data-req-del]');
            if (btnDel) {
                btnDel.onclick = function () {
                    _reqItems.splice(idx, 1);
                    renderReqItemsTable();
                };
            }

            tbody.appendChild(tr);
        });
    }

    function openRequisicionDrawer(folio) {
        ensureReqDrawer();
        const order = State.getOrderByFolio(folio);
        if (!order) {
            notify('FOLIO NO ENCONTRADO.', true);
            return;
        }

        _activeReqFolio = order.folio;
        $('reqEditorTitle').textContent = 'REQUISICION DE REFACCIONES — ' + up(order.folio);
        $('reqInheritedSummary').innerHTML = `
      <div><strong>CLIENTE:</strong> ${escapeHtml(up(order.ode.nombre_cliente))} &nbsp;|&nbsp; <strong>ESTATUS:</strong> ${escapeHtml(up(order.status))}</div>
      <div><strong>EQUIPO:</strong> ${escapeHtml(up(order.ode.marca + ' ' + order.ode.modelo_tipo + ' — ' + order.ode.descripcion))}</div>
      <div><strong>FALLA REPORTADA:</strong> ${escapeHtml(up(order.ode.falla_reportada))}</div>
    `;

        _reqItems = Array.isArray(order.requisiciones)
            ? order.requisiciones.map(function (r) {
                return {
                    fecha_solicitud: up(r.fecha_solicitud || getTodayDDMMYYYY()),
                    short_code: up(r.short_code || ''),
                    provider_code: up(r.provider_code || 'S/C'),
                    description: up(r.description || ''),
                    surtida: Boolean(r.surtida),
                    fecha_surtido: up(r.fecha_surtido || ''),
                    cant: Math.max(1, Number(r.cant) || 1)
                };
            })
            : [];

        resetReqCaptureBar();
        renderReqItemsTable();
        if ($('reqDiscardConfirmBox')) $('reqDiscardConfirmBox').classList.add('hidden');
        _initialReqSnapshot = getCurrentReqSnapshot();

        $('drawerReqEditor').classList.remove('hidden');
        $('reqPartShortCode').focus();
    }

    async function handleSaveReqSubmit() {
        if (!_activeReqFolio) return;
        try {
            await State.saveRequisiciones(_activeReqFolio, _reqItems);
            const savedFolio = _activeReqFolio;
            closeReqDrawer();
            notify('REQUISICION DE REFACCIONES GUARDADA EN ' + savedFolio + '.');
        } catch (err) {
            notify(err.message, true);
        }
    }

    // =========================================================================
    // 3. REPORTE DE RELACION DE REFACCIONES EN ADMINISTRACION (100% EN MEMORIA)
    // =========================================================================
    function ddmmyyyyToIso(str) {
        const parts = String(str || '').trim().split('/');
        if (parts.length !== 3) return '';
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }

    function populateReqReportBrands() {
        const sel = $('repReqBrand');
        if (!sel) return;
        const prev = sel.value;
        const brands = new Set(State.DEFAULT_BRANDS ? State.DEFAULT_BRANDS.map(up) : []);
        State.getAllOrdersSorted().forEach(function (o) {
            if (o.ode && o.ode.marca) brands.add(up(o.ode.marca).trim());
        });
        sel.innerHTML = '<option value="">TODAS LAS MARCAS</option>';
        Array.from(brands).sort().forEach(function (b) {
            if (!b) return;
            const opt = document.createElement('option');
            opt.value = b;
            opt.textContent = b;
            sel.appendChild(opt);
        });
        if (prev) sel.value = prev;
    }

    function getFilteredRequisicionesReport() {
        const dateType = $('repReqDateType') ? $('repReqDateType').value : 'SOLICITUD';
        const fromIso = $('repReqDateFrom') ? $('repReqDateFrom').value : '';
        const toIso = $('repReqDateTo') ? $('repReqDateTo').value : '';
        const brandFilter = $('repReqBrand') ? up($('repReqBrand').value).trim() : '';
        const statusFilter = $('repReqStatus') ? $('repReqStatus').value : '';

        const rows = [];
        State.getAllOrdersSorted().forEach(function (order) {
            const reqs = Array.isArray(order.requisiciones) ? order.requisiciones : [];
            if (reqs.length === 0) return;

            const orderBrand = up((order.ode && order.ode.marca) || '').trim();
            if (brandFilter && orderBrand !== brandFilter) return;

            reqs.forEach(function (r) {
                const isDone = Boolean(r.surtida);
                if (statusFilter === 'SURTIDA' && !isDone) return;
                if (statusFilter === 'PENDIENTE' && isDone) return;

                const solIso = ddmmyyyyToIso(r.fecha_solicitud);
                const surIso = ddmmyyyyToIso(r.fecha_surtido);

                const matchRange = function (iso) {
                    if (!fromIso && !toIso) return true;
                    if (!iso) return false;
                    if (fromIso && iso < fromIso) return false;
                    if (toIso && iso > toIso) return false;
                    return true;
                };

                let dateOk = true;
                if (dateType === 'SOLICITUD') dateOk = matchRange(solIso);
                else if (dateType === 'SURTIDO') dateOk = matchRange(surIso);
                else dateOk = matchRange(solIso) || matchRange(surIso);

                if (!dateOk) return;

                rows.push({
                    folio: up(order.folio),
                    marca: orderBrand,
                    codigo: up(r.short_code || ''),
                    descripcion: up(r.description || ''),
                    cant: Math.max(1, Number(r.cant) || 1),
                    estatus: isDone ? 'SURTIDA / INSTALADA' : 'EN ESPERA',
                    isDone: isDone,
                    fecha_solicitud: up(r.fecha_solicitud || ''),
                    fecha_surtido: isDone ? up(r.fecha_surtido || '') : 'PENDIENTE'
                });
            });
        });

        return rows;
    }

    function renderReqReportTable() {
        const tbody = $('repReqTableBody');
        const summary = $('repReqSummaryBar');
        if (!tbody) return;

        populateReqReportBrands();
        const rows = getFilteredRequisicionesReport();
        const totalPiezas = rows.reduce(function (acc, r) { return acc + r.cant; }, 0);

        if (summary) {
            summary.textContent = `REGISTROS ENCONTRADOS: ${rows.length} | TOTAL PIEZAS: ${totalPiezas}`;
        }

        if (rows.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--muted);">SIN REFACCIONES PARA LOS FILTROS SELECCIONADOS.</td></tr>';
            return;
        }

        tbody.innerHTML = rows.map(function (r) {
            const badgeCls = r.isDone ? 'st-reparado' : 'st-refacciones';
            return `
        <tr>
          <td><strong>${escapeHtml(r.folio)}</strong> <span style="font-size:11px;color:var(--muted);">(${escapeHtml(r.marca)})</span></td>
          <td><strong>${escapeHtml(r.codigo)}</strong></td>
          <td>${escapeHtml(r.descripcion)}</td>
          <td style="text-align:center;font-weight:700;">${r.cant}</td>
          <td><span class="status-badge ${badgeCls}">${escapeHtml(r.estatus)}</span></td>
          <td style="white-space:nowrap;">${escapeHtml(r.fecha_solicitud)}</td>
          <td style="white-space:nowrap;">${escapeHtml(r.fecha_surtido)}</td>
        </tr>
      `;
        }).join('');
    }

    function exportReqReportCsv() {
        const rows = getFilteredRequisicionesReport();
        if (rows.length === 0) {
            notify('NO HAY DATOS PARA EXPORTAR CON LOS FILTROS ACTUALES.', true);
            return;
        }
        const headers = ['FOLIO', 'MARCA', 'CODIGO', 'DESCRIPCION', 'CANTIDAD', 'ESTATUS', 'FECHA_SOLICITUD', 'FECHA_SURTIDO_INSTALADO'];
        const csvLines = [headers.join(',')];
        rows.forEach(function (r) {
            const line = [
                r.folio,
                r.marca,
                r.codigo,
                '"' + r.descripcion.replace(/"/g, '""') + '"',
                r.cant,
                r.estatus,
                r.fecha_solicitud,
                r.fecha_surtido
            ];
            csvLines.push(line.join(','));
        });

        const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'RELACION_REFACCIONES_' + getTodayDDMMYYYY().replace(/\//g, '-') + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    }

    function printReqReportPreview() {
        const rows = getFilteredRequisicionesReport();
        if (rows.length === 0) {
            notify('NO HAY DATOS PARA IMPRIMIR CON LOS FILTROS ACTUALES.', true);
            return;
        }
        const Documents = global.SIGOS && global.SIGOS.Documents;
        if (!Documents || !Documents.openDocumentPreview) return;

        const branch = State.getActiveBranch();
        const fromVal = $('repReqDateFrom').value || 'INICIO';
        const toVal = $('repReqDateTo').value || 'HOY';
        const totalPiezas = rows.reduce(function (acc, r) { return acc + r.cant; }, 0);

        const rowsHtml = rows.map(function (r) {
            return `
        <tr>
          <td style="border:1px solid #000;padding:4px;font-weight:700;">${escapeHtml(r.folio)}</td>
          <td style="border:1px solid #000;padding:4px;font-weight:700;">${escapeHtml(r.codigo)}</td>
          <td style="border:1px solid #000;padding:4px;">${escapeHtml(r.descripcion)}</td>
          <td style="border:1px solid #000;padding:4px;text-align:center;">${r.cant}</td>
          <td style="border:1px solid #000;padding:4px;">${escapeHtml(r.estatus)}</td>
          <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(r.fecha_solicitud)}</td>
          <td style="border:1px solid #000;padding:4px;text-align:center;">${escapeHtml(r.fecha_surtido)}</td>
        </tr>
      `;
        }).join('');

        const sheetHtml = `
      <div class="print-sheet" style="height:auto;min-height:27.94cm;overflow:visible;text-transform:uppercase;">
        <div class="p-title-main">${escapeHtml(branch ? branch.name : 'CS IXCOTEL')}</div>
        <div class="p-subtitle">RELACION DE REFACCIONES SOLICITADAS E INSTALADAS</div>
        <div style="text-align:center;font-size:8.5pt;margin-bottom:8px;">
          PERIODO: ${escapeHtml(fromVal)} AL ${escapeHtml(toVal)} &nbsp;|&nbsp; TOTAL REGISTROS: ${rows.length} &nbsp;|&nbsp; TOTAL PIEZAS: ${totalPiezas}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:7.8pt;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #000;padding:4px;">FOLIO</th>
              <th style="border:1px solid #000;padding:4px;">CODIGO</th>
              <th style="border:1px solid #000;padding:4px;">DESCRIPCION</th>
              <th style="border:1px solid #000;padding:4px;">CANT</th>
              <th style="border:1px solid #000;padding:4px;">ESTATUS</th>
              <th style="border:1px solid #000;padding:4px;">F. SOLICITUD</th>
              <th style="border:1px solid #000;padding:4px;">F. SURTIDO</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

        Documents.openDocumentPreview('Relacion_Refacciones', sheetHtml, true);
    }

    document.addEventListener('DOMContentLoaded', function () {
        if ($('btnFilterReqReport')) $('btnFilterReqReport').onclick = renderReqReportTable;
        if ($('btnExportReqCsv')) $('btnExportReqCsv').onclick = exportReqReportCsv;
        if ($('btnPrintReqReport')) $('btnPrintReqReport').onclick = printReqReportPreview;
        if (State && State.subscribe) {
            State.subscribe(function () {
                const panel = $('panelAdmin');
                if (panel && !panel.classList.contains('hidden')) renderReqReportTable();
            });
        }
        setTimeout(renderReqReportTable, 250);
    });

    // =========================================================================
    // 4. CRUD ADMINISTRATIVO DEL CATALOGO DE REFACCIONES Y SERVICIOS
    // =========================================================================
    function formatTimestampMX(ts) {
        if (!ts) return 'BASE';
        const d = new Date(Number(ts));
        if (isNaN(d.getTime())) return 'BASE';
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`;
    }

    function resetAdminPartForm() {
        if ($('adminPartEditId')) $('adminPartEditId').value = '';
        if ($('adminPartProvCode')) $('adminPartProvCode').value = '';
        if ($('adminPartShortCode')) $('adminPartShortCode').value = '';
        if ($('adminPartDesc')) $('adminPartDesc').value = '';
        if ($('btnSavePartAdmin')) $('btnSavePartAdmin').textContent = 'Guardar Refaccion';
        if ($('btnCancelPartAdmin')) $('btnCancelPartAdmin').classList.add('hidden');
    }

    function renderAdminPartsTable() {
        const tbody = $('adminPartsBody');
        if (!tbody || !State.getAllPartsSorted) return;

        const filter = $('adminPartSearchInput') ? up($('adminPartSearchInput').value).trim() : '';
        const allParts = State.getAllPartsSorted().slice().sort(function (a, b) {
            return (Number(b.updated_at || b.created_at || 0) - Number(a.updated_at || a.created_at || 0));
        });

        const filtered = allParts.filter(function (p) {
            if (!filter) return true;
            const prov = up(p.provider_code || p.code || '');
            const sc = up(p.short_code || '');
            const desc = up(p.description || '');
            return prov.includes(filter) || sc.includes(filter) || desc.includes(filter);
        });

        const list = filter ? filtered.slice(0, 20) : filtered.slice(0, 10);

        tbody.innerHTML = '';
        if (list.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--muted);">SIN REFACCIONES REGISTRADAS.</td></tr>';
            return;
        }

        list.forEach(function (p) {
            const prov = up(p.provider_code || p.code || 'S/C');
            const sc = up(p.short_code || prov);
            const desc = up(p.description || '');

            const tr = document.createElement('tr');
            tr.innerHTML = `
        <td style="white-space:nowrap;">${escapeHtml(prov)}</td>
        <td style="font-weight:700;white-space:nowrap;">${escapeHtml(sc)}</td>
        <td>${escapeHtml(desc)}</td>
        <td style="white-space:nowrap;font-size:11.5px;color:var(--muted);">${escapeHtml(formatTimestampMX(p.created_at))}</td>
        <td style="white-space:nowrap;font-size:11.5px;color:var(--muted);">${escapeHtml(formatTimestampMX(p.updated_at))}</td>
        <td style="text-align:center;white-space:nowrap;">
          <button type="button" class="btn btn-outline btn-sm" data-part-edit style="padding:2px 6px;margin-right:4px;">Editar</button>
          <button type="button" class="btn btn-danger btn-sm" data-part-del style="padding:2px 6px;">Eliminar</button>
        </td>
      `;

            tr.querySelector('[data-part-edit]').onclick = function () {
                $('adminPartEditId').value = p.id || '';
                $('adminPartProvCode').value = prov === 'S/C' ? '' : prov;
                $('adminPartShortCode').value = sc;
                $('adminPartDesc').value = desc;
                $('btnSavePartAdmin').textContent = 'Actualizar Refaccion';
                $('btnCancelPartAdmin').classList.remove('hidden');
                $('adminPartShortCode').focus();
            };

            tr.querySelector('[data-part-del]').onclick = async function () {
                if (!confirm('¿Eliminar la refaccion ' + sc + ' del catalogo?')) return;
                try {
                    await State.deletePartCatalog(p.id);
                    if ($('adminPartEditId').value === p.id) resetAdminPartForm();
                    notify('REFACCION ' + sc + ' ELIMINADA.');
                } catch (err) {
                    notify(err.message, true);
                }
            };

            tbody.appendChild(tr);
        });

        if (filtered.length > list.length) {
            const infoTr = document.createElement('tr');
            infoTr.innerHTML = `<td colspan="6" style="text-align:center;font-size:11.5px;color:var(--muted);background:#f8fafc;">Mostrando ${list.length} de ${filtered.length} refacciones. Use el buscador superior para localizar otras claves.</td>`;
            tbody.appendChild(infoTr);
        }
    }


    document.addEventListener('DOMContentLoaded', function () {
        if ($('btnSavePartAdmin')) {
            $('btnSavePartAdmin').onclick = async function () {
                const editId = $('adminPartEditId').value.trim() || null;
                const prov = up($('adminPartProvCode').value).trim() || 'S/C';
                const sc = up($('adminPartShortCode').value).trim();
                const desc = up($('adminPartDesc').value).trim();
                if (!sc || !desc) {
                    notify('CLAVE CORTA Y DESCRIPCION SON OBLIGATORIAS.', true);
                    return;
                }
                try {
                    await State.upsertPartCatalog(prov, sc, desc, editId);
                    resetAdminPartForm();
                    notify(editId ? 'REFACCION ACTUALIZADA.' : 'REFACCION GUARDADA EN CATALOGO.');
                } catch (err) {
                    notify(err.message, true);
                }
            };
        }
        if ($('btnCancelPartAdmin')) $('btnCancelPartAdmin').onclick = resetAdminPartForm;
        if ($('adminPartSearchInput')) $('adminPartSearchInput').addEventListener('input', renderAdminPartsTable);

        if (State && State.subscribe) {
            State.subscribe(function () {
                const panel = $('panelAdmin');
                if (panel && !panel.classList.contains('hidden')) renderAdminPartsTable();
            });
        }
        setTimeout(renderAdminPartsTable, 250);
    });


    global.SIGOS = global.SIGOS || {};
    global.SIGOS.Requisiciones = {
        openDrawer: openRequisicionDrawer,
        requestClose: requestCloseReqDrawer,
        closeDrawer: closeReqDrawer
    };

})(window);
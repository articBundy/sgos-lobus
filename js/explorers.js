/**
 * SGOS-LOBUS | Exploradores Maestro-Detalle de ODE y ODS (js/explorers.js)
 * Arquitectura: Vista 2 (Explorador ODE) y Vista 3 (Explorador ODS) con Paginacion y Busqueda en Vivo
 */
(function (global) {
    'use strict';

    const State = global.SIGOS && global.SIGOS.State;
    const PAGE_SIZE = 12;

    let _odeSearch = '';
    let _odeStatusFilter = '';
    let _odePage = 1;
    let _selectedOdeFolio = null;

    let _odsSearch = '';
    let _odsStatusFilter = '';
    let _odsPage = 1;
    let _selectedOdsFolio = null;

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

    function formatDateFromTs(ts, includeTime) {
        if (!ts) return '-';
        const d = new Date(Number(ts));
        if (isNaN(d.getTime())) return '-';
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const base = `${dd}/${mm}/${d.getFullYear()}`;
        if (!includeTime) return base;
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `${base} ${hh}:${mi}`;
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
    // VISTA 2: EXPLORADOR MAESTRO-DETALLE DE ORDENES DE ENTRADA (ODE)
    // =========================================================================
    function ensureOdeExplorerShell() {
        const host = $('panelExplorerOde');
        if (!host || host.dataset.ready === '1') return;

        host.innerHTML = `
      <div class="split-explorer">
        <div class="explorer-list-col">
          <div style="font-size:14px;font-weight:700;color:var(--primary);margin-bottom:8px;">
            Explorador de Ordenes de Entrada (ODE)
          </div>
          <div class="form-group" style="margin-bottom:6px;">
            <input type="text" id="expOdeSearchInput" class="uppercase" placeholder="Buscar folio, telefono, marca, modelo o cliente...">
          </div>
          <div class="form-group" style="margin-bottom:8px;">
            <select id="expOdeStatusSelect">
              <option value="">TODOS LOS ESTATUS</option>
              ${(State.ORDER_STATUSES || []).map(function (st) {
            return `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`;
        }).join('')}
            </select>
          </div>
          <div id="expOdeCountLabel" style="font-size:11.5px;color:var(--muted);margin-bottom:6px;"></div>
          <div id="expOdeListContainer"></div>
          <div id="expOdePagination" style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid var(--border);font-size:12px;"></div>
        </div>

        <div class="explorer-detail-col" id="expOdeDetailContainer">
          <div style="color:var(--muted);text-align:center;padding:30px 10px;">Seleccione una ODE del listado izquierdo para ver su expediente completo.</div>
        </div>
      </div>
    `;

        $('expOdeSearchInput').addEventListener('input', function () {
            _odeSearch = this.value;
            _odePage = 1;
            renderOdeExplorer();
        });
        $('expOdeStatusSelect').addEventListener('change', function () {
            _odeStatusFilter = this.value;
            _odePage = 1;
            renderOdeExplorer();
        });

        host.dataset.ready = '1';
    }
    function renderOdeExplorer() {
        ensureOdeExplorerShell();
        const listBox = $('expOdeListContainer');
        const detailBox = $('expOdeDetailContainer');
        const pagBox = $('expOdePagination');
        const countLbl = $('expOdeCountLabel');
        if (!listBox || !detailBox) return;

        const q = up(_odeSearch).trim();
        const filtered = State.getAllOrdersSorted().filter(function (o) {
            if (_odeStatusFilter && o.status !== _odeStatusFilter) return false;
            if (!q) return true;
            const d = o.ode || {};
            return (
                up(o.folio).includes(q) ||
                up(d.numero_contacto).includes(q) ||
                up(d.marca).includes(q) ||
                up(d.modelo_tipo).includes(q) ||
                up(d.nombre_cliente).includes(q)
            );
        });

        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        if (_odePage > totalPages) _odePage = totalPages;
        const startIdx = (_odePage - 1) * PAGE_SIZE;
        const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

        if (countLbl) {
            countLbl.textContent = `Mostrando ${pageItems.length} de ${filtered.length} ordenes`;
        }

        if (!_selectedOdeFolio || !filtered.some(function (o) { return o.folio === _selectedOdeFolio; })) {
            _selectedOdeFolio = pageItems.length > 0 ? pageItems[0].folio : null;
        }

        listBox.innerHTML = '';
        if (pageItems.length === 0) {
            listBox.innerHTML = '<div style="padding:12px;text-align:center;color:var(--muted);font-size:12.5px;">Sin ordenes coincidentes.</div>';
        } else {
            pageItems.forEach(function (o) {
                const d = o.ode || {};
                const card = document.createElement('div');
                card.className = 'exp-item-card' + (o.folio === _selectedOdeFolio ? ' selected' : '');
                card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
            <strong style="color:var(--primary);">${escapeHtml(o.folio)} - ${escapeHtml(d.nombre_cliente)}</strong>
            <span class="status-badge ${getStatusBadgeClass(o.status)}">${escapeHtml(o.status)}</span>
          </div>
          <div style="font-size:11.5px;color:var(--muted);">
            Ingreso: <strong>${escapeHtml(d.fecha_ingreso || '-')}</strong> | Tel: ${escapeHtml(d.numero_contacto)}
          </div>
          <div style="font-size:11.5px;color:var(--text);">
            ${escapeHtml(d.marca)} ${escapeHtml(d.modelo_tipo)} — ${escapeHtml(d.descripcion)}
          </div>
        `;
                card.onclick = function () {
                    _selectedOdeFolio = o.folio;
                    renderOdeExplorer();
                };
                listBox.appendChild(card);
            });
        }

        pagBox.innerHTML = `
      <button type="button" id="btnOdePrevPage" class="btn btn-outline btn-sm" ${_odePage <= 1 ? 'disabled' : ''}>&larr; Anterior</button>
      <span>Pagina ${_odePage} de ${totalPages}</span>
      <button type="button" id="btnOdeNextPage" class="btn btn-outline btn-sm" ${_odePage >= totalPages ? 'disabled' : ''}>Siguiente &rarr;</button>
    `;
        if ($('btnOdePrevPage')) $('btnOdePrevPage').onclick = function () { if (_odePage > 1) { _odePage--; renderOdeExplorer(); } };
        if ($('btnOdeNextPage')) $('btnOdeNextPage').onclick = function () { if (_odePage < totalPages) { _odePage++; renderOdeExplorer(); } };

        renderOdeDetailPane(detailBox, _selectedOdeFolio ? State.getOrderByFolio(_selectedOdeFolio) : null);
    }

    function renderOdeDetailPane(container, order) {
        if (!order) {
            container.innerHTML = '<div style="color:var(--muted);text-align:center;padding:30px 10px;">Seleccione una ODE del listado izquierdo para ver su expediente completo.</div>';
            return;
        }

        const d = order.ode || {};
        const reqs = Array.isArray(order.requisiciones) ? order.requisiciones : [];
        const repairedDate = (order.ods && order.ods.fecha_reparacion) || (order.repaired_at ? formatDateFromTs(order.repaired_at, false) : 'PENDIENTE');
        const deliveredDate = order.delivered_at ? formatDateFromTs(order.delivered_at, true) : 'PENDIENTE';

        const reqRowsHtml = reqs.length > 0
            ? reqs.map(function (r) {
                return `
            <tr>
              <td>${escapeHtml(up(r.fecha_solicitud))}</td>
              <td><strong>${escapeHtml(up(r.short_code))}</strong></td>
              <td>${escapeHtml(up(r.description))}</td>
              <td style="text-align:center;">${escapeHtml(r.cant)}</td>
              <td><span class="status-badge ${r.surtida ? 'st-reparado' : 'st-refacciones'}">${r.surtida ? 'SURTIDA (' + escapeHtml(r.fecha_surtido || '-') + ')' : 'EN ESPERA'}</span></td>
            </tr>
          `;
            }).join('')
            : '<tr><td colspan="5" style="text-align:center;color:var(--muted);">Sin refacciones solicitadas en esta orden.</td></tr>';

        container.innerHTML = `
      <div class="panel-header">
        <div>
          <span style="font-size:16px;font-weight:800;color:var(--primary);margin-right:8px;">ODE ${escapeHtml(order.folio)}</span>
          <span class="status-badge ${getStatusBadgeClass(order.status)}">${escapeHtml(order.status)}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="btnExpOdeReq" class="btn btn-outline btn-sm">Refacciones (${reqs.length})</button>
          <button type="button" id="btnExpOdeOds" class="btn btn-outline btn-sm">${order.ods ? 'Ver / Editar ODS' : 'Generar ODS'}</button>
          <button type="button" id="btnExpOdePrint" class="btn btn-primary btn-sm">Imprimir ODE</button>
        </div>
      </div>

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
        TRAZABILIDAD DE FECHAS
      </div>
      <div class="grid-2" style="background:#f8fafc;border:1px solid var(--border);border-radius:4px;padding:8px;margin-bottom:10px;font-size:12px;">
        <div><strong>Creacion en Sistema:</strong> ${escapeHtml(formatDateFromTs(order.created_at, true))}</div>
        <div><strong>Fecha Ingreso ODE:</strong> ${escapeHtml(d.fecha_ingreso || '-')}</div>
        <div><strong>Fecha Reparacion:</strong> ${escapeHtml(repairedDate)}</div>
        <div><strong>Fecha Entrega:</strong> ${escapeHtml(deliveredDate)}</div>
      </div>

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
        DATOS DEL CLIENTE Y SERVICIO
      </div>
      <div class="grid-2" style="margin-bottom:10px;font-size:12.5px;">
        <div class="form-group"><label>Cliente</label><input type="text" readonly value="${escapeHtml(d.nombre_cliente)}"></div>
        <div class="form-group"><label>Telefono Contacto</label><input type="text" readonly value="${escapeHtml(d.numero_contacto + (d.telefono_adicional ? ' / ' + d.telefono_adicional : ''))}"></div>
        <div class="form-group"><label>Tipo de Servicio</label><input type="text" readonly value="${escapeHtml(d.servicio)}"></div>
        <div class="form-group"><label>Sucursal Venta / Ticket</label><input type="text" readonly value="${escapeHtml((d.suc_venta || '-') + (d.fecha_compra ? ' | Compra: ' + d.fecha_compra : ''))}"></div>
        <div class="form-group"><label>Distribuidor</label><input type="text" readonly value="${escapeHtml(d.distribuidor || '-')}"></div>
        <div class="form-group"><label>Tecnico Asignado</label><input type="text" readonly value="${escapeHtml(d.tecnico || '-')}"></div>
      </div>

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
        DATOS DEL EQUIPO Y FALLA REPORTADA
      </div>
      <div class="grid-2" style="margin-bottom:8px;font-size:12.5px;">
        <div class="form-group"><label>Marca</label><input type="text" readonly value="${escapeHtml(d.marca)}"></div>
        <div class="form-group"><label>Modelo y Tipo</label><input type="text" readonly value="${escapeHtml(d.modelo_tipo)}"></div>
        <div class="form-group"><label>Numero de Serie</label><input type="text" readonly value="${escapeHtml(d.serie || 'NO LEGIBLE')}"></div>
        <div class="form-group"><label>Estado Fisico</label><input type="text" readonly value="${escapeHtml(d.estado_fisico || '-')}"></div>
      </div>
      <div class="form-group"><label>Descripcion del Equipo</label><input type="text" readonly value="${escapeHtml(d.descripcion)}"></div>
      <div class="form-group"><label>Falla Reportada</label><textarea rows="2" readonly>${escapeHtml(d.falla_reportada)}</textarea></div>

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin:10px 0 8px;">
        REFACCIONES SOLICITADAS / EN ESPERA (${reqs.length})
      </div>
      <div class="table-responsive">
        <table class="data-table" style="min-width:500px;">
          <thead><tr><th>Fecha Req.</th><th>Clave</th><th>Descripcion</th><th>Cant</th><th>Estatus</th></tr></thead>
          <tbody>${reqRowsHtml}</tbody>
        </table>
      </div>
    `;

        if ($('btnExpOdePrint')) $('btnExpOdePrint').onclick = function () { if (global.SIGOS.Documents) global.SIGOS.Documents.printOrderODE(order.folio); };
        if ($('btnExpOdeOds')) $('btnExpOdeOds').onclick = function () { if (global.SIGOS.ODS) global.SIGOS.ODS.handleOdsIconClick(order.folio); };
        if ($('btnExpOdeReq')) $('btnExpOdeReq').onclick = function () { if (global.SIGOS.Requisiciones) global.SIGOS.Requisiciones.openDrawer(order.folio); };
    }
    // =========================================================================
    // VISTA 3: EXPLORADOR MAESTRO-DETALLE DE ORDENES DE SALIDA (ODS)
    // =========================================================================
    function ensureOdsExplorerShell() {
        const host = $('panelExplorerOds');
        if (!host || host.dataset.ready === '1') return;

        host.innerHTML = `
      <div class="split-explorer">
        <div class="explorer-list-col">
          <div style="font-size:14px;font-weight:700;color:var(--primary);margin-bottom:8px;">
            Explorador de Ordenes de Salida (ODS)
          </div>
          <div class="form-group" style="margin-bottom:6px;">
            <input type="text" id="expOdsSearchInput" class="uppercase" placeholder="Buscar folio, telefono, marca, modelo o cliente...">
          </div>
          <div class="form-group" style="margin-bottom:8px;">
            <select id="expOdsStatusSelect">
              <option value="">TODAS CON ODS</option>
              ${(State.ORDER_STATUSES || []).map(function (st) {
            return `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`;
        }).join('')}
            </select>
          </div>
          <div id="expOdsCountLabel" style="font-size:11.5px;color:var(--muted);margin-bottom:6px;"></div>
          <div id="expOdsListContainer"></div>
          <div id="expOdsPagination" style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid var(--border);font-size:12px;"></div>
        </div>

        <div class="explorer-detail-col" id="expOdsDetailContainer">
          <div style="color:var(--muted);text-align:center;padding:30px 10px;">Seleccione una ODS del listado izquierdo para ver su detalle completo.</div>
        </div>
      </div>
    `;

        $('expOdsSearchInput').addEventListener('input', function () {
            _odsSearch = this.value;
            _odsPage = 1;
            renderOdsExplorer();
        });
        $('expOdsStatusSelect').addEventListener('change', function () {
            _odsStatusFilter = this.value;
            _odsPage = 1;
            renderOdsExplorer();
        });

        host.dataset.ready = '1';
    }

    function renderOdsExplorer() {
        ensureOdsExplorerShell();
        const listBox = $('expOdsListContainer');
        const detailBox = $('expOdsDetailContainer');
        const pagBox = $('expOdsPagination');
        const countLbl = $('expOdsCountLabel');
        if (!listBox || !detailBox) return;

        const q = up(_odsSearch).trim();
        const filtered = State.getAllOrdersSorted().filter(function (o) {
            if (!o.ods) return false;
            if (_odsStatusFilter && o.status !== _odsStatusFilter) return false;
            if (!q) return true;
            const d = o.ode || {};
            return (
                up(o.folio).includes(q) ||
                up(d.numero_contacto).includes(q) ||
                up(d.marca).includes(q) ||
                up(d.modelo_tipo).includes(q) ||
                up(d.nombre_cliente).includes(q)
            );
        });

        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        if (_odsPage > totalPages) _odsPage = totalPages;
        const startIdx = (_odsPage - 1) * PAGE_SIZE;
        const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

        if (countLbl) {
            countLbl.textContent = `Mostrando ${pageItems.length} de ${filtered.length} ordenes con ODS`;
        }

        if (!_selectedOdsFolio || !filtered.some(function (o) { return o.folio === _selectedOdsFolio; })) {
            _selectedOdsFolio = pageItems.length > 0 ? pageItems[0].folio : null;
        }

        listBox.innerHTML = '';
        if (pageItems.length === 0) {
            listBox.innerHTML = '<div style="padding:12px;text-align:center;color:var(--muted);font-size:12.5px;">Sin ordenes de salida coincidentes.</div>';
        } else {
            pageItems.forEach(function (o) {
                const d = o.ode || {};
                const card = document.createElement('div');
                card.className = 'exp-item-card' + (o.folio === _selectedOdsFolio ? ' selected' : '');
                card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
            <strong style="color:var(--primary);">${escapeHtml(o.folio)} - ${escapeHtml(d.nombre_cliente)}</strong>
            <span class="status-badge ${getStatusBadgeClass(o.status)}">${escapeHtml(o.status)}</span>
          </div>
          <div style="font-size:11.5px;color:var(--muted);">
            Reparado: <strong>${escapeHtml(o.ods.fecha_reparacion || '-')}</strong> | Total: <strong style="color:var(--success);">${State.formatCurrencyMXN(o.ods.total || 0)}</strong>
          </div>
          <div style="font-size:11.5px;color:var(--text);">
            ${escapeHtml(d.marca)} ${escapeHtml(d.modelo_tipo)} — ${escapeHtml(d.descripcion)}
          </div>
        `;
                card.onclick = function () {
                    _selectedOdsFolio = o.folio;
                    renderOdsExplorer();
                };
                listBox.appendChild(card);
            });
        }

        pagBox.innerHTML = `
      <button type="button" id="btnOdsPrevPage" class="btn btn-outline btn-sm" ${_odsPage <= 1 ? 'disabled' : ''}>&larr; Anterior</button>
      <span>Pagina ${_odsPage} de ${totalPages}</span>
      <button type="button" id="btnOdsNextPage" class="btn btn-outline btn-sm" ${_odsPage >= totalPages ? 'disabled' : ''}>Siguiente &rarr;</button>
    `;
        if ($('btnOdsPrevPage')) $('btnOdsPrevPage').onclick = function () { if (_odsPage > 1) { _odsPage--; renderOdsExplorer(); } };
        if ($('btnOdsNextPage')) $('btnOdsNextPage').onclick = function () { if (_odsPage < totalPages) { _odsPage++; renderOdsExplorer(); } };

        renderOdsDetailPane(detailBox, _selectedOdsFolio ? State.getOrderByFolio(_selectedOdsFolio) : null);
    }
    function renderOdsDetailPane(container, order) {
        if (!order || !order.ods) {
            container.innerHTML = '<div style="color:var(--muted);text-align:center;padding:30px 10px;">Seleccione una ODS del listado izquierdo para ver su detalle completo.</div>';
            return;
        }

        const d = order.ode || {};
        const ods = order.ods || {};
        const items = Array.isArray(ods.items) ? ods.items : [];
        const deliveredDate = order.delivered_at ? formatDateFromTs(order.delivered_at, true) : 'PENDIENTE';
        const isDelivered = order.status === 'ENTREGADO';
        const canQuickDeliver = order.status === 'REPARADO';

        const itemsRowsHtml = items.length > 0
            ? items.map(function (it) {
                return `
            <tr>
              <td><strong>${escapeHtml(up(it.clave))}</strong></td>
              <td>${escapeHtml(up(it.descripcion))}</td>
              <td style="text-align:center;">${escapeHtml(it.cant)}</td>
              <td style="text-align:right;white-space:nowrap;">${State.formatCurrencyMXN(it.importe)}</td>
              <td style="text-align:right;font-weight:700;white-space:nowrap;">${State.formatCurrencyMXN(it.subtotal)}</td>
            </tr>
          `;
            }).join('')
            : '<tr><td colspan="5" style="text-align:center;color:var(--muted);">Sin refacciones ni servicios registrados (0,00 $).</td></tr>';

        container.innerHTML = `
      <div class="panel-header">
        <div style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span style="font-size:16px;font-weight:800;color:var(--primary);">ODS ${escapeHtml(order.folio)}</span>
          <span class="status-badge ${getStatusBadgeClass(order.status)}">${escapeHtml(order.status)}</span>
          ${canQuickDeliver ? '<button type="button" id="btnExpOdsDeliver" class="btn btn-primary btn-sm">Marcar ENTREGADO</button>' : ''}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="btnExpOdsEdit" class="btn btn-outline btn-sm">Editar ODS</button>
          <button type="button" id="btnExpOdsPrint" class="btn btn-success btn-sm" ${isDelivered ? '' : 'disabled title="Disponible al marcar ENTREGADO"'}>Imprimir ODS Oficial</button>
        </div>
      </div>

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
        DATOS GENERALES Y FECHAS
      </div>
      <div class="grid-2" style="background:#f8fafc;border:1px solid var(--border);border-radius:4px;padding:8px;margin-bottom:10px;font-size:12px;">
        <div><strong>Cliente:</strong> ${escapeHtml(d.nombre_cliente)}</div>
        <div><strong>Telefono:</strong> ${escapeHtml(d.numero_contacto)}</div>
        <div><strong>Equipo:</strong> ${escapeHtml(d.marca)} ${escapeHtml(d.modelo_tipo)}</div>
        <div><strong>Descripcion:</strong> ${escapeHtml(d.descripcion)}</div>
        <div><strong>Fecha Ingreso ODE:</strong> ${escapeHtml(d.fecha_ingreso || '-')}</div>
        <div><strong>Fecha Reparacion ODS:</strong> ${escapeHtml(ods.fecha_reparacion || '-')}</div>
        <div><strong>Tecnico Reparacion:</strong> ${escapeHtml(d.tecnico || '-')}</div>
        <div><strong>Fecha Entrega:</strong> ${escapeHtml(deliveredDate)}</div>
      </div>

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin-bottom:8px;">
        DIAGNOSTICO, REPARACION Y OBSERVACIONES
      </div>
      <div class="form-group"><label>Diagnostico Servicio Tecnico</label><textarea rows="2" readonly>${escapeHtml(up(ods.diagnostico_tecnico))}</textarea></div>
      <div class="form-group"><label>Reparacion Realizada</label><textarea rows="2" readonly>${escapeHtml(up(ods.reparacion_realizada))}</textarea></div>
      ${ods.observaciones ? `<div class="form-group"><label>Observaciones</label><textarea rows="2" readonly>${escapeHtml(up(ods.observaciones))}</textarea></div>` : ''}

      <div style="font-size:11px;font-weight:800;color:var(--primary);background:#e2e8f0;padding:4px 8px;border-radius:3px;margin:10px 0 8px;">
        REFACCIONES Y SERVICIOS APLICADOS (${items.length})
      </div>
      <div class="table-responsive">
        <table class="data-table" style="min-width:520px;">
          <thead>
            <tr>
              <th>Clave</th>
              <th>Descripcion</th>
              <th style="text-align:center;">Cant</th>
              <th style="text-align:right;">Importe</th>
              <th style="text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>${itemsRowsHtml}</tbody>
          <tfoot>
            <tr style="background:#f8fafc;">
              <td colspan="4" style="text-align:right;font-weight:800;">TOTAL GENERAL:</td>
              <td style="text-align:right;font-weight:800;color:var(--primary);white-space:nowrap;">${State.formatCurrencyMXN(ods.total || 0)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;

        if ($('btnExpOdsDeliver')) {
            $('btnExpOdsDeliver').onclick = async function () {
                try {
                    await State.updateOrderStatus(order.folio, 'ENTREGADO');
                    if (global.SIGOS && global.SIGOS.Utils && global.SIGOS.Utils.notify) {
                        global.SIGOS.Utils.notify('ORDEN ' + order.folio + ' MARCADA COMO ENTREGADA.');
                    }
                } catch (err) {
                    if (global.SIGOS && global.SIGOS.Utils && global.SIGOS.Utils.notify) {
                        global.SIGOS.Utils.notify(err.message, true);
                    }
                }
            };
        }
        if ($('btnExpOdsEdit')) $('btnExpOdsEdit').onclick = function () { if (global.SIGOS.ODS) global.SIGOS.ODS.openEditor(order.folio); };
        if ($('btnExpOdsPrint')) $('btnExpOdsPrint').onclick = function () { if (global.SIGOS.ODS) global.SIGOS.ODS.printOrderODS(order.folio); };
    }

    document.addEventListener('DOMContentLoaded', function () {
        if (State && State.subscribe) {
            State.subscribe(function () {
                if ($('panelExplorerOde') && !$('panelExplorerOde').classList.contains('hidden')) {
                    renderOdeExplorer();
                }
                if ($('panelExplorerOds') && !$('panelExplorerOds').classList.contains('hidden')) {
                    renderOdsExplorer();
                }
            });
        }
    });

    global.SIGOS = global.SIGOS || {};
    global.SIGOS.Explorers = {
        renderOdeExplorer: renderOdeExplorer,
        renderOdsExplorer: renderOdsExplorer
    };
})(window);
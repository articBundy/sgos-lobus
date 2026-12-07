/**
 * SGOS-LOBUS | Bitacora de Incidencias y Consulta Administrativa (js/incidencias.js)
 * Arquitectura: Vista 4 (Captura con Popover Tipo ODE) + Consulta Paginada y CSV en Administracion
 */
(function (global) {
    'use strict';

    const State = global.SIGOS && global.SIGOS.State;
    const ADMIN_PAGE_SIZE = 10;

    let _dismissedNewIncType = '';
    let _admIncPage = 1;
    let _selectedIncidentId = null;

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

    function getTodayIso() {
        const d = new Date();
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function isoToDDMMYYYY(iso) {
        const parts = String(iso || '').trim().split('-');
        if (parts.length !== 3) return iso || '-';
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    function formatTsMX(ts) {
        if (!ts) return '-';
        const d = new Date(Number(ts));
        if (isNaN(d.getTime())) return '-';
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mi = String(d.getMinutes()).padStart(2, '0');
        return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`;
    }

    function fitAutoGrow(el) {
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = el.scrollHeight + 'px';
    }

    function notify(msg, isError) {
        const t = $('globalToast') || $('toastNotice');
        if (!t) {
            if (isError) alert(msg);
            return;
        }
        t.textContent = msg;
        t.className = isError ? 'alert alert-error' : 'alert alert-ok';
        t.classList.remove('hidden');
        clearTimeout(t._timer);
        t._timer = setTimeout(function () {
            t.classList.add('hidden');
        }, 3500);
    }

    // =========================================================================
    // 1. VISTA 4: FORMULARIO DE CAPTURA DE INCIDENCIAS CON POPOVER
    // =========================================================================
    function ensureIncidenciasForm() {
        const host = $('panelIncidencias');
        if (!host || host.dataset.ready === '1') return;

        host.innerHTML = `
      <div class="ode-vertical-wrap">
        <div class="panel-header">
          <div>
            <div class="panel-title">Bitacora de Incidencias del Taller</div>
            <span style="font-size:11.5px;color:var(--muted);">Registro de permisos, retardos, vacaciones, horas extras y eventos</span>
          </div>
        </div>

        <form id="formIncidentNew">
          <div class="grid-2">
            <div class="form-group" style="position:relative;">
              <label for="incTypeInput">Tipo de Incidencia *</label>
              <input type="text" id="incTypeInput" list="incTypesDatalist" class="uppercase" autocomplete="off" required placeholder="Ej. PERMISO JUSTIFICADO, HORAS EXTRAS">
              <datalist id="incTypesDatalist"></datalist>

            <div id="incTypeQuickPopover" class="client-popover hidden" style="width:min(340px,92vw);">
                <div class="client-popover-header">
                  <span>Registrar Tipo de Incidencia Nueva</span>
                  <button type="button" id="btnCloseIncTypePop" tabindex="-1" class="btn btn-outline btn-sm" style="padding:1px 6px;">X</button>
                </div>

                <div class="form-group">
                  <label for="popIncTypeName">Descripcion de la Incidencia *</label>
                  <input type="text" id="popIncTypeName" class="uppercase" placeholder="EJ. INCAPACIDAD MEDICA">
                </div>
                <button type="button" id="btnApplyIncTypePop" class="btn btn-primary btn-sm w-full">Guardar en Catalogo y Aplicar</button>
              </div>
            </div>

            <div class="form-group">
              <label for="incTechSelect">Tecnico *</label>
              <select id="incTechSelect" required></select>
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label for="incDateInput">Fecha de la Incidencia *</label>
              <input type="date" id="incDateInput" required>
            </div>
            <div class="form-group">
              <label>Fecha de Registro en Sistema</label>
              <input type="text" id="incCreatedPreview" readonly>
            </div>
          </div>

          <div class="form-group">
            <label for="incDescInput">Descripcion / Contexto de la Incidencia *</label>
            <textarea id="incDescInput" rows="3" class="uppercase auto-grow" required placeholder="DETALLE EL MOTIVO, HORARIO O OBSERVACIONES DE LA INCIDENCIA..."></textarea>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
            <button type="button" id="btnClearIncidentForm" class="btn btn-outline">Limpiar</button>
            <button type="submit" class="btn btn-success">Registrar Incidencia</button>
          </div>
        </form>
      </div>
    `;

        $('incTypeInput').addEventListener('input', function () {
            const val = up(this.value).trim();
            const types = State.getIncidentTypes ? State.getIncidentTypes() : [];
            if (types.includes(val) || val.length < 3) {
                $('incTypeQuickPopover').classList.add('hidden');
            }
        });

        $('incTypeInput').addEventListener('blur', function () {
            setTimeout(function () {
                const val = up($('incTypeInput').value).trim();
                if (!val || val.length < 3) return;
                const types = State.getIncidentTypes ? State.getIncidentTypes() : [];
                if (!types.includes(val) && _dismissedNewIncType !== val) {
                    $('popIncTypeName').value = val;
                    $('incTypeQuickPopover').classList.remove('hidden');
                    $('popIncTypeName').focus();
                }
            }, 150);
        });

        $('btnCloseIncTypePop').onclick = function () {
            _dismissedNewIncType = up($('incTypeInput').value).trim();
            $('incTypeQuickPopover').classList.add('hidden');
        };

        $('popIncTypeName').addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                $('btnApplyIncTypePop').click();
            }
        });

        document.addEventListener('mousedown', function (e) {
            const pop = $('incTypeQuickPopover');
            if (pop && !pop.classList.contains('hidden')) {
                if (!pop.contains(e.target) && e.target !== $('incTypeInput')) {
                    _dismissedNewIncType = up($('incTypeInput').value).trim();
                    pop.classList.add('hidden');
                }
            }
        });

        $('btnApplyIncTypePop').onclick = async function () {

            const name = up($('popIncTypeName').value).trim();
            if (!name) {
                notify('INGRESE EL NOMBRE DEL TIPO DE INCIDENCIA.', true);
                return;
            }
            try {
                const saved = await State.upsertIncidentType(name);
                refreshIncidentCatalogs();
                $('incTypeInput').value = saved;
                $('incTypeQuickPopover').classList.add('hidden');
                notify('TIPO DE INCIDENCIA GUARDADO EN CATALOGO.');
                $('incTechSelect').focus();
            } catch (err) {
                notify(err.message, true);
            }
        };

        $('incDescInput').addEventListener('input', function () { fitAutoGrow(this); });
        $('btnClearIncidentForm').onclick = resetIncidentForm;
        $('incTechSelect').addEventListener('focus', refreshIncidentCatalogs);
        $('incTechSelect').addEventListener('mousedown', refreshIncidentCatalogs);


        $('formIncidentNew').addEventListener('submit', async function (e) {
            e.preventDefault();
            try {
                await State.createIncident({
                    type: $('incTypeInput').value,
                    technician: $('incTechSelect').value,
                    incidentDate: $('incDateInput').value,
                    description: $('incDescInput').value
                });
                resetIncidentForm();
                notify('INCIDENCIA REGISTRADA CORRECTAMENTE.');
            } catch (err) {
                notify(err.message, true);
            }
        });

        host.dataset.ready = '1';
        resetIncidentForm();
    }

    function refreshIncidentCatalogs() {
        const dl = $('incTypesDatalist');
        const types = State.getIncidentTypes ? State.getIncidentTypes() : [];
        if (dl) {
            dl.innerHTML = types.map(function (t) {
                return `<option value="${escapeHtml(t)}"></option>`;
            }).join('');
        }

        const techSel = $('incTechSelect');
        if (techSel) {
            const prev = techSel.value;
            let activeTechs = (State && State.getTechnicians) ? State.getTechnicians(true) : [];
            if ((!activeTechs || activeTechs.length === 0) && State && State.getRawDb) {
                const raw = State.getRawDb();
                if (raw && Array.isArray(raw.technicians)) {
                    activeTechs = raw.technicians.filter(function (t) { return t && t.active !== false; });
                }
            }

            if (activeTechs && activeTechs.length > 0) {
                techSel.innerHTML = activeTechs.map(function (t) {
                    const nm = up(t.name);
                    return `<option value="${escapeHtml(nm)}">${escapeHtml(nm)}</option>`;
                }).join('');
            } else if ($('odeTecnico') && $('odeTecnico').options.length > 0) {
                techSel.innerHTML = $('odeTecnico').innerHTML;
            }

            if (prev) techSel.value = prev;
        }


        const admTech = $('admIncFilterTech');
        if (admTech) {
            const prevAdmTech = admTech.value;
            const allTechs = State.getTechnicians ? State.getTechnicians(false) : [];
            admTech.innerHTML = '<option value="">TODOS LOS TECNICOS</option>' +
                allTechs.map(function (t) {
                    return `<option value="${escapeHtml(up(t.name))}">${escapeHtml(up(t.name))}</option>`;
                }).join('');
            if (prevAdmTech) admTech.value = prevAdmTech;
        }

        const admType = $('admIncFilterType');
        if (admType) {
            const prevAdmType = admType.value;
            admType.innerHTML = '<option value="">TODOS LOS TIPOS</option>' +
                types.map(function (t) {
                    return `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`;
                }).join('');
            if (prevAdmType) admType.value = prevAdmType;
        }
    }

    function resetIncidentForm() {
        ensureIncidenciasForm();
        refreshIncidentCatalogs();
        _dismissedNewIncType = '';
        if ($('incTypeInput')) $('incTypeInput').value = '';
        if ($('incTypeQuickPopover')) $('incTypeQuickPopover').classList.add('hidden');
        if ($('incDateInput')) $('incDateInput').value = getTodayIso();
        if ($('incCreatedPreview')) $('incCreatedPreview').value = formatTsMX(Date.now());
        if ($('incDescInput')) {
            $('incDescInput').value = '';
            fitAutoGrow($('incDescInput'));
        }
    }
    // =========================================================================
    // 2. CONSULTA PAGINADA, TARJETA PREVIEW Y EXPORTACION CSV EN ADMINISTRACION
    // =========================================================================
    function getFilteredIncidents(ignoreTechAndType) {
        const techFilter = (!ignoreTechAndType && $('admIncFilterTech')) ? up($('admIncFilterTech').value).trim() : '';
        const typeFilter = (!ignoreTechAndType && $('admIncFilterType')) ? up($('admIncFilterType').value).trim() : '';
        const fromIso = $('admIncDateFrom') ? $('admIncDateFrom').value : '';
        const toIso = $('admIncDateTo') ? $('admIncDateTo').value : '';

        const list = State.getAllIncidentsSorted ? State.getAllIncidentsSorted() : [];
        return list.filter(function (inc) {
            if (techFilter && up(inc.technician) !== techFilter) return false;
            if (typeFilter && up(inc.type) !== typeFilter) return false;
            const dIso = String(inc.incident_date || '').trim();
            if (fromIso && dIso < fromIso) return false;
            if (toIso && dIso > toIso) return false;
            return true;
        });
    }

    function renderIncidentPreviewCard(inc, isEditing) {
        const card = $('admIncPreviewCard');
        if (!card) return;
        if (!inc) {
            card.classList.add('hidden');
            return;
        }

        card.classList.remove('hidden');

        if (isEditing) {
            const types = State.getIncidentTypes ? State.getIncidentTypes() : [];
            const techs = State.getTechnicians ? State.getTechnicians(false) : [];

            card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border);padding-bottom:6px;margin-bottom:8px;">
          <strong style="color:var(--primary);font-size:13.5px;">EDITANDO INCIDENCIA — ${escapeHtml(up(inc.id))}</strong>
          <button type="button" id="btnCancelEditInc" class="btn btn-outline btn-sm" style="padding:2px 8px;">Cancelar</button>
        </div>
        <div class="grid-3" style="margin-bottom:8px;">
          <div class="form-group">
            <label>Tipo de Incidencia *</label>
            <input type="text" id="admEditIncType" list="incTypesDatalist" class="uppercase" value="${escapeHtml(up(inc.type))}">
          </div>
          <div class="form-group">
            <label>Tecnico *</label>
            <select id="admEditIncTech">
              ${techs.map(function (t) {
                const nm = up(t.name);
                return `<option value="${escapeHtml(nm)}" ${nm === up(inc.technician) ? 'selected' : ''}>${escapeHtml(nm)}</option>`;
            }).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Fecha de Incidencia *</label>
            <input type="date" id="admEditIncDate" value="${escapeHtml(inc.incident_date || '')}">
          </div>
        </div>
        <div class="form-group">
          <label>Descripcion / Contexto *</label>
          <textarea id="admEditIncDesc" rows="2" class="uppercase auto-grow">${escapeHtml(up(inc.description))}</textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" id="btnSaveEditInc" class="btn btn-success btn-sm">Guardar Cambios</button>
        </div>
      `;

            $('btnCancelEditInc').onclick = function () { renderIncidentPreviewCard(inc, false); };
            $('btnSaveEditInc').onclick = async function () {
                try {
                    await State.updateIncident(inc.id, {
                        type: $('admEditIncType').value,
                        technician: $('admEditIncTech').value,
                        incidentDate: $('admEditIncDate').value,
                        description: $('admEditIncDesc').value
                    });
                    notify('INCIDENCIA ' + up(inc.id) + ' ACTUALIZADA.');
                    renderAdminIncidentsTable();
                } catch (err) {
                    notify(err.message, true);
                }
            };
            return;
        }

        card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border);padding-bottom:6px;margin-bottom:8px;flex-wrap:wrap;gap:6px;">
        <strong style="color:var(--primary);font-size:13.5px;">DETALLE DE INCIDENCIA — ${escapeHtml(up(inc.id))}</strong>
        <div style="display:flex;gap:6px;">
          <button type="button" id="btnEditIncCard" class="btn btn-primary btn-sm" style="padding:2px 8px;">Editar</button>
          <button type="button" id="btnDelIncCard" class="btn btn-danger btn-sm" style="padding:2px 8px;">Eliminar</button>
          <button type="button" id="btnCloseIncPreviewCard" class="btn btn-outline btn-sm" style="padding:2px 8px;">Cerrar</button>
        </div>
      </div>
      <div class="grid-2" style="font-size:12.5px;margin-bottom:8px;">
        <div><strong>Tecnico:</strong> ${escapeHtml(up(inc.technician))}</div>
        <div><strong>Tipo de Incidencia:</strong> <span class="status-badge st-confirmacion">${escapeHtml(up(inc.type))}</span></div>
        <div><strong>Fecha de Incidencia:</strong> ${escapeHtml(isoToDDMMYYYY(inc.incident_date))}</div>
        <div><strong>Fecha de Creacion:</strong> ${escapeHtml(formatTsMX(inc.created_at))}</div>
      </div>
      <div style="font-size:12px;">
        <strong>Descripcion / Contexto:</strong>
        <div style="background:#fff;border:1px solid var(--border);border-radius:4px;padding:8px;margin-top:4px;white-space:pre-line;">${escapeHtml(up(inc.description))}</div>
      </div>
    `;

        $('btnEditIncCard').onclick = function () { renderIncidentPreviewCard(inc, true); };
        $('btnDelIncCard').onclick = async function () {
            if (!confirm('¿Eliminar permanentemente esta incidencia?')) return;
            try {
                await State.deleteIncident(inc.id);
                _selectedIncidentId = null;
                card.classList.add('hidden');
                notify('INCIDENCIA ELIMINADA.');
                renderAdminIncidentsTable();
            } catch (err) {
                notify(err.message, true);
            }
        };
        $('btnCloseIncPreviewCard').onclick = function () {
            _selectedIncidentId = null;
            card.classList.add('hidden');
            renderAdminIncidentsTable();
        };
    }


    function renderAdminIncidentsTable() {
        const tbody = $('admIncTableBody');
        const pagBox = $('admIncPagination');
        const sumLbl = $('admIncSummaryLabel');
        if (!tbody) return;

        refreshIncidentCatalogs();
        const filtered = getFilteredIncidents(false);
        const totalPages = Math.max(1, Math.ceil(filtered.length / ADMIN_PAGE_SIZE));
        if (_admIncPage > totalPages) _admIncPage = totalPages;

        const start = (_admIncPage - 1) * ADMIN_PAGE_SIZE;
        const pageItems = filtered.slice(start, start + ADMIN_PAGE_SIZE);

        if (sumLbl) {
            sumLbl.textContent = `INCIDENCIAS ENCONTRADAS: ${filtered.length}`;
        }

        tbody.innerHTML = '';
        if (pageItems.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">SIN INCIDENCIAS PARA LOS FILTROS SELECCIONADOS.</td></tr>';
        } else {
            pageItems.forEach(function (inc) {
                const tr = document.createElement('tr');
                tr.style.cursor = 'pointer';
                if (inc.id === _selectedIncidentId) tr.style.background = '#dbeafe';

                tr.innerHTML = `
          <td style="white-space:nowrap;font-weight:700;">${escapeHtml(isoToDDMMYYYY(inc.incident_date))}</td>
          <td>${escapeHtml(up(inc.technician))}</td>
          <td><strong>${escapeHtml(up(inc.type))}</strong></td>
          <td style="white-space:nowrap;font-size:11.5px;color:var(--muted);">${escapeHtml(formatTsMX(inc.created_at))}</td>
          <td style="text-align:center;">
            <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;">Ver</button>
          </td>
        `;

                tr.onclick = function () {
                    _selectedIncidentId = inc.id;
                    renderAdminIncidentsTable();
                    renderIncidentPreviewCard(inc);
                };

                tbody.appendChild(tr);
            });
        }

        if (pagBox) {
            pagBox.innerHTML = `
        <button type="button" id="btnAdmIncPrev" class="btn btn-outline btn-sm" ${_admIncPage <= 1 ? 'disabled' : ''}>&larr; Anterior</button>
        <span>Pagina ${_admIncPage} de ${totalPages}</span>
        <button type="button" id="btnAdmIncNext" class="btn btn-outline btn-sm" ${_admIncPage >= totalPages ? 'disabled' : ''}>Siguiente &rarr;</button>
      `;
            if ($('btnAdmIncPrev')) $('btnAdmIncPrev').onclick = function () { if (_admIncPage > 1) { _admIncPage--; renderAdminIncidentsTable(); } };
            if ($('btnAdmIncNext')) $('btnAdmIncNext').onclick = function () { if (_admIncPage < totalPages) { _admIncPage++; renderAdminIncidentsTable(); } };
        }

        if (_selectedIncidentId) {
            const stillVisible = filtered.find(function (i) { return i.id === _selectedIncidentId; });
            renderIncidentPreviewCard(stillVisible || null);
        }
    }

    function exportIncidentsCsv(ignoreTechAndType) {
        const rows = getFilteredIncidents(ignoreTechAndType);
        if (rows.length === 0) {
            notify('NO HAY INCIDENCIAS PARA EXPORTAR EN EL PERIODO SELECCIONADO.', true);
            return;
        }

        const headers = ['ID', 'FECHA_INCIDENCIA', 'TECNICO', 'TIPO_INCIDENCIA', 'DESCRIPCION', 'FECHA_CREACION'];
        const csvLines = [headers.join(',')];

        rows.forEach(function (inc) {
            const line = [
                up(inc.id),
                isoToDDMMYYYY(inc.incident_date),
                '"' + up(inc.technician).replace(/"/g, '""') + '"',
                '"' + up(inc.type).replace(/"/g, '""') + '"',
                '"' + up(inc.description).replace(/"/g, '""') + '"',
                formatTsMX(inc.created_at)
            ];
            csvLines.push(line.join(','));
        });

        const suffix = ignoreTechAndType ? 'PERIODO_COMPLETO_' : 'FILTRADAS_';
        const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'INCIDENCIAS_' + suffix + getTodayIso() + '.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    }

    document.addEventListener('DOMContentLoaded', function () {
        ['admIncFilterTech', 'admIncFilterType', 'admIncDateFrom', 'admIncDateTo'].forEach(function (id) {
            const el = $(id);
            if (el) {
                el.addEventListener('change', function () {
                    _admIncPage = 1;
                    renderAdminIncidentsTable();
                });
            }
        });

        if ($('btnAdmIncClearFilters')) {
            $('btnAdmIncClearFilters').onclick = function () {
                if ($('admIncFilterTech')) $('admIncFilterTech').value = '';
                if ($('admIncFilterType')) $('admIncFilterType').value = '';
                if ($('admIncDateFrom')) $('admIncDateFrom').value = '';
                if ($('admIncDateTo')) $('admIncDateTo').value = '';
                _admIncPage = 1;
                _selectedIncidentId = null;
                if ($('admIncPreviewCard')) $('admIncPreviewCard').classList.add('hidden');
                renderAdminIncidentsTable();
            };
        }

        if ($('btnExportIncFilteredCsv')) {
            $('btnExportIncFilteredCsv').onclick = function () { exportIncidentsCsv(false); };
        }
        if ($('btnExportIncAllPeriodCsv')) {
            $('btnExportIncAllPeriodCsv').onclick = function () { exportIncidentsCsv(true); };
        }

        if (State && State.subscribe) {
            State.subscribe(function () {
                refreshIncidentCatalogs();
                if ($('panelAdmin') && !$('panelAdmin').classList.contains('hidden')) {
                    renderAdminIncidentsTable();
                }
            });
        }

        setTimeout(function () {
            ensureIncidenciasForm();
            renderAdminIncidentsTable();
        }, 250);
    });

    global.SIGOS = global.SIGOS || {};
    global.SIGOS.Incidencias = {
        openView: resetIncidentForm,
        renderAdminTable: renderAdminIncidentsTable
    };
})(window);
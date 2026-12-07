/**
 * SIGOS-LOBUS | Modelo de Datos, Reglas de Negocio e Indices en Memoria (js/state.js)
 * Actualizado Bloque 2: Catalogo inicial, telefono adicional de cliente y alias compatibles
 */
(function (global) {
  'use strict';

  const ORDER_STATUSES = Object.freeze([
    'RECIBIDO',
    'EN REPARACIÓN',
    'ESPERA DE CONFIRMACIÓN',
    'ESPERA DE VALIDACIÓN DE GARANTÍA',
    'ESPERA DE REFACCIONES',
    'INCOSTEABLE',
    'REPARADO',
    'ENTREGADO'
  ]);


  const DEFAULT_BRANDS = Object.freeze([
    'DeWalt',
    'Makita',
    'Stanley',
    'Stihl',
    'Goni',
    'Milwaukee'
  ]);

  const INITIAL_PARTS_CATALOG = [
    {
      id: 'PART-BASE-01',
      code: 'MAQVARREG008',
      provider_code: 'MAQVARREG008',
      short_code: '28115',
      description: 'GRASA LUBARSA LITIO #2 28115 (1KG)*NEW*'
    },
    {
      id: 'PART-BASE-02',
      code: 'MAQVARREG009',
      provider_code: 'MAQVARREG009',
      short_code: '28085',
      description: 'GRASA LUBARSA LITIO #00 28085 (1KG)*NEW*'
    },
    {
      id: 'PART-BASE-03',
      code: 'SERASUSEG001',
      provider_code: 'SERASUSEG001',
      short_code: 'SER-CS',
      description: 'SERVICIOS DE MANTENIMIENTO Y REPARACION DE EQUIPO (CS) SER-CS'
    }
  ];


  let _db = null;
  let _ordersMap = new Map();
  let _clientsMap = new Map();
  let _equipmentMap = new Map();
  let _partsList = [];
  let _listeners = [];

  const DEFAULT_INCIDENT_TYPES = Object.freeze([
    'PERMISO JUSTIFICADO',
    'RETARDO JUSTIFICADO',
    'PERMISO POR VACACIONES',
    'HORAS EXTRAS'
  ]);


  function createInitialDatabase(branchCode = 'IXC') {
    const code = String(branchCode).toUpperCase();
    const now = Date.now();
    const catalog = {};

    INITIAL_PARTS_CATALOG.forEach((p) => {
      catalog[p.id] = {
        id: p.id,
        code: p.provider_code || p.code,
        provider_code: p.provider_code || p.code,
        short_code: p.short_code || p.code,
        description: p.description,
        updated_at: now
      };
    });


    return {
      meta: {
        schema_version: 2,
        active_branch: code,
        last_known_time: now,
        created_at: now
      },
      branches: {
        [code]: {
          code: code,
          name: code === 'IXC' ? 'CS IXCOTEL' : 'CS ' + code,
          header_ode: 'CENTRO DE SERVICIO AUTORIZADO LOBUS',
          header_talon: 'CENTRO DE SERVICIO LOBUS',
          whatsapp_phone: '9516152972',
          diagnostic_fee: 80,
          storage_limit_days: 20,
          next_folio_seq: 679
        }
      },
      technicians: [
        {
          id: 'TECH-01',
          branch: code,
          name: 'DIDIER ALTAMIRANO',
          active: true,
          is_default: true
        }
      ],
      clients: {},
      equipment_catalog: {},
      parts_catalog: catalog,
      orders: {}
    };
  }

  function validateClockIntegrity(db) {
    const now = Date.now();
    const lastRecorded = (db.meta && db.meta.last_known_time) || 0;
    const DRIFT_TOLERANCE_MS = 5 * 60 * 1000;
    if (now + DRIFT_TOLERANCE_MS < lastRecorded) {
      throw new Error(
        'ALERTA DE SEGURIDAD: El reloj de Windows esta atrasado respecto al ultimo registro.'
      );
    }
  }

  function rebuildIndexes(db) {
    validateClockIntegrity(db);
    _db = db;

    _ordersMap.clear();
    Object.values(db.orders || {}).forEach((ord) => _ordersMap.set(ord.folio, ord));

    _clientsMap.clear();
    Object.values(db.clients || {}).forEach((cli) => {
      _clientsMap.set(cli.phone, cli);
      if (cli.alt_phone) {
        _clientsMap.set(cli.alt_phone, cli);
      }
    });

    _equipmentMap.clear();
    if (!db.equipment_catalog) db.equipment_catalog = {};
    Object.values(db.equipment_catalog).forEach((eq) => {
      if (eq && eq.modelo_tipo) {
        _equipmentMap.set(String(eq.modelo_tipo).toUpperCase().trim(), eq);
      }
    });


    _partsList = Object.values(db.parts_catalog || {});
    notifyListeners();
  }

  function subscribe(fn) {
    _listeners.push(fn);
    return () => {
      _listeners = _listeners.filter((l) => l !== fn);
    };
  }

  function notifyListeners() {
    _listeners.forEach((fn) => {
      try { fn(_db); } catch (e) { console.error(e); }
    });
  }

  function touchMeta(db) {
    const now = Date.now();
    if (now > (db.meta.last_known_time || 0)) {
      db.meta.last_known_time = now;
    }
  }

  function formatCurrencyMXN(value) {
    const num = Number(value) || 0;
    const fixed = num.toFixed(2);
    const parts = fixed.split('.');
    return parts[0] + ',' + parts[1] + ' $';
  }

  function getActiveBranch() {
    return _db ? _db.branches[_db.meta.active_branch] : null;
  }

  function getTechnicians(onlyActive = true) {
    if (!_db) return [];
    const list = _db.technicians || [];
    return onlyActive ? list.filter((t) => t.active) : list;
  }

  function getClientByPhone(phone) {
    const clean = String(phone || '').replace(/\D/g, '');
    return _clientsMap.get(clean) || null;
  }

  function searchClientsFast(term) {
    const q = String(term || '').toUpperCase().trim();
    if (!q) return [];
    const seen = new Set();
    const matches = [];
    _clientsMap.forEach((cli) => {
      if (seen.has(cli.phone)) return;
      if (
        cli.phone.includes(q) ||
        (cli.alt_phone && cli.alt_phone.includes(q)) ||
        (cli.full_name && cli.full_name.includes(q))
      ) {
        seen.add(cli.phone);
        matches.push(cli);
      }
    });
    return matches.slice(0, 8);
  }

  function getEquipmentByModel(model) {
    const clean = String(model || '').toUpperCase().trim();
    return _equipmentMap.get(clean) || null;
  }

  function getAllEquipmentSorted() {
    return Array.from(_equipmentMap.values()).sort((a, b) =>
      String(a.modelo_tipo || '').localeCompare(String(b.modelo_tipo || ''))
    );
  }

  function getOrderByFolio(folio) {
    return _ordersMap.get(String(folio || '').toUpperCase().trim()) || null;
  }

  function extractFolioParts(folio) {
    const clean = String(folio || '').toUpperCase().trim();
    const match = clean.match(/^([A-Z]*?)(\d+)$/);
    if (!match) {
      return { prefix: clean, num: 0 };
    }
    return {
      prefix: match[1] || '',
      num: parseInt(match[2], 10) || 0
    };
  }

  function compareOrdersByFolioDesc(a, b) {
    const fa = extractFolioParts(a && a.folio);
    const fb = extractFolioParts(b && b.folio);
    if (fb.num !== fa.num) {
      return fb.num - fa.num;
    }
    if (fa.prefix !== fb.prefix) {
      return fa.prefix.localeCompare(fb.prefix);
    }
    return (Number(b && b.created_at) || 0) - (Number(a && a.created_at) || 0);
  }

  function getAllOrdersSorted() {
    return Array.from(_ordersMap.values()).sort(compareOrdersByFolioDesc);
  }


  function searchOrdersFast(term) {
    const q = String(term || '').toLowerCase().trim();
    const all = getAllOrdersSorted();
    if (!q) return all.slice(0, 30);
    return all.filter((o) =>
      o.folio.toLowerCase().includes(q) ||
      (o.ode.nombre_cliente && o.ode.nombre_cliente.toLowerCase().includes(q)) ||
      (o.ode.numero_contacto && o.ode.numero_contacto.includes(q)) ||
      (o.ode.modelo_tipo && o.ode.modelo_tipo.toLowerCase().includes(q))
    ).slice(0, 40);
  }

  function extractFallbackShortCode(part) {
    if (part.short_code) return String(part.short_code).toUpperCase().trim();
    const tokens = String(part.description || '').toUpperCase().split(/\s+/);
    const numTok = tokens.find((t) => /^\d{4,8}$/.test(t));
    if (numTok) return numTok;
    const dashTok = tokens.find((t) => /^[A-Z0-9]+-[A-Z0-9-]+$/.test(t));
    if (dashTok) return dashTok;
    return String(part.provider_code || part.code || '').toUpperCase().trim();
  }

  function findPartByShortCode(shortCode) {
    const clean = String(shortCode || '').toUpperCase().trim();
    if (!clean) return null;
    for (let i = 0; i < _partsList.length; i++) {
      const p = _partsList[i];
      const prov = String(p.provider_code || p.code || '').toUpperCase().trim();
      const sc = extractFallbackShortCode(p);
      if (sc === clean || prov === clean) {
        return {
          id: p.id,
          provider_code: prov,
          short_code: sc,
          description: String(p.description || '').toUpperCase().trim()
        };
      }
    }
    return null;
  }

  function searchParts(query) {
    const q = String(query || '').toUpperCase().trim();
    if (!q) return [];

    const exactMatches = [];
    const partialMatches = [];
    const seen = new Set();

    for (let i = 0; i < _partsList.length; i++) {
      const p = _partsList[i];
      const prov = String(p.provider_code || p.code || '').toUpperCase().trim();
      const sc = extractFallbackShortCode(p);
      const desc = String(p.description || '').toUpperCase().trim();
      const dedupeKey = prov + '|' + sc + '|' + desc;
      if (seen.has(dedupeKey)) continue;

      const item = { id: p.id, provider_code: prov, short_code: sc, description: desc };
      if (sc === q || prov === q) {
        seen.add(dedupeKey);
        exactMatches.push(item);
      } else if (sc.includes(q) || prov.includes(q) || desc.includes(q)) {
        seen.add(dedupeKey);
        partialMatches.push(item);
      }
      if (exactMatches.length + partialMatches.length >= 20) break;
    }
    return exactMatches.concat(partialMatches);
  }



  async function createOrderODE(odeInput) {
    let createdOrder = null;

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      const branchCode = freshDb.meta.active_branch;
      const branch = freshDb.branches[branchCode];

      const seq = Number(branch.next_folio_seq) || 1;
      const folio = branch.code + seq;
      branch.next_folio_seq = seq + 1;

      const cleanPhone = String(odeInput.numero_contacto || '').replace(/\D/g, '');
      const cleanAltPhone = String(odeInput.telefono_adicional || '').replace(/\D/g, '');
      const cleanName = String(odeInput.nombre_cliente || '').toUpperCase().trim();

      if (cleanPhone && !freshDb.clients[cleanPhone]) {
        freshDb.clients[cleanPhone] = {
          phone: cleanPhone,
          alt_phone: cleanAltPhone,
          full_name: cleanName,
          client_number: '',
          created_at: Date.now(),
          updated_at: Date.now()
        };
      }

      const cleanModel = String(odeInput.modelo_tipo || '').toUpperCase().trim();
      const cleanBrand = String(odeInput.marca || '').toUpperCase().trim();
      const cleanDesc = String(odeInput.descripcion || '').toUpperCase().trim();

      if (!freshDb.equipment_catalog) freshDb.equipment_catalog = {};
      if (cleanModel && !freshDb.equipment_catalog[cleanModel]) {
        freshDb.equipment_catalog[cleanModel] = {
          modelo_tipo: cleanModel,
          marca: cleanBrand,
          descripcion: cleanDesc,
          created_at: Date.now(),
          updated_at: Date.now()
        };
      }


      const clientRecord = freshDb.clients[cleanPhone];
      const finalClientName = clientRecord ? clientRecord.full_name : cleanName;

      const isGarantia =
        odeInput.servicio === 'GARANTIA' ||
        (odeInput.suc_venta && odeInput.suc_venta.toUpperCase() !== 'CLIENTE PARTICULAR') ||
        Boolean(odeInput.fecha_compra);

      const now = Date.now();
      createdOrder = {
        folio: folio,
        branch: branchCode,
        status: 'RECIBIDO',
        created_at: now,
        updated_at: now,
        ode: {
          folio: folio,
          nombre_cliente: finalClientName,
          numero_contacto: cleanPhone,
          telefono_adicional: clientRecord ? (clientRecord.alt_phone || cleanAltPhone) : cleanAltPhone,
          fecha_ingreso: odeInput.fecha_ingreso,
          suc_venta: String(odeInput.suc_venta || 'CLIENTE PARTICULAR').toUpperCase().trim(),
          fecha_compra: odeInput.fecha_compra || '',
          servicio: isGarantia ? 'GARANTIA' : 'REPARACION CON COSTO',
          marca: String(odeInput.marca || '').toUpperCase().trim(),
          descripcion: String(odeInput.descripcion || '').toUpperCase().trim(),
          distribuidor: String(odeInput.distribuidor || '').toUpperCase().trim(),
          modelo_tipo: String(odeInput.modelo_tipo || '').toUpperCase().trim(),
          estado_fisico: String(odeInput.estado_fisico || '').toUpperCase().trim(),
          serie: String(odeInput.serie || '').toUpperCase().trim(),
          falla_reportada: String(odeInput.falla_reportada || '').toUpperCase().trim(),
          tecnico: String(odeInput.tecnico || '').toUpperCase().trim()
        },
        ods: null
      };

      freshDb.orders[folio] = createdOrder;
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return createdOrder;
  }

  async function deleteOrderODE(folio) {
    const targetFolio = String(folio || '').toUpperCase().trim();
    if (!targetFolio) throw new Error('Folio invalido.');

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      if (!freshDb.orders || !freshDb.orders[targetFolio]) {
        throw new Error('La orden ' + targetFolio + ' ya no existe.');
      }
      delete freshDb.orders[targetFolio];
      touchMeta(freshDb);
      return freshDb;
    }, 'ELIMINANDO ORDEN ' + targetFolio + '...');

    rebuildIndexes(updatedDb);
  }

  async function saveODS(folio, odsInput) {
    const targetFolio = String(folio).toUpperCase().trim();

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      const order = freshDb.orders[targetFolio];
      if (!order) throw new Error('Orden ' + targetFolio + ' no encontrada.');

      const items = (odsInput.items || []).map((item) => {
        const qty = Number(item.cant) || 0;
        const unitPrice = Number(item.importe) || 0;
        return {
          clave: String(item.clave || '').toUpperCase().trim(),
          descripcion: String(item.descripcion || '').toUpperCase().trim(),
          cant: qty,
          importe: unitPrice,
          subtotal: Number((qty * unitPrice).toFixed(2))
        };
      });

      const total = items.reduce((acc, it) => acc + it.subtotal, 0);
      const now = Date.now();

      order.ods = {
        centro_servicio: freshDb.branches[order.branch].name,
        fecha_reparacion:
          (order.ods && order.ods.fecha_reparacion) ||
          odsInput.fecha_reparacion ||
          new Date().toISOString().slice(0, 10),
        diagnostico_tecnico: String(odsInput.diagnostico_tecnico || '').toUpperCase().trim(),
        reparacion_realizada: String(odsInput.reparacion_realizada || '').toUpperCase().trim(),
        observaciones: String(odsInput.observaciones || '').toUpperCase().trim(),
        items: items,
        total: Number(total.toFixed(2)),
        updated_at: now
      };

      if (Array.isArray(order.requisiciones) && order.requisiciones.length > 0) {
        const todayStr = new Date().toLocaleDateString('es-MX', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        });
        const odsKeys = new Set();
        items.forEach((it) => {
          if (it.clave) odsKeys.add(String(it.clave).toUpperCase().trim());
          const found = findPartByShortCode(it.clave);
          if (found) {
            odsKeys.add(found.short_code);
            odsKeys.add(found.provider_code);
          }
        });

        order.requisiciones.forEach((req) => {
          if (req.surtida) return;
          const sc = String(req.short_code || '').toUpperCase().trim();
          const pc = String(req.provider_code || '').toUpperCase().trim();
          if ((sc && odsKeys.has(sc)) || (pc && odsKeys.has(pc))) {
            req.surtida = true;
            if (!req.fecha_surtido) req.fecha_surtido = todayStr;
          }
        });
      }

      if (odsInput.nextStatus && ORDER_STATUSES.includes(odsInput.nextStatus)) {
        if (odsInput.nextStatus === 'ENTREGADO' && order.status !== 'ENTREGADO') {
          throw new Error('No se puede marcar ENTREGADO directamente desde el editor de ODS.');
        }
        if (odsInput.nextStatus === 'REPARADO' && !order.repaired_at) {
          order.repaired_at = now;
        }
        order.status = odsInput.nextStatus;
      }

      order.updated_at = now;
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return getOrderByFolio(targetFolio);
  }

  async function updateOrderStatus(folio, newStatus) {
    if (!ORDER_STATUSES.includes(newStatus)) {
      throw new Error('Estatus invalido: ' + newStatus);
    }
    const targetFolio = String(folio).toUpperCase().trim();

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      const order = freshDb.orders[targetFolio];
      if (!order) throw new Error('Orden ' + targetFolio + ' no encontrada.');

      if (newStatus === 'ENTREGADO' && !order.ods) {
        throw new Error('Debe generar primero la ODS antes de marcar como ENTREGADO.');
      }

      order.status = newStatus;
      if (newStatus === 'ENTREGADO' && Array.isArray(order.requisiciones)) {
        const todayStr = new Date().toLocaleDateString('es-MX', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        });
        order.requisiciones.forEach((req) => {
          if (!req.surtida) {
            req.surtida = true;
            if (!req.fecha_surtido) req.fecha_surtido = todayStr;
          }
        });
      }

      order.updated_at = Date.now();
      if (newStatus === 'REPARADO' && !order.repaired_at) {
        order.repaired_at = Date.now();
      }

      if (newStatus === 'ENTREGADO' && !order.delivered_at) {
        order.delivered_at = Date.now();
      }
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return getOrderByFolio(targetFolio);
  }

  async function saveRequisiciones(folio, reqItems) {
    const targetFolio = String(folio || '').toUpperCase().trim();
    const todayStr = new Date().toLocaleDateString('es-MX', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      const order = freshDb.orders[targetFolio];
      if (!order) throw new Error('Orden ' + targetFolio + ' no encontrada.');

      order.requisiciones = (reqItems || []).map((r) => {
        const isDone = Boolean(r.surtida);
        return {
          fecha_solicitud: String(r.fecha_solicitud || todayStr).toUpperCase().trim(),
          short_code: String(r.short_code || '').toUpperCase().trim(),
          provider_code: String(r.provider_code || 'S/C').toUpperCase().trim(),
          description: String(r.description || '').toUpperCase().trim(),
          surtida: isDone,
          fecha_surtido: isDone ? (String(r.fecha_surtido || todayStr).toUpperCase().trim()) : '',
          cant: Math.max(1, Number(r.cant) || 1)
        };
      });

      order.updated_at = Date.now();
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return getOrderByFolio(targetFolio);
  }


  function getAllPartsSorted() {
    return _partsList.slice().sort((a, b) =>
      String(extractFallbackShortCode(a)).localeCompare(String(extractFallbackShortCode(b)))
    );
  }

  async function upsertPartCatalog(providerCode, shortCode, description, partId = null) {
    const cleanProv = String(providerCode || '').toUpperCase().trim() || 'S/C';
    const cleanShort = String(shortCode || '').toUpperCase().trim();
    const cleanDesc = String(description || '').toUpperCase().trim();
    if (!cleanShort || !cleanDesc) {
      throw new Error('Clave corta / identificador y descripcion son obligatorios.');
    }

    let savedPart = null;
    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      if (!freshDb.parts_catalog) freshDb.parts_catalog = {};
      const byId = partId ? freshDb.parts_catalog[partId] : null;
      const byShort = Object.values(freshDb.parts_catalog).find(
        (p) => extractFallbackShortCode(p) === cleanShort
      );
      const existing = byId || byShort;
      const now = Date.now();
      const id = existing ? existing.id : 'PART-' + now.toString(36).toUpperCase();

      savedPart = {
        id: id,
        code: cleanProv,
        provider_code: cleanProv,
        short_code: cleanShort,
        description: cleanDesc,
        created_at: (existing && existing.created_at) ? existing.created_at : now,
        updated_at: now
      };

      freshDb.parts_catalog[id] = savedPart;
      const oldShort = existing ? extractFallbackShortCode(existing) : cleanShort;
      const oldProv = existing ? String(existing.provider_code || existing.code || '').toUpperCase().trim() : cleanProv;

      Object.values(freshDb.orders || {}).forEach((ord) => {
        if (!ord) return;
        let touched = false;

        if (Array.isArray(ord.requisiciones)) {
          ord.requisiciones.forEach((req) => {
            const rSc = String(req.short_code || '').toUpperCase().trim();
            const rPc = String(req.provider_code || '').toUpperCase().trim();
            if (rSc === oldShort || rSc === cleanShort || (oldProv !== 'S/C' && rPc === oldProv)) {
              req.short_code = cleanShort;
              req.provider_code = cleanProv;
              req.description = cleanDesc;
              touched = true;
            }
          });
        }

        if (ord.status !== 'ENTREGADO' && ord.ods && Array.isArray(ord.ods.items)) {
          ord.ods.items.forEach((it) => {
            const itCode = String(it.clave || '').toUpperCase().trim();
            if ((oldProv !== 'S/C' && itCode === oldProv) || itCode === oldShort || itCode === cleanShort) {
              it.clave = cleanProv;
              it.descripcion = cleanDesc;
              touched = true;
            }
          });
        }

        if (touched) ord.updated_at = now;
      });

      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return savedPart;
  }

  async function deletePartCatalog(partId) {
    if (!partId) return;
    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      if (freshDb.parts_catalog && freshDb.parts_catalog[partId]) {
        delete freshDb.parts_catalog[partId];
        touchMeta(freshDb);
      }
      return freshDb;
    });
    rebuildIndexes(updatedDb);
  }

  // FUNCIONES INCIDENCIAS
  function getIncidentTypes() {
    if (!_db) return DEFAULT_INCIDENT_TYPES.slice();
    const set = new Set(DEFAULT_INCIDENT_TYPES);
    Object.values(_db.incident_types || {}).forEach((it) => {
      if (it && it.name) set.add(String(it.name).toUpperCase().trim());
    });
    return Array.from(set).sort();
  }

  async function upsertIncidentType(typeName) {
    const clean = String(typeName || '').toUpperCase().trim();
    if (!clean) throw new Error('El nombre de la incidencia es obligatorio.');

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      if (!freshDb.incident_types) freshDb.incident_types = {};
      const existing = Object.values(freshDb.incident_types).find(
        (it) => String(it.name || '').toUpperCase().trim() === clean
      );
      if (!existing) {
        const id = 'INCT-' + Date.now().toString(36).toUpperCase();
        freshDb.incident_types[id] = {
          id: id,
          name: clean,
          created_at: Date.now()
        };
      }
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return clean;
  }

  function getAllIncidentsSorted() {
    if (!_db || !Array.isArray(_db.incidents)) return [];
    return _db.incidents.slice().sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0));
  }

  async function createIncident({ type, technician, incidentDate, description }) {
    const cleanType = String(type || '').toUpperCase().trim();
    const cleanTech = String(technician || '').toUpperCase().trim();
    const cleanDate = String(incidentDate || '').trim();
    const cleanDesc = String(description || '').toUpperCase().trim();

    if (!cleanType || !cleanTech || !cleanDate || !cleanDesc) {
      throw new Error('Todos los campos de la incidencia son obligatorios.');
    }

    let created = null;
    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      if (!freshDb.incident_types) freshDb.incident_types = {};
      const typeExists =
        DEFAULT_INCIDENT_TYPES.includes(cleanType) ||
        Object.values(freshDb.incident_types).some((it) => String(it.name || '').toUpperCase() === cleanType);

      if (!typeExists) {
        const tId = 'INCT-' + Date.now().toString(36).toUpperCase();
        freshDb.incident_types[tId] = { id: tId, name: cleanType, created_at: Date.now() };
      }

      if (!Array.isArray(freshDb.incidents)) freshDb.incidents = [];
      const now = Date.now();
      created = {
        id: 'INC-' + now.toString(36).toUpperCase(),
        type: cleanType,
        technician: cleanTech,
        incident_date: cleanDate,
        description: cleanDesc,
        created_at: now
      };
      freshDb.incidents.push(created);
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return created;
  }

  async function updateIncident(incidentId, { type, technician, incidentDate, description }) {
    const cleanId = String(incidentId || '').trim();
    const cleanType = String(type || '').toUpperCase().trim();
    const cleanTech = String(technician || '').toUpperCase().trim();
    const cleanDate = String(incidentDate || '').trim();
    const cleanDesc = String(description || '').toUpperCase().trim();

    if (!cleanId || !cleanType || !cleanTech || !cleanDate || !cleanDesc) {
      throw new Error('Todos los campos de la incidencia son obligatorios.');
    }

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      if (!freshDb.incident_types) freshDb.incident_types = {};
      const typeExists =
        DEFAULT_INCIDENT_TYPES.includes(cleanType) ||
        Object.values(freshDb.incident_types).some((it) => String(it.name || '').toUpperCase() === cleanType);

      if (!typeExists) {
        const tId = 'INCT-' + Date.now().toString(36).toUpperCase();
        freshDb.incident_types[tId] = { id: tId, name: cleanType, created_at: Date.now() };
      }

      if (!Array.isArray(freshDb.incidents)) throw new Error('No hay incidencias registradas.');
      const target = freshDb.incidents.find((inc) => inc.id === cleanId);
      if (!target) throw new Error('Incidencia no encontrada.');

      target.type = cleanType;
      target.technician = cleanTech;
      target.incident_date = cleanDate;
      target.description = cleanDesc;
      target.updated_at = Date.now();
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
  }

  async function deleteIncident(incidentId) {
    const cleanId = String(incidentId || '').trim();
    if (!cleanId) return;

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      validateClockIntegrity(freshDb);
      if (Array.isArray(freshDb.incidents)) {
        freshDb.incidents = freshDb.incidents.filter((inc) => inc.id !== cleanId);
      }
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
  }


  async function updateClientAdmin(oldPhone, newPhone, fullName, altPhone = '', clientNumber = '') {
    const cleanOld = String(oldPhone || '').replace(/\D/g, '');
    const cleanNew = String(newPhone || '').replace(/\D/g, '');
    const cleanAlt = String(altPhone || '').replace(/\D/g, '');
    const cleanName = String(fullName || '').toUpperCase().trim();
    if (!cleanNew || !cleanName) throw new Error('Telefono y nombre son obligatorios.');

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      const prevRecord = (cleanOld && freshDb.clients[cleanOld]) || freshDb.clients[cleanNew] || null;
      if (cleanOld && cleanOld !== cleanNew) {
        delete freshDb.clients[cleanOld];
      }
      freshDb.clients[cleanNew] = {
        phone: cleanNew,
        alt_phone: cleanAlt,
        full_name: cleanName,
        client_number: String(clientNumber || '').trim(),
        created_at: (prevRecord && prevRecord.created_at) ? prevRecord.created_at : Date.now(),
        updated_at: Date.now()
      };

      Object.values(freshDb.orders || {}).forEach((ord) => {
        if (!ord || !ord.ode) return;
        const ordPhone = String(ord.ode.numero_contacto || '').replace(/\D/g, '');
        if ((cleanOld && ordPhone === cleanOld) || ordPhone === cleanNew) {
          ord.ode.numero_contacto = cleanNew;
          ord.ode.telefono_adicional = cleanAlt;
          ord.ode.nombre_cliente = cleanName;
          ord.updated_at = Date.now();
        }
      });

      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
  }

  async function upsertEquipmentCatalog(oldModel, newModel, brand, description) {
    const cleanOld = String(oldModel || '').toUpperCase().trim();
    const cleanNew = String(newModel || '').toUpperCase().trim();
    const cleanBrand = String(brand || '').toUpperCase().trim();
    const cleanDesc = String(description || '').toUpperCase().trim();
    if (!cleanNew || !cleanBrand || !cleanDesc) {
      throw new Error('Modelo, marca y descripcion del equipo son obligatorios.');
    }

    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      if (!freshDb.equipment_catalog) freshDb.equipment_catalog = {};
      const prevEq = (cleanOld && freshDb.equipment_catalog[cleanOld]) || freshDb.equipment_catalog[cleanNew] || null;
      if (cleanOld && cleanOld !== cleanNew) {
        delete freshDb.equipment_catalog[cleanOld];
      }
      freshDb.equipment_catalog[cleanNew] = {
        modelo_tipo: cleanNew,
        marca: cleanBrand,
        descripcion: cleanDesc,
        created_at: (prevEq && prevEq.created_at) ? prevEq.created_at : Date.now(),
        updated_at: Date.now()
      };

      Object.values(freshDb.orders || {}).forEach((ord) => {
        if (!ord || !ord.ode) return;
        const ordModel = String(ord.ode.modelo_tipo || '').toUpperCase().trim();
        if ((cleanOld && ordModel === cleanOld) || ordModel === cleanNew) {
          ord.ode.modelo_tipo = cleanNew;
          ord.ode.marca = cleanBrand;
          ord.ode.descripcion = cleanDesc;
          ord.updated_at = Date.now();
        }
      });

      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
    return getEquipmentByModel(cleanNew);
  }


  async function updateAdminSettings({ nextFolioSeq, technicians }) {
    const updatedDb = await global.SIGOS.Storage.atomicTransaction((freshDb) => {
      const branch = freshDb.branches[freshDb.meta.active_branch];
      if (nextFolioSeq !== undefined && nextFolioSeq !== null) {
        const parsed = parseInt(nextFolioSeq, 10);
        if (!isNaN(parsed) && parsed >= 1) branch.next_folio_seq = parsed;
      }
      if (Array.isArray(technicians)) {
        freshDb.technicians = technicians;
      }
      touchMeta(freshDb);
      return freshDb;
    });

    rebuildIndexes(updatedDb);
  }

  global.SIGOS = global.SIGOS || {};
  global.SIGOS.State = {
    ORDER_STATUSES,
    DEFAULT_BRANDS,
    createInitialDatabase,
    rebuildIndexes,
    subscribe,
    formatCurrencyMXN,
    getActiveBranch,
    getTechnicians,
    getClientByPhone,
    searchClientsFast,
    getEquipmentByModel,
    getAllEquipmentSorted,
    upsertEquipmentCatalog,
    getOrderByFolio,
    getAllOrdersSorted,
    searchOrdersFast,
    findPartByShortCode,
    searchParts,
    createODE: createOrderODE,
    createOrderODE: createOrderODE,
    deleteOrderODE,
    saveODS,
    saveRequisiciones,
    updateOrderStatus,
    getAllPartsSorted,
    upsertPartCatalog,
    deletePartCatalog,
    updateClientAdmin,
    updateAdminSettings,
    getIncidentTypes,
    upsertIncidentType,
    getAllIncidentsSorted,
    createIncident,
    updateIncident,
    deleteIncident,
    getRawDb: () => _db
  };
})(window);
